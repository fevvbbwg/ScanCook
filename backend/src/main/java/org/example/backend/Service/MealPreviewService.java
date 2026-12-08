package org.example.backend.Service;

import org.example.backend.Entity.Ingredient;
import org.example.backend.Entity.ShoppingListItem;
import org.example.backend.Entity.ShoppingPlan;
import org.example.backend.Entity.ShoppingPlanNeed;
import org.example.backend.Repository.IngredientRepository;
import org.example.backend.Repository.ShoppingListRepository;
import org.example.backend.Repository.ShoppingPlanNeedRepository;
import org.example.backend.Repository.ShoppingPlanRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;

@Service
public class MealPreviewService {
    public record Request(long firstRecipeId, long secondRecipeId, int firstServings, int secondServings,
                          LocalDate firstDate) {}
    public record Line(String name, String unit, int needed, int fromStock, int shortage,
                       int alreadyListed, int toAdd, int projectedTotal, List<Long> stockIds) {}
    public record Day(LocalDate date, long recipeId, String title, int servings, List<Line> lines) {}
    public record Scenario(List<Day> days, int newItemTypes, int pendingItemTypes) {}
    public record Comparison(Scenario firstThenSecond, Scenario secondThenFirst, String fingerprint,
                             LocalDate evaluatedLocalDate) {}

    private record Need(LocalDate date, long planId, String name, String unit, int quantity) {}
    private record Lot(long id, String name, String unit, LocalDate expiry, int quantity) {}
    private record Coverage(long planId, String name, String unit, int quantity) {}

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private final CuratedMealCatalog catalog;
    private final IngredientRepository ingredients;
    private final ShoppingPlanRepository plans;
    private final ShoppingPlanNeedRepository needs;
    private final ShoppingListRepository shopping;

    public MealPreviewService(CuratedMealCatalog catalog, IngredientRepository ingredients,
                              ShoppingPlanRepository plans, ShoppingPlanNeedRepository needs,
                              ShoppingListRepository shopping) {
        this.catalog = catalog;
        this.ingredients = ingredients;
        this.plans = plans;
        this.needs = needs;
        this.shopping = shopping;
    }

    @Transactional(readOnly = true)
    public Comparison compare(String userID, Request request) {
        return compare(userID, request, null);
    }

    public Comparison compare(String userID, Request request, Long excludedGroupId) {
        if (request == null || request.firstDate() == null || request.firstServings() < 1
                || request.firstServings() > 4 || request.secondServings() < 1 || request.secondServings() > 4
                || request.firstRecipeId() == request.secondRecipeId())
            throw new IllegalArgumentException("서로 다른 요리 두 개와 1~4인분을 선택해 주세요.");
        LocalDate today = LocalDate.now(SEOUL);
        if (!today.equals(request.firstDate())) throw new IllegalArgumentException("오늘과 내일의 요리를 선택해 주세요.");
        CuratedMealCatalog.Meal first = catalog.require(request.firstRecipeId());
        CuratedMealCatalog.Meal second = catalog.require(request.secondRecipeId());
        List<Lot> stock = ingredients.findByUserID(userID).stream().map(this::lot).toList();
        List<ShoppingPlan> activePlans = plans.findByUserIDAndCanceledAtIsNullAndCompletedAtIsNullOrderByCreatedAtDesc(userID)
                .stream().filter(plan -> excludedGroupId == null || !excludedGroupId.equals(plan.getGroupId())).toList();
        if (activePlans.stream().anyMatch(plan -> plan.getPlannedCookDate() == null))
            throw new IllegalArgumentException("날짜가 없는 기존 요리 계획을 먼저 완료하거나 취소해 주세요.");
        if (activePlans.stream().anyMatch(plan -> plan.getPlannedCookDate().isBefore(today)))
            throw new IllegalArgumentException("지난 날짜의 요리 계획을 먼저 완료하거나 취소해 주세요.");
        Map<Long, LocalDate> dates = new HashMap<>();
        activePlans.forEach(plan -> dates.put(plan.getId(), plan.getPlannedCookDate()));
        List<Need> reserved = needs.findByUserID(userID).stream().filter(need -> dates.containsKey(need.getPlanId()))
                .map(need -> new Need(dates.get(need.getPlanId()), need.getPlanId(), canonical(need.getName()),
                        need.getUnit(), need.getQuantity() == null ? 0 : need.getQuantity())).toList();
        if (reserved.stream().anyMatch(need -> need.quantity() < 1 || need.unit() == null))
            throw new IllegalArgumentException("기존 요리 계획의 재료 수량을 확인해 주세요.");
        List<Coverage> list = shopping.findByUserIDOrderByPurchasedAscIdDesc(userID).stream()
                .filter(item -> item.getCompletedAt() == null && item.getFridgeIngredientId() == null
                        && item.getPlanId() == null && Boolean.TRUE.equals(item.getQuantityConfirmed()))
                .map(item -> new Coverage(0, canonical(item.getName()), item.getUnit(), item.getQuantity() == null ? 0 : item.getQuantity()))
                .filter(item -> item.quantity() > 0).toList();
        String fingerprint = fingerprint(today, stock, reserved, list, first, second);
        return new Comparison(simulate(today, first, request.firstServings(), second, request.secondServings(), stock, reserved, list),
                simulate(today, second, request.secondServings(), first, request.firstServings(), stock, reserved, list),
                fingerprint, today);
    }

