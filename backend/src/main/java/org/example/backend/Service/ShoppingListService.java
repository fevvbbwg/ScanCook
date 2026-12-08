package org.example.backend.Service;

import org.example.backend.Dto.ShoppingListBatchCreateRequest;
import org.example.backend.Dto.ShoppingListBatchResult;
import org.example.backend.Dto.ShoppingListCreateRequest;
import org.example.backend.Dto.ShoppingListItemDTO;
import org.example.backend.Dto.ShoppingListTransferRequest;
import org.example.backend.Dto.ShoppingListUpdateRequest;
import org.example.backend.Dto.ShoppingPlanCreateRequest;
import org.example.backend.Dto.ShoppingPlanDTO;
import org.example.backend.Dto.ShoppingPlanNeedDTO;
import org.example.backend.Dto.ShoppingListPurchaseBatchRequest;
import org.example.backend.Dto.ShoppingListPurchaseDetailsRequest;
import org.example.backend.Dto.ShoppingTripDTO;
import org.example.backend.Dto.ShoppingListBulkCompleteRequest;
import org.example.backend.Entity.Ingredient;
import org.example.backend.Entity.ShoppingListItem;
import org.example.backend.Entity.ShoppingPlan;
import org.example.backend.Entity.ShoppingPlanNeed;
import org.example.backend.Entity.ShoppingTrip;
import org.example.backend.Repository.IngredientRepository;
import org.example.backend.Repository.ShoppingListRepository;
import org.example.backend.Repository.ShoppingPlanRepository;
import org.example.backend.Repository.ShoppingPlanNeedRepository;
import org.example.backend.Repository.ShoppingTripRepository;
import org.example.backend.Repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

@Service
public class ShoppingListService {
    private static final Set<String> UNITS = Set.of("개", "팩", "봉", "병", "통", "g", "ml");
    private final ShoppingListRepository list;
    private final IngredientRepository ingredients;
    private final UserRepository users;
    private final ShoppingPlanRepository plans;
    private final ShoppingPlanNeedRepository planNeeds;
    private final ShoppingTripRepository trips;
    private final InventoryLedger ledger;
    private final ObjectProvider<MealPlanService> mealPlans;

    public ShoppingListService(ShoppingListRepository list, IngredientRepository ingredients, UserRepository users,
                               ShoppingPlanRepository plans, ShoppingPlanNeedRepository planNeeds,
                               ShoppingTripRepository trips, InventoryLedger ledger,
                               ObjectProvider<MealPlanService> mealPlans) {
        this.list = list;
        this.ingredients = ingredients;
        this.users = users;
        this.plans = plans;
        this.planNeeds = planNeeds;
        this.trips = trips;
        this.ledger = ledger;
        this.mealPlans = mealPlans;
    }

    @Transactional(readOnly = true)
    public List<ShoppingListItemDTO> get(String userID) {
        return list.findByUserIDOrderByPurchasedAscIdDesc(userID).stream().map(this::dto).toList();
    }

    @Transactional(readOnly = true)
    public ShoppingTripDTO getCurrentTrip(String userID) {
        return trips.findFirstByUserIDAndEndedAtIsNullOrderByIdDesc(userID)
                .map(trip -> new ShoppingTripDTO(trip.getId(), trip.getStartedAt()))
                .orElse(new ShoppingTripDTO(null, null));
    }

    @Transactional
    public ShoppingTripDTO startNewTrip(String userID) {
        lockUser(userID);
        trips.findFirstByUserIDAndEndedAtIsNullOrderByIdDesc(userID).ifPresent(trip -> trip.setEndedAt(LocalDateTime.now()));
        ShoppingTrip next = new ShoppingTrip();
        next.setUserID(userID);
        next = trips.saveAndFlush(next);
        for (ShoppingListItem item : list.findByUserIDOrderByPurchasedAscIdDesc(userID)) {
            if (!item.isPurchased() && item.getCompletedAt() == null && item.getFridgeIngredientId() == null)
                item.setTripId(next.getId());
        }
        return new ShoppingTripDTO(next.getId(), next.getStartedAt());
    }

    @Transactional(readOnly = true)
    public List<ShoppingPlanDTO> getPlans(String userID) {
        return plans.findByUserIDAndCanceledAtIsNullAndCompletedAtIsNullOrderByCreatedAtDesc(userID).stream()
                .map(plan -> planDto(plan, userID)).toList();
    }

    @Transactional(readOnly = true)
    public List<ShoppingPlanNeedDTO> getPlanNeeds(String userID) {
        Set<Long> activeIds = plans.findByUserIDAndCanceledAtIsNullAndCompletedAtIsNullOrderByCreatedAtDesc(userID).stream()
                .map(ShoppingPlan::getId).collect(java.util.stream.Collectors.toSet());
        return planNeeds.findByUserID(userID).stream().filter(need -> activeIds.contains(need.getPlanId()))
                .map(need -> new ShoppingPlanNeedDTO(need.getPlanId(), need.getName(), need.getQuantity(), need.getUnit()))
                .toList();
    }

