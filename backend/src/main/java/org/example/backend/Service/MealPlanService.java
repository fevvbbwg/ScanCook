package org.example.backend.Service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.example.backend.Dto.ShoppingPlanCreateRequest;
import org.example.backend.Entity.MealPlanGroup;
import org.example.backend.Entity.ShoppingPlan;
import org.example.backend.Repository.MealPlanGroupRepository;
import org.example.backend.Repository.InventoryMovementRepository;
import org.example.backend.Repository.ShoppingPlanNeedRepository;
import org.example.backend.Repository.ShoppingPlanRepository;
import org.example.backend.Repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;

@Service
public class MealPlanService {
    public record SaveRequest(String requestId, MealPreviewService.Request meals, boolean swapped,
                              String fingerprint) {}
    public record PlanView(Long id, java.time.LocalDate date, Long recipeId, String title, Integer servings,
                           boolean completed, boolean canceled) {}
    public record UsageDifference(String name, String unit, int planned, int actual, int difference) {}
    public record Detail(Long id, List<Long> planIds, List<java.time.LocalDate> dates, boolean swapped, boolean canceled,
                         boolean overdue,
                         List<PlanView> plans, MealPreviewService.Day nextDay,
                         List<UsageDifference> usageDifferences) {}

    private final MealPreviewService preview;
    private final ShoppingListService shopping;
    private final ShoppingPlanRepository plans;
    private final MealPlanGroupRepository groups;
    private final UserRepository users;
    private final ObjectMapper mapper;
    private final ShoppingPlanNeedRepository planNeeds;
    private final InventoryMovementRepository movements;

    public MealPlanService(MealPreviewService preview, ShoppingListService shopping, ShoppingPlanRepository plans,
                           MealPlanGroupRepository groups, UserRepository users, ObjectMapper mapper,
                           ShoppingPlanNeedRepository planNeeds, InventoryMovementRepository movements) {
        this.preview = preview;
        this.shopping = shopping;
        this.plans = plans;
        this.groups = groups;
        this.users = users;
        this.mapper = mapper;
        this.planNeeds = planNeeds;
        this.movements = movements;
    }