    @Transactional(readOnly = true)
    public Day forecast(String userID, ShoppingPlan target) {
        return forecast(userID, target, true);
    }

    public Day forecast(String userID, ShoppingPlan target, boolean includeUnpurchasedPlanItems) {
        if (target.getPlannedCookDate() == null || target.getCompletedAt() != null || target.getCanceledAt() != null)
            throw new IllegalArgumentException("남은 요리 계획을 찾지 못했어요.");
        CuratedMealCatalog.Meal meal = catalog.require(target.getRecipeId());
        List<Lot> stock = ingredients.findByUserID(userID).stream().map(this::lot).toList();
        Map<Long, Integer> remaining = new HashMap<>();
        stock.forEach(lot -> remaining.put(lot.id(), lot.quantity()));
        Map<String, Integer> coverage = new HashMap<>();
        shopping.findByUserIDOrderByPurchasedAscIdDesc(userID).stream()
                .filter(item -> item.getCompletedAt() == null && item.getFridgeIngredientId() == null
                        && item.getPlanId() == null && Boolean.TRUE.equals(item.getQuantityConfirmed()))
                .forEach(item -> coverage.merge(key(canonical(item.getName()), item.getUnit()),
                        item.getQuantity() == null ? 0 : item.getQuantity(), Integer::sum));
        List<ShoppingPlan> earlier = plans.findByUserIDAndCanceledAtIsNullAndCompletedAtIsNullOrderByCreatedAtDesc(userID)
                .stream().filter(plan -> !plan.getId().equals(target.getId()))
                .filter(plan -> plan.getPlannedCookDate() != null && (plan.getPlannedCookDate().isBefore(target.getPlannedCookDate())
                        || plan.getPlannedCookDate().equals(target.getPlannedCookDate()) && plan.getId() < target.getId()))
                .sorted(Comparator.comparing(ShoppingPlan::getPlannedCookDate).thenComparingLong(ShoppingPlan::getId)).toList();
        Map<Long, List<ShoppingPlanNeed>> byPlan = new HashMap<>();
        needs.findByUserID(userID).forEach(need -> byPlan.computeIfAbsent(need.getPlanId(), ignored -> new ArrayList<>()).add(need));
        for (ShoppingPlan plan : earlier) {
            for (ShoppingPlanNeed need : byPlan.getOrDefault(plan.getId(), List.of())) {
                if (need.getQuantity() == null || need.getUnit() == null) continue;
                int shortage = need.getQuantity() - take(stock, remaining, canonical(need.getName()), need.getUnit(),
                        need.getQuantity(), plan.getPlannedCookDate());
                String key = key(canonical(need.getName()), need.getUnit());
                coverage.put(key, Math.max(0, coverage.getOrDefault(key, 0) - shortage));
            }
        }
        shopping.findByUserIDAndPlanId(userID, target.getId()).stream()
                .filter(item -> item.getCompletedAt() == null && item.getFridgeIngredientId() == null
                        && Boolean.TRUE.equals(item.getQuantityConfirmed())
                        && (includeUnpurchasedPlanItems || item.isPurchased()))
                .forEach(item -> coverage.merge(key(canonical(item.getName()), item.getUnit()),
                        item.getQuantity() == null ? 0 : item.getQuantity(), Integer::sum));
        List<Line> lines = new ArrayList<>();
        for (CuratedMealCatalog.Requirement part : meal.requirements()) {
            int needed = (part.quantity() * target.getServings() + meal.baseServings() - 1) / meal.baseServings();
            List<Long> used = new ArrayList<>();
            int fromStock = take(stock, remaining, canonical(part.name()), part.unit(), needed,
                    target.getPlannedCookDate(), used);
            int shortage = needed - fromStock;
            String key = key(canonical(part.name()), part.unit());
            int listed = Math.min(shortage, coverage.getOrDefault(key, 0));
            coverage.put(key, coverage.getOrDefault(key, 0) - listed);
            int projected = stock.stream().filter(lot -> lot.name().equals(canonical(part.name())) && lot.unit().equals(part.unit()))
                    .mapToInt(lot -> remaining.getOrDefault(lot.id(), 0)).sum();
            lines.add(new Line(part.name(), part.unit(), needed, fromStock, shortage, listed, shortage - listed, projected, used));
        }
        return new Day(target.getPlannedCookDate(), meal.id(), meal.title(), target.getServings(), lines);
    }