    @Transactional
    public ShoppingPlanDTO addPlan(ShoppingPlanCreateRequest request, String userID) {
        if (request == null || request.items() == null || request.needs() == null
                || request.items().isEmpty() && request.needs().isEmpty()
                || request.items().size() > 50 || request.needs().size() > 50)
            throw new IllegalArgumentException("요리 재료는 한 번에 1~50개까지 선택할 수 있어요.");
        if (request.requestId() == null || !request.requestId().matches("[A-Za-z0-9_-]{8,80}"))
            throw new IllegalArgumentException("요청 정보를 확인해 주세요.");
        if (request.recipeTitle() == null || request.recipeTitle().isBlank() || request.recipeTitle().length() > 120)
            throw new IllegalArgumentException("요리 이름을 확인해 주세요.");
        if (!Set.of("public", "custom").contains(request.recipeType()) || request.recipeId() == null || request.recipeId() < 1)
            throw new IllegalArgumentException("요리 정보를 확인해 주세요.");
        if (request.servings() != null && (request.servings() < 1 || request.servings() > 99))
            throw new IllegalArgumentException("인분을 확인해 주세요.");
        if (request.plannedCookDate() != null && request.plannedCookDate().isBefore(
                LocalDate.now(java.time.ZoneId.of("Asia/Seoul"))))
            throw new IllegalArgumentException("오늘 이후의 요리 날짜를 선택해 주세요.");
        lockUser(userID);
        String payloadHash = planFingerprint(request);
        var previous = plans.findByUserIDAndRequestId(userID, request.requestId());
        if (previous.isPresent()) {
            if (previous.get().getCanceledAt() != null || previous.get().getCompletedAt() != null)
                throw new IllegalArgumentException("이미 끝난 요리 계획이에요. 다시 선택해 주세요.");
            if (payloadHash.equals(previous.get().getPayloadHash())) return planDto(previous.get(), userID);
            throw new IllegalArgumentException("이미 저장한 요청의 내용이 달라요. 장보기 목록을 새로고침해 주세요.");
        }

        ShoppingPlan plan = new ShoppingPlan();
        plan.setUserID(userID);
        plan.setRequestId(request.requestId());
        plan.setPayloadHash(payloadHash);
        plan.setRecipeType(request.recipeType());
        plan.setRecipeId(request.recipeId());
        plan.setRecipeTitle(request.recipeTitle().trim());
        plan.setServings(request.servings());
        plan.setPlannedCookDate(request.plannedCookDate());
        plan = plans.saveAndFlush(plan);
        Long tripId = ensureTrip(userID).getId();
        for (var row : request.needs()) {
            if (row == null) throw new IllegalArgumentException("요리 재료를 확인해 주세요.");
            ShoppingPlanNeed need = new ShoppingPlanNeed();
            need.setUserID(userID);
            need.setPlanId(plan.getId());
            need.setName(requireName(row.name()));
            if (Boolean.TRUE.equals(row.quantityConfirmed())) {
                String unit = validateUnit(row.unit());
                need.setQuantity(validateQuantity(row.quantity(), unit));
                need.setUnit(unit);
            }
            planNeeds.save(need);
        }
        for (var row : request.items()) {
            if (row == null) throw new IllegalArgumentException("재료를 확인해 주세요.");
            String name = requireName(row.name());
            String unit = validateUnit(row.unit());
            int quantity = validateQuantity(row.quantity(), unit);
            ShoppingListItem item = new ShoppingListItem();
            item.setUserID(userID);
            item.setPlanId(plan.getId());
            item.setTripId(tripId);
            item.setName(name);
            item.setNormalizedName(normalizeName(name));
            item.setCategory(inferCategory(name));
            item.setQuantity(quantity);
            item.setUnit(unit);
            item.setQuantityConfirmed(Boolean.TRUE.equals(row.quantityConfirmed()));
            item.setSourceRecipeTitles(plan.getRecipeTitle());
            list.save(item);
        }
        return planDto(plan, userID);
    }

    @Transactional
    public void cancelPlan(Long id, String userID) {
        lockUser(userID);
        ShoppingPlan plan = plans.findByIdAndUserID(id, userID)
                .orElseThrow(() -> new IllegalArgumentException("요리 계획을 찾지 못했어요."));
        if (plan.getCanceledAt() != null) return;
        for (ShoppingListItem item : list.findByUserIDAndPlanId(userID, id)) {
            if (!item.isPurchased() && item.getFridgeIngredientId() == null && item.getCompletedAt() == null) list.delete(item);
            else item.setPlanId(null);
        }
        plan.setCanceledAt(LocalDateTime.now());
    }