    @Transactional
    public Detail save(String userID, SaveRequest request) {
        if (request == null || request.meals() == null || request.requestId() == null
                || !request.requestId().matches("[A-Za-z0-9_-]{8,64}"))
            throw new IllegalArgumentException("요리 계획 요청을 확인해 주세요.");
        String hash = hash(request);
        users.findByIdForUpdate(userID).orElseThrow(() -> new IllegalArgumentException("계정을 찾지 못했어요."));
        var prior = groups.findByUserIDAndRequestId(userID, request.requestId());
        if (prior.isPresent()) {
            if (!hash.equals(prior.get().getPayloadHash()))
                throw new ResponseStatusException(HttpStatus.CONFLICT, "같은 요청 ID로 다른 계획을 저장할 수 없어요.");
            return detail(userID, prior.get().getId());
        }
        MealPreviewService.Comparison latest = preview.compare(userID, request.meals());
        if (request.fingerprint() == null || !request.fingerprint().equals(latest.fingerprint()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "냉장고나 장보기 내용이 바뀌었어요. 비교 결과를 다시 확인해 주세요.");
        MealPlanGroup group = new MealPlanGroup();
        group.setUserID(userID);
        group.setRequestId(request.requestId());
        group.setPayloadHash(hash);
        group.setFirstRecipeId(request.meals().firstRecipeId());
        group.setSecondRecipeId(request.meals().secondRecipeId());
        group.setFirstServings(request.meals().firstServings());
        group.setSecondServings(request.meals().secondServings());
        group.setFirstDate(request.meals().firstDate());
        group.setSwapped(request.swapped());
        group = groups.saveAndFlush(group);
        MealPreviewService.Scenario chosen = request.swapped() ? latest.secondThenFirst() : latest.firstThenSecond();
        for (int index = 0; index < 2; index++) {
            MealPreviewService.Day day = chosen.days().get(index);
            List<ShoppingPlanCreateRequest.ShoppingPlanIngredientRequest> needs = day.lines().stream()
                    .map(line -> new ShoppingPlanCreateRequest.ShoppingPlanIngredientRequest(
                            line.name(), line.needed(), line.unit(), true)).toList();
            List<ShoppingPlanCreateRequest.ShoppingPlanIngredientRequest> items = day.lines().stream()
                    .filter(line -> line.toAdd() > 0)
                    .map(line -> new ShoppingPlanCreateRequest.ShoppingPlanIngredientRequest(
                            line.name(), line.toAdd(), line.unit(), true)).toList();
            long planId = shopping.addPlan(new ShoppingPlanCreateRequest(
                    request.requestId() + "_" + index, "public", day.recipeId(), day.title(),
                    day.servings(), items, needs), userID).id();
            ShoppingPlan plan = plans.findByIdAndUserID(planId, userID).orElseThrow();
            plan.setGroupId(group.getId());
            plan.setPlannedCookDate(day.date());
        }
        return detail(userID, group.getId());
    }

    @Transactional(readOnly = true)
    public Detail detail(String userID, Long id) {
        MealPlanGroup group = groups.findByIdAndUserID(id, userID)
                .orElseThrow(() -> new IllegalArgumentException("요리 계획을 찾지 못했어요."));
        List<ShoppingPlan> rows = plans.findByUserIDAndGroupIdOrderByPlannedCookDate(userID, id);
        ShoppingPlan next = rows.stream().filter(row -> row.getCompletedAt() == null && row.getCanceledAt() == null)
                .findFirst().orElse(null);
        boolean overdue = next != null && next.getPlannedCookDate().isBefore(
                java.time.LocalDate.now(java.time.ZoneId.of("Asia/Seoul")));
        return new Detail(id, rows.stream().map(ShoppingPlan::getId).toList(),
                rows.stream().map(ShoppingPlan::getPlannedCookDate).toList(), Boolean.TRUE.equals(group.getSwapped()),
                group.getCanceledAt() != null, overdue,
                rows.stream().map(row -> new PlanView(row.getId(), row.getPlannedCookDate(), row.getRecipeId(),
                        row.getRecipeTitle(), row.getServings(), row.getCompletedAt() != null,
                        row.getCanceledAt() != null)).toList(),
                next == null || overdue ? null : preview.forecast(userID, next),
                usageDifferences(userID, rows));
    }

    private List<UsageDifference> usageDifferences(String userID, List<ShoppingPlan> rows) {
        List<UsageDifference> differences = new ArrayList<>();
        for (ShoppingPlan plan : rows) {
            if (plan.getCompletedAt() == null) continue;
            Map<String, Integer> used = new HashMap<>();
            movements.findByUserIDAndReasonAndSourceId(userID, "COOK", plan.getId()).forEach(movement ->
                    used.merge(movement.getCanonicalName() + "|" + movement.getUnit(),
                            -movement.getDelta(), Integer::sum));
            for (var need : planNeeds.findByUserIDAndPlanId(userID, plan.getId())) {
                if (need.getQuantity() == null || need.getUnit() == null) continue;
                int planned = need.getQuantity();
                int actual = used.getOrDefault(InventoryLedger.canonical(need.getName()) + "|" + need.getUnit(), 0);
                if (actual != planned) differences.add(new UsageDifference(need.getName(), need.getUnit(),
                        planned, actual, actual - planned));
            }
        }
        return differences;
    }

    @Transactional
    public Detail cancel(String userID, Long id) {
        users.findByIdForUpdate(userID).orElseThrow(() -> new IllegalArgumentException("계정을 찾지 못했어요."));
        MealPlanGroup group = groups.findByIdAndUserID(id, userID)
                .orElseThrow(() -> new IllegalArgumentException("요리 계획을 찾지 못했어요."));
        for (ShoppingPlan plan : plans.findByUserIDAndGroupIdOrderByPlannedCookDate(userID, id))
            if (plan.getCompletedAt() == null && plan.getCanceledAt() == null) shopping.cancelPlan(plan.getId(), userID);
        group.setCanceledAt(java.time.LocalDateTime.now());
        return detail(userID, id);
    }

    @Transactional
    public void reconcileActiveGroups(String userID) {
        users.findByIdForUpdate(userID).orElseThrow(() -> new IllegalArgumentException("계정을 찾지 못했어요."));
        for (ShoppingPlan plan : plans.findByUserIDAndCanceledAtIsNullAndCompletedAtIsNullOrderByCreatedAtDesc(userID)) {
            if (plan.getGroupId() == null || plan.getPlannedCookDate().isBefore(
                    java.time.LocalDate.now(java.time.ZoneId.of("Asia/Seoul")))) continue;
            MealPreviewService.Day latest = preview.forecast(userID, plan, false);
            shopping.syncUnpurchasedPlanItems(plan.getId(), userID, latest.lines());
        }
    }

    private String hash(Object value) {
        try {
            byte[] input = mapper.writeValueAsBytes(value);
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(input));
        } catch (Exception error) { throw new IllegalStateException("요청 내용을 확인하지 못했어요.", error); }
    }
}