    private Scenario simulate(LocalDate today, CuratedMealCatalog.Meal first, int firstServings,
                              CuratedMealCatalog.Meal second, int secondServings, List<Lot> stock,
                              List<Need> reserved, List<Coverage> list) {
        Map<Long, Integer> remaining = new HashMap<>();
        stock.forEach(lot -> remaining.put(lot.id(), lot.quantity()));
        Map<String, Integer> coverage = new HashMap<>();
        list.forEach(item -> coverage.merge(key(item.name(), item.unit()), item.quantity(), Integer::sum));
        List<Day> days = new ArrayList<>();
        for (int index = 0; index < 2; index++) {
            LocalDate date = today.plusDays(index);
            reserved.stream().filter(need -> need.date().equals(date)).sorted(Comparator.comparingLong(Need::planId))
                    .forEach(need -> {
                        int shortage = need.quantity() - take(stock, remaining, need.name(), need.unit(), need.quantity(), date);
                        String key = key(need.name(), need.unit());
                        coverage.put(key, Math.max(0, coverage.getOrDefault(key, 0) - shortage));
                    });
            CuratedMealCatalog.Meal meal = index == 0 ? first : second;
            int servings = index == 0 ? firstServings : secondServings;
            List<Line> lines = new ArrayList<>();
            for (CuratedMealCatalog.Requirement part : meal.requirements()) {
                int needed = (part.quantity() * servings + meal.baseServings() - 1) / meal.baseServings();
                List<Long> used = new ArrayList<>();
                int fromStock = take(stock, remaining, canonical(part.name()), part.unit(), needed, date, used);
                int shortage = needed - fromStock;
                String key = key(canonical(part.name()), part.unit());
                int listed = Math.min(shortage, coverage.getOrDefault(key, 0));
                coverage.put(key, coverage.getOrDefault(key, 0) - listed);
                int projected = stock.stream().filter(lot -> lot.name().equals(canonical(part.name())) && lot.unit().equals(part.unit()))
                        .mapToInt(lot -> remaining.getOrDefault(lot.id(), 0)).sum();
                lines.add(new Line(part.name(), part.unit(), needed, fromStock, shortage, listed, shortage - listed, projected, used));
            }
            days.add(new Day(date, meal.id(), meal.title(), servings, lines));
        }
        int newTypes = (int) days.stream().flatMap(day -> day.lines().stream()).filter(line -> line.toAdd() > 0)
                .map(line -> key(line.name(), line.unit())).distinct().count();
        int pendingTypes = (int) days.stream().flatMap(day -> day.lines().stream()).filter(line -> line.alreadyListed() > 0)
                .map(line -> key(line.name(), line.unit())).distinct().count();
        return new Scenario(days, newTypes, pendingTypes);
    }

    private int take(List<Lot> stock, Map<Long, Integer> remaining, String name, String unit, int amount, LocalDate date) {
        return take(stock, remaining, name, unit, amount, date, new ArrayList<>());
    }

    private int take(List<Lot> stock, Map<Long, Integer> remaining, String name, String unit, int amount,
                     LocalDate date, List<Long> used) {
        int taken = 0;
        for (Lot lot : stock.stream().filter(row -> row.name().equals(name) && row.unit().equals(unit)
                && (row.expiry() == null || !row.expiry().isBefore(date)))
                .sorted(Comparator.comparing(Lot::expiry, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparingLong(Lot::id)).toList()) {
            int part = Math.min(amount - taken, remaining.getOrDefault(lot.id(), 0));
            if (part > 0) {
                remaining.put(lot.id(), remaining.get(lot.id()) - part);
                taken += part;
                used.add(lot.id());
            }
            if (taken == amount) break;
        }
        return taken;
    }

    private Lot lot(Ingredient item) {
        LocalDate expiry = null;
        try { if (item.getExpirationDate() != null) expiry = LocalDate.parse(item.getExpirationDate()); }
        catch (RuntimeException ignored) { /* Invalid legacy date is not treated as confirmed expiry. */ }
        return new Lot(item.getId(), canonical(item.getName()), item.getUnit() == null ? "개" : item.getUnit(),
                expiry, item.getQuantity() == null ? 1 : item.getQuantity());
    }

    private String canonical(String name) {
        if (name == null) return "";
        String normalized = name.replaceAll("\\s+", "").toLowerCase();
        return "계란".equals(normalized) ? "달걀" : normalized;
    }

    private String key(String name, String unit) { return name + "|" + unit; }

    private String fingerprint(LocalDate date, List<Lot> stock, List<Need> reserved, List<Coverage> list,
                               CuratedMealCatalog.Meal first, CuratedMealCatalog.Meal second) {
        try {
            String value = date + "|" + stock.stream().sorted(Comparator.comparingLong(Lot::id)).toList()
                    + "|" + reserved.stream().sorted(Comparator.comparing(Need::date).thenComparingLong(Need::planId)).toList()
                    + "|" + list + "|" + first.revision() + "|" + second.revision();
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception error) { throw new IllegalStateException("비교 상태를 확인하지 못했어요.", error); }
    }
}