    @Transactional
    public ShoppingPlanDTO setPlanDate(Long id, LocalDate date, String userID) {
        if (date == null || date.isBefore(LocalDate.now(java.time.ZoneId.of("Asia/Seoul"))))
            throw new IllegalArgumentException("오늘 이후의 요리 날짜를 선택해 주세요.");
        lockUser(userID);
        ShoppingPlan plan = plans.findByIdAndUserID(id, userID)
                .orElseThrow(() -> new IllegalArgumentException("요리 계획을 찾지 못했어요."));
        if (plan.getCanceledAt() != null || plan.getCompletedAt() != null || plan.getGroupId() != null)
            throw new IllegalArgumentException("날짜를 바꿀 수 없는 요리 계획이에요.");
        plan.setPlannedCookDate(date);
        return planDto(plan, userID);
    }

    @Transactional
    public void finishPlan(Long id, String userID) {
        finishPlanInternal(id, userID, false);
    }

    @Transactional
    public void finishPlanAfterCooking(Long id, String userID) {
        finishPlanInternal(id, userID, true);
    }

    private void finishPlanInternal(Long id, String userID, boolean cooked) {
        lockUser(userID);
        ShoppingPlan plan = plans.findByIdAndUserID(id, userID)
                .orElseThrow(() -> new IllegalArgumentException("요리 계획을 찾지 못했어요."));
        if (plan.getCompletedAt() != null) return;
        if (plan.getCanceledAt() != null) throw new IllegalArgumentException("취소한 요리 계획이에요.");
        if (plan.getGroupId() != null && !cooked)
            throw new IllegalArgumentException("이틀 요리 계획은 실제 사용량을 입력해 완료해 주세요.");
        for (ShoppingListItem item : list.findByUserIDAndPlanId(userID, id)) {
            if (!item.isPurchased() && item.getCompletedAt() == null && item.getFridgeIngredientId() == null) list.delete(item);
            else item.setPlanId(null);
        }
        plan.setCompletedAt(LocalDateTime.now());
    }

    @Transactional(readOnly = true)
    public void requireActivePlan(Long id, String userID) {
        ShoppingPlan plan = plans.findByIdAndUserID(id, userID)
                .orElseThrow(() -> new IllegalArgumentException("요리 계획을 찾지 못했어요."));
        if (plan.getCanceledAt() != null || plan.getCompletedAt() != null)
            throw new IllegalArgumentException("이미 끝난 요리 계획이에요. 목록을 새로고침해 주세요.");
    }

    @Transactional
    public void syncUnpurchasedPlanItems(Long planId, String userID, List<MealPreviewService.Line> lines) {
        lockUser(userID);
        ShoppingPlan plan = plans.findByIdAndUserID(planId, userID)
                .orElseThrow(() -> new IllegalArgumentException("요리 계획을 찾지 못했어요."));
        if (plan.getCompletedAt() != null || plan.getCanceledAt() != null) return;
        List<ShoppingListItem> pending = list.findByUserIDAndPlanId(userID, planId).stream()
                .filter(item -> !item.isPurchased() && item.getCompletedAt() == null && item.getFridgeIngredientId() == null)
                .toList();
        Set<String> kept = new java.util.HashSet<>();
        for (ShoppingListItem item : pending) {
            MealPreviewService.Line matching = lines.stream().filter(line ->
                    InventoryLedger.canonical(line.name()).equals(InventoryLedger.canonical(item.getName()))
                            && line.unit().equals(item.getUnit())).findFirst().orElse(null);
            int needed = matching == null ? 0 : matching.toAdd();
            if (needed == 0 || !kept.add(InventoryLedger.canonical(item.getName()) + "|" + item.getUnit())) list.delete(item);
            else item.setQuantity(needed);
        }
        for (MealPreviewService.Line line : lines) {
            if (line.toAdd() <= 0 || pending.stream().anyMatch(item ->
                    InventoryLedger.canonical(line.name()).equals(InventoryLedger.canonical(item.getName()))
                            && line.unit().equals(item.getUnit()))) continue;
            ShoppingListItem item = new ShoppingListItem();
            item.setUserID(userID);
            item.setPlanId(planId);
            item.setTripId(ensureTrip(userID).getId());
            item.setName(line.name());
            item.setNormalizedName(normalizeName(line.name()));
            item.setCategory(inferCategory(line.name()));
            item.setQuantity(line.toAdd());
            item.setUnit(line.unit());
            item.setQuantityConfirmed(true);
            item.setSourceRecipeTitles(plan.getRecipeTitle());
            list.save(item);
        }
    }

    @Transactional
    public ShoppingListItemDTO add(ShoppingListCreateRequest request, String userID) {
        if (request == null) throw new IllegalArgumentException("장보기 항목을 확인해 주세요.");
        lockUser(userID);
        ShoppingListItemDTO result = dto(addOrMerge(request.name(), request.recipeTitle(), request.category(), request.quantity(),
                request.unit(), request.note(), userID));
        mealPlans.getObject().reconcileActiveGroups(userID);
        return result;
    }

    @Transactional
    public ShoppingListBatchResult addBatch(ShoppingListBatchCreateRequest request, String userID) {
        if (request == null || request.names() == null || request.names().isEmpty() || request.names().size() > 50)
            throw new IllegalArgumentException("재료는 한 번에 1~50개까지 담을 수 있어요.");
        lockUser(userID);
        LinkedHashMap<String, String> names = new LinkedHashMap<>();
        for (String rawName : request.names()) {
            String name = requireName(rawName);
            names.putIfAbsent(normalizeName(name), name);
        }
        List<ShoppingListItemDTO> saved = new ArrayList<>();
        int created = 0;
        int merged = 0;
        for (var entry : names.entrySet()) {
            String name = entry.getValue();
            boolean exists = findPending(userID, name, entry.getKey()).isPresent();
            saved.add(dto(addOrMerge(name, request.recipeTitle(), null, null, null, null, userID)));
            if (exists) merged++; else created++;
        }
        mealPlans.getObject().reconcileActiveGroups(userID);
        return new ShoppingListBatchResult(request.names().size(), names.size(), created, merged, saved);
    }

    @Transactional
    public ShoppingListItemDTO update(Long id, ShoppingListUpdateRequest request, String userID) {
        if (request == null) throw new IllegalArgumentException("수정할 내용을 확인해 주세요.");
        lockUser(userID);
        ShoppingListItem item = owned(id, userID);
        if (item.getFridgeIngredientId() != null) throw new IllegalArgumentException("냉장고 등록 완료 항목은 수정할 수 없어요.");
        String name = requireName(request.name());
        String normalized = normalizeName(name);
        if (item.getPlanId() == null) findPending(userID, name, normalized)
                .filter(found -> !found.getId().equals(id))
                .ifPresent(found -> { throw new IllegalArgumentException("같은 재료가 장보기 목록에 이미 있어요."); });
        item.setName(name);
        item.setNormalizedName(normalized);
        item.setCategory(validateCategory(request.category() == null ? item.getCategory() : request.category()));
        String unit = validateUnit(request.unit() == null ? item.getUnit() : request.unit());
        item.setUnit(unit);
        item.setQuantity(validateQuantity(request.quantity() == null ? item.getQuantity() : request.quantity(), unit));
        item.setQuantityConfirmed(true);
        item.setNote(optionalText(request.note(), 300, "메모"));
        if (item.getPlanId() == null) mealPlans.getObject().reconcileActiveGroups(userID);
        return dto(item);
    }

    @Transactional
    public ShoppingListItemDTO setPurchased(Long id, boolean purchased, String userID) {
        lockUser(userID);
        ShoppingListItem item = owned(id, userID);
        if (purchased && Boolean.FALSE.equals(item.getQuantityConfirmed()))
            throw new IllegalArgumentException("계획 수량을 먼저 확인해 주세요.");
        if (item.getFridgeIngredientId() != null && !purchased)
            throw new IllegalArgumentException("이미 냉장고에 등록된 재료입니다.");
        item.setPurchased(purchased);
        item.setPurchasedAt(purchased ? LocalDateTime.now() : null);
        mealPlans.getObject().reconcileActiveGroups(userID);
        return dto(item);
    }

    @Transactional
    public List<ShoppingListItemDTO> setPurchasedBatch(ShoppingListPurchaseBatchRequest request, String userID) {
        if (request == null || request.ids() == null || request.ids().isEmpty() || request.ids().size() > 50)
            throw new IllegalArgumentException("한 번에 1~50개 항목을 선택해 주세요.");
        lockUser(userID);
        List<ShoppingListItem> rows = request.ids().stream().distinct().map(id -> owned(id, userID)).toList();
        if (rows.stream().anyMatch(row -> row.getCompletedAt() != null || row.getFridgeIngredientId() != null))
            throw new IllegalArgumentException("정리 완료된 항목은 구매 상태를 바꿀 수 없어요.");
        if (request.purchased() && rows.stream().anyMatch(row -> Boolean.FALSE.equals(row.getQuantityConfirmed())))
            throw new IllegalArgumentException("계획 수량을 먼저 확인해 주세요.");
        LocalDateTime now = LocalDateTime.now();
        for (ShoppingListItem row : rows) {
            row.setPurchased(request.purchased());
            row.setPurchasedAt(request.purchased() ? now : null);
        }
        mealPlans.getObject().reconcileActiveGroups(userID);
        return rows.stream().map(this::dto).toList();
    }

    @Transactional
    public List<ShoppingListItemDTO> purchaseDetails(Long id, ShoppingListPurchaseDetailsRequest request, String userID) {
        if (request == null) throw new IllegalArgumentException("구매 수량을 확인해 주세요.");
        lockUser(userID);
        ShoppingListItem item = owned(id, userID);
        if (item.isPurchased() || item.getCompletedAt() != null) throw new IllegalArgumentException("이미 구매 처리한 항목이에요.");
        if (Boolean.FALSE.equals(item.getQuantityConfirmed())) throw new IllegalArgumentException("계획 수량을 먼저 확인해 주세요.");
        String actualName = requireName(request.actualName());
        int actualQuantity = validateQuantity(request.actualQuantity(), item.getUnit());
        int plannedQuantity = item.getQuantity() == null ? 1 : item.getQuantity();
        ShoppingListItem remainder = null;
        if (actualQuantity < plannedQuantity) {
            remainder = new ShoppingListItem();
            remainder.setUserID(userID);
            remainder.setName(item.getName());
            remainder.setNormalizedName(item.getNormalizedName());
            remainder.setCategory(item.getCategory());
            remainder.setQuantity(plannedQuantity - actualQuantity);
            remainder.setUnit(item.getUnit());
            remainder.setNote(item.getNote());
            remainder.setPlanId(item.getPlanId());
            remainder.setTripId(item.getTripId());
            remainder.setSourceRecipeTitles(item.getSourceRecipeTitles());
            remainder.setQuantityConfirmed(true);
            list.save(remainder);
        }
        if (!actualName.equals(item.getName())) {
            item.setRequestedName(item.getName());
            item.setName(actualName);
            item.setNormalizedName(normalizeName(actualName));
            item.setCategory(inferCategory(actualName));
        }
        item.setQuantity(actualQuantity);
        item.setPurchased(true);
        item.setPurchasedAt(LocalDateTime.now());
        mealPlans.getObject().reconcileActiveGroups(userID);
        return remainder == null ? List.of(dto(item)) : List.of(dto(item), dto(remainder));
    }

    @Transactional
    public void delete(Long id, String userID) {
        lockUser(userID);
        ShoppingListItem item = owned(id, userID);
        list.delete(item);
        if (item.getPlanId() == null) mealPlans.getObject().reconcileActiveGroups(userID);
    }

    @Transactional
    public long clearTransferred(String userID) {
        return list.deleteByUserIDAndCompletedAtIsNotNull(userID)
                + list.deleteByUserIDAndFridgeIngredientIdIsNotNull(userID);
    }

    @Transactional
    public ShoppingListItemDTO transfer(Long id, ShoppingListTransferRequest request, String userID) {
        return transferInternal(id, request, userID, true);
    }

    private ShoppingListItemDTO transferInternal(Long id, ShoppingListTransferRequest request, String userID,
                                                 boolean reconcile) {
        lockUser(userID);
        ShoppingListItem item = owned(id, userID);
        if (item.getFridgeIngredientId() != null) return dto(item);
        if (item.getCompletedAt() != null) throw new IllegalArgumentException("이미 정리된 장보기 항목이에요.");
        if (!item.isPurchased()) throw new IllegalArgumentException("구매 완료로 표시한 뒤 냉장고에 담아 주세요.");
        String category = validateCategory(request == null || request.category() == null ? item.getCategory() : request.category());
        String unit = validateUnit(request == null || request.unit() == null ? item.getUnit() : request.unit());
        int quantity = validateQuantity(request == null || request.quantity() == null ? item.getQuantity() : request.quantity(), unit);
        PackageQuantity.Resolved measured = PackageQuantity.resolve(quantity, unit,
                request == null ? null : request.contentAmount(), request == null ? null : request.contentUnit());
        requirePlannedUnit(item, measured.unit());
        preserveUnboughtRemainder(item, measured);
        String expiration = request == null || request.expirationDate() == null ? "" : request.expirationDate().trim();
        validateDate(expiration);

        Ingredient ingredient = new Ingredient();
        ingredient.setName(item.getName());
        ingredient.setCategory(category);
        ingredient.setQuantity(measured.quantity());
        ingredient.setUnit(measured.unit());
        ingredient.setExpirationDate(expiration);
        String source = item.getSourceRecipeTitles() == null ? "" : "레시피: " + item.getSourceRecipeTitles();
        String note = item.getNote() == null || item.getNote().isBlank() ? source
                : source.isBlank() ? item.getNote() : item.getNote() + " · " + source;
        ingredient.setNote(ingredientNote(note, measured.description()));
        ingredient.setUserID(userID);
        item.setCategory(category);
        item.setQuantity(measured.quantity());
        item.setUnit(measured.unit());
        ingredient.setStorageLocation("FRIDGE");
        item.setFridgeIngredientId(ingredients.saveAndFlush(ingredient).getId());
        ledger.change(ingredient, ingredient.getQuantity(), "SHOPPING", item.getId());
        item.setStorageLocation("FRIDGE");
        item.setTransferredAt(LocalDateTime.now());
        item.setCompletedAt(LocalDateTime.now());
        if (reconcile) mealPlans.getObject().reconcileActiveGroups(userID);
        return dto(item);
    }

    @Transactional
    public ShoppingListItemDTO complete(Long id, String location, ShoppingListTransferRequest request, String userID) {
        return completeInternal(id, location, request, userID, true);
    }

    private ShoppingListItemDTO completeInternal(Long id, String location, ShoppingListTransferRequest request,
                                                 String userID, boolean reconcile) {
        if (!Set.of("PANTRY", "NONE").contains(location)) throw new IllegalArgumentException("보관 방법을 확인해 주세요.");
        lockUser(userID);
        ShoppingListItem item = owned(id, userID);
        if (item.getCompletedAt() != null) return dto(item);
        if (!item.isPurchased()) throw new IllegalArgumentException("구매 완료로 표시한 뒤 정리해 주세요.");
        String unit = validateUnit(request == null || request.unit() == null ? item.getUnit() : request.unit());
        int quantity = validateQuantity(request == null || request.quantity() == null ? item.getQuantity() : request.quantity(), unit);
        String category = validateCategory(request == null || request.category() == null ? item.getCategory() : request.category());
        PackageQuantity.Resolved measured = "PANTRY".equals(location)
                ? PackageQuantity.resolve(quantity, unit, request == null ? null : request.contentAmount(),
                        request == null ? null : request.contentUnit())
                : new PackageQuantity.Resolved(quantity, unit, "");
        if ("PANTRY".equals(location)) requirePlannedUnit(item, measured.unit());
        if ("PANTRY".equals(location)) preserveUnboughtRemainder(item, measured);
        item.setQuantity(measured.quantity());
        item.setUnit(measured.unit());
        item.setCategory(category);
        item.setStorageLocation(location);
        if ("PANTRY".equals(location)) {
            String expiration = request == null || request.expirationDate() == null ? "" : request.expirationDate().trim();
            validateDate(expiration);
            Ingredient ingredient = new Ingredient();
            ingredient.setName(item.getName());
            ingredient.setUserID(userID);
            ingredient.setCategory(category);
            ingredient.setQuantity(measured.quantity());
            ingredient.setUnit(measured.unit());
            ingredient.setStorageLocation("PANTRY");
            ingredient.setExpirationDate(expiration);
            ingredient.setNote(ingredientNote(item.getNote(), measured.description()));
            item.setFridgeIngredientId(ingredients.saveAndFlush(ingredient).getId());
            ledger.change(ingredient, ingredient.getQuantity(), "SHOPPING", item.getId());
        }
        item.setCompletedAt(LocalDateTime.now());
        item.setTransferredAt(item.getCompletedAt());
        if (reconcile) mealPlans.getObject().reconcileActiveGroups(userID);
        return dto(item);
    }

    @Transactional
    public List<ShoppingListItemDTO> completeBatch(ShoppingListBulkCompleteRequest request, String userID) {
        if (request == null || request.items() == null || request.items().isEmpty() || request.items().size() > 50)
            throw new IllegalArgumentException("한 번에 1~50개 항목을 정리할 수 있어요.");
        lockUser(userID);
        Set<Long> ids = new java.util.HashSet<>();
        List<ShoppingListItemDTO> result = new ArrayList<>();
        for (var row : request.items()) {
            if (row == null || row.id() == null || !ids.add(row.id()))
                throw new IllegalArgumentException("중복되지 않은 장보기 항목을 선택해 주세요.");
            ShoppingListTransferRequest details = new ShoppingListTransferRequest(null, row.quantity(), row.unit(), null,
                    row.contentAmount(), row.contentUnit());
            if ("FRIDGE".equals(row.storageLocation())) result.add(transferInternal(row.id(), details, userID, false));
            else result.add(completeInternal(row.id(), row.storageLocation(), details, userID, false));
        }
        mealPlans.getObject().reconcileActiveGroups(userID);
        return result;
    }

    private ShoppingListItem addOrMerge(String rawName, String recipeTitle, String rawCategory,
                                        Integer rawQuantity, String rawUnit, String rawNote, String userID) {
        String name = requireName(rawName);
        String normalized = normalizeName(name);
        ShoppingListItem item = findPending(userID, name, normalized)
                .orElseGet(() -> {
                    ShoppingListItem created = new ShoppingListItem();
                    created.setName(name);
                    created.setNormalizedName(normalized);
                    created.setUserID(userID);
                    created.setCategory(inferCategory(name));
                    return created;
                });
        item.setNormalizedName(normalized);
        item.setTripId(ensureTrip(userID).getId());
        if (rawCategory != null && !rawCategory.isBlank()) item.setCategory(validateCategory(rawCategory));
        String unit = rawUnit == null || rawUnit.isBlank() ? item.getUnit() : validateUnit(rawUnit);
        item.setUnit(unit);
        if (rawQuantity != null) item.setQuantity(validateQuantity(rawQuantity, unit));
        if (rawNote != null) item.setNote(optionalText(rawNote, 300, "메모"));
        appendRecipeSource(item, recipeTitle);
        return list.save(item);
    }

    private void appendRecipeSource(ShoppingListItem item, String rawTitle) {
        String title = optionalText(rawTitle, 120, "레시피 제목");
        if (title == null || title.isBlank()) return;
        List<String> titles = item.getSourceRecipeTitles() == null || item.getSourceRecipeTitles().isBlank()
                ? new ArrayList<>() : new ArrayList<>(List.of(item.getSourceRecipeTitles().split(" · ")));
        if (titles.stream().noneMatch(title::equals)) titles.add(title);
        String joined = String.join(" · ", titles);
        item.setSourceRecipeTitles(joined.length() > 1000 ? joined.substring(0, 1000) : joined);
    }

    private String requireName(String value) {
        String name = value == null ? "" : value.trim().replaceAll("\\s+", " ");
        if (name.isEmpty() || name.length() > 80) throw new IllegalArgumentException("재료명을 1~80자로 입력해 주세요.");
        return name;
    }

    private String normalizeName(String value) {
        String normalized = value.replaceAll("\\s+", "").toLowerCase(Locale.ROOT);
        return switch (normalized) {
            case "계란" -> "달걀";
            case "배추김치" -> "김치";
            case "다진마늘" -> "마늘";
            case "냉동새우" -> "새우";
            case "방울토마토" -> "토마토";
            case "순두부" -> "두부";
            case "참치캔" -> "참치";
            default -> normalized;
        };
    }

    private java.util.Optional<ShoppingListItem> findActive(String userID, String name, String normalized) {
        return list.findFirstByUserIDAndNormalizedNameAndFridgeIngredientIdIsNull(userID, normalized)
                .or(() -> list.findFirstByUserIDAndNameIgnoreCaseAndFridgeIngredientIdIsNull(userID, name));
    }

    private java.util.Optional<ShoppingListItem> findPending(String userID, String name, String normalized) {
        return list.findFirstByUserIDAndNormalizedNameAndFridgeIngredientIdIsNullAndPurchasedFalseAndPlanIdIsNull(userID, normalized)
                .or(() -> list.findFirstByUserIDAndNameIgnoreCaseAndFridgeIngredientIdIsNullAndPurchasedFalseAndPlanIdIsNull(userID, name));
    }

    private String inferCategory(String name) {
        String value = normalizeName(name);
        if (containsAny(value, "계란", "달걀", "메추리알")) return "달걀·난류";
        if (containsAny(value, "우유", "치즈", "요거트", "버터", "크림")) return "유제품";
        if (containsAny(value, "소고기", "돼지고기", "닭", "오리", "햄", "베이컨")) return "육류";
        if (containsAny(value, "고등어", "연어", "참치", "새우", "오징어", "멸치", "조개")) return "수산물";
        if (containsAny(value, "사과", "배", "귤", "바나나", "포도", "딸기", "복숭아", "레몬", "오렌지", "키위")) return "과일";
        if (containsAny(value, "쌀", "밥", "밀가루", "면", "파스타", "오트", "보리")) return "곡류";
        if (containsAny(value, "소금", "설탕", "간장", "고추장", "된장", "식초", "후추", "기름", "식용유", "소스")) return "조미료";
        if (containsAny(value, "물", "주스", "음료", "커피", "차", "탄산")) return "음료";
        if (containsAny(value, "냉동", "만두", "아이스크림")) return "냉동식품";
        if (containsAny(value, "양파", "대파", "마늘", "감자", "고구마", "당근", "배추", "상추", "버섯", "토마토", "오이", "두부", "김치")) return "채소";
        return "기타";
    }

    private boolean containsAny(String value, String... keywords) {
        for (String keyword : keywords) if (value.contains(keyword)) return true;
        return false;
    }

    private String validateCategory(String value) {
        String category = value == null || value.isBlank() ? "기타" : value.trim();
        if (!IngredientCategories.isAllowed(category)) throw new IllegalArgumentException("재료 분류를 선택해 주세요.");
        return category;
    }

    private String validateUnit(String value) {
        String unit = value == null || value.isBlank() ? "개" : value.trim();
        if (!UNITS.contains(unit)) throw new IllegalArgumentException("수량 단위를 확인해 주세요.");
        return unit;
    }

    private void requirePlannedUnit(ShoppingListItem item, String actualUnit) {
        if (item.getPlanId() != null && !actualUnit.equals(item.getUnit()))
            throw new IllegalArgumentException("요리 계획의 필요 단위와 구매 단위가 달라요. 포장 내용량을 확인해 주세요.");
    }

    private void preserveUnboughtRemainder(ShoppingListItem item, PackageQuantity.Resolved measured) {
        if (!measured.unit().equals(item.getUnit()) || item.getQuantity() == null
                || measured.quantity() >= item.getQuantity()) return;
        ShoppingListItem remainder = new ShoppingListItem();
        remainder.setUserID(item.getUserID());
        remainder.setName(item.getName());
        remainder.setNormalizedName(item.getNormalizedName());
        remainder.setCategory(item.getCategory());
        remainder.setQuantity(item.getQuantity() - measured.quantity());
        remainder.setUnit(item.getUnit());
        remainder.setNote(item.getNote());
        remainder.setPlanId(item.getPlanId());
        remainder.setTripId(item.getTripId());
        remainder.setSourceRecipeTitles(item.getSourceRecipeTitles());
        remainder.setQuantityConfirmed(true);
        list.save(remainder);
    }

    private String ingredientNote(String original, String packageDescription) {
        String note = packageDescription.isBlank() ? "장보기 목록에서 등록"
                : "장보기 목록에서 등록 · " + packageDescription;
        if (original != null && !original.isBlank()) note += " · " + original;
        return note.length() > 500 ? note.substring(0, 500) : note;
    }

    private int validateQuantity(Integer value, String unit) {
        int quantity = value == null ? 1 : value;
        int max = unit.equals("g") || unit.equals("ml") ? 100000 : 99;
        if (quantity < 1 || quantity > max) throw new IllegalArgumentException("수량을 1~" + max + " 사이로 입력해 주세요.");
        return quantity;
    }

    private String optionalText(String value, int max, String label) {
        if (value == null) return null;
        String text = value.trim();
        if (text.length() > max) throw new IllegalArgumentException(label + "이(가) 너무 깁니다.");
        return text;
    }

    private void validateDate(String value) {
        if (value == null || value.isBlank()) return;
        try { LocalDate.parse(value); }
        catch (DateTimeParseException error) { throw new IllegalArgumentException("소비기한을 YYYY-MM-DD 형식으로 입력해 주세요."); }
    }

    private ShoppingListItem owned(Long id, String userID) {
        return list.findOwnedForUpdate(id, userID)
                .orElseThrow(() -> new IllegalArgumentException("장보기 항목을 찾을 수 없습니다."));
    }

    private void lockUser(String userID) {
        users.findByIdForUpdate(userID).orElseThrow(() -> new IllegalArgumentException("사용자를 찾을 수 없습니다."));
    }

    private ShoppingListItemDTO dto(ShoppingListItem item) {
        return new ShoppingListItemDTO(item.getId(), item.getName(), item.getCategory(), item.getQuantity(),
                item.getUnit(), item.getNote(), item.isPurchased(), item.getSourceRecipeTitles(),
                item.getFridgeIngredientId(), item.getCreatedAt(), item.getPurchasedAt(), item.getTransferredAt(),
                item.getPlanId(), !Boolean.FALSE.equals(item.getQuantityConfirmed()),
                item.getStorageLocation() == null ? "FRIDGE" : item.getStorageLocation(), item.getCompletedAt(),
                item.getRequestedName(), item.getTripId());
    }

    private ShoppingTrip ensureTrip(String userID) {
        return trips.findFirstByUserIDAndEndedAtIsNullOrderByIdDesc(userID).orElseGet(() -> {
            ShoppingTrip trip = new ShoppingTrip();
            trip.setUserID(userID);
            return trips.saveAndFlush(trip);
        });
    }

    private String planFingerprint(ShoppingPlanCreateRequest request) {
        String payload = String.valueOf(request.recipeType()) + ':' + request.recipeId() + ':'
                + request.recipeTitle() + ':' + request.servings() + ':'
                + request.items() + ':' + request.needs()
                + (request.plannedCookDate() == null ? "" : ":" + request.plannedCookDate());
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException error) {
            throw new IllegalStateException("요리 계획을 검증할 수 없습니다.", error);
        }
    }

    private ShoppingPlanDTO planDto(ShoppingPlan plan, String userID) {
        return new ShoppingPlanDTO(plan.getId(), plan.getRecipeTitle(), plan.getRecipeType(), plan.getRecipeId(),
                plan.getServings(), plan.getCreatedAt(), list.findByUserIDAndPlanId(userID, plan.getId()).size(),
                plan.getVariantId(), plan.getGroupId(), plan.getPlannedCookDate());
    }
}
