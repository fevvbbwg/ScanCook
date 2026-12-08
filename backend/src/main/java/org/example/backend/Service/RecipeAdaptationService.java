package org.example.backend.Service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.example.backend.Dto.ShoppingPlanCreateRequest;
import org.example.backend.Dto.ShoppingPlanNeedDTO;
import org.example.backend.Dto.ShoppingListItemDTO;
import org.example.backend.Entity.Ingredient;
import org.example.backend.Entity.RecipeAdaptationDraft;
import org.example.backend.Entity.RecipeDetail;
import org.example.backend.Entity.RecipeVariant;
import org.example.backend.Repository.IngredientRepository;
import org.example.backend.Repository.RecipeAdaptationDraftRepository;
import org.example.backend.Repository.RecipeDetailRepository;
import org.example.backend.Repository.RecipeVariantRepository;
import org.example.backend.Repository.ShoppingPlanRepository;
import org.example.backend.Repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
public class RecipeAdaptationService {
    public record PreviewRequest(String requestId, String recipeType, Long recipeId,
                                 Integer targetServings, String mode) {}
    public record ConfirmRequest(String requestId, String action) {}
    public record Eligibility(boolean available, boolean supported, String reason, boolean aiEnabled) {}
    public record AvailableRecipe(Long id, String title, String imageUrl) {}
    public record Line(String name, int quantity, String unit, int stock, int reserved, int missing,
                       int listed, int toBuy) {}
    public record Change(String action, String from, String to, String reason) {}
    public record Preview(Long draftId, String status, Long sourceRecipeId, String sourceTitle,
                          String title, int servings, String mode, List<Line> ingredients,
                          Change change, String reason, List<String> steps, LocalDateTime expiresAt,
                          List<String> needsReview, String sourceIngredients, String sourceSteps,
                          List<Line> sourceLines) {}
    public record ConfirmResult(Long variantId, Long shoppingPlanId, String action) {}
    public record SavedVariant(Long id, Long sourceRecipeId, Preview recipe, LocalDateTime createdAt) {}
    public record VariantSummary(Long id, Long sourceRecipeId, String title, String sourceTitle,
                                 LocalDateTime createdAt) {}

    private record Part(String name, int quantity, String unit) {}
    private record Curated(long id, String title, String rawIngredients, String rawSteps, int baseServings,
                           List<Part> ingredients, String replaceFrom, Part replaceWith,
                           String cookingRule, String variantTitle, String safeSteps) {}

    // Pilot templates for exact local seed recipes. Ingredient amounts still need human review before release.
    private static final Map<Long, Curated> CATALOG = Map.of(
            900001L, new Curated(900001L, "김치볶음밥", "밥 1팩, 김치 100g, 대파 1개, 달걀 1개, 참기름 10ml, 식용유 5ml [선택]",
                    "김치와 대파를 잘게 썬다. 팬에 기름을 두르고 대파와 김치를 볶는다. 밥을 넣어 고루 볶고 참기름을 둘러 달걀프라이와 낸다.", 1,
                    List.of(new Part("밥", 1, "팩"), new Part("김치", 100, "g"),
                            new Part("대파", 1, "개"), new Part("달걀", 1, "개"),
                            new Part("참기름", 10, "ml")),
                    "대파", new Part("양파", 1, "개"),
                    "대파 대신 양파를 잘게 썰어 김치보다 먼저 볶는다. 달걀을 완전히 익혀 밥 위에 올린다.", "양파 김치볶음밥",
                    "양파를 잘게 썰어 팬에서 먼저 볶는다. 김치를 넣어 함께 볶는다. 밥을 넣어 고루 볶고 참기름을 더한다. 달걀을 완전히 익혀 밥 위에 올린다."),
            900002L, new Curated(900002L, "간장계란밥", "밥 1팩, 달걀 1개, 간장 10ml, 버터 10g, 김가루 1봉",
                    "따뜻한 밥 위에 버터를 올린다. 반숙 달걀프라이를 얹고 간장을 둘러 김가루와 비벼 먹는다.", 1,
                    List.of(new Part("밥", 1, "팩"), new Part("달걀", 1, "개"),
                            new Part("간장", 10, "ml"), new Part("버터", 10, "g"),
                            new Part("김가루", 1, "봉")),
                    "버터", new Part("참기름", 10, "ml"),
                    "버터 대신 참기름을 밥과 달걀을 담은 뒤 마지막에 넣는다. 달걀은 완전히 익힌다.", "참기름 간장계란밥",
                    "달걀을 완전히 익혀 달걀프라이를 만든다. 따뜻한 밥 위에 달걀과 간장, 김가루를 올린다. 참기름을 마지막에 넣고 비빈다."),
            900003L, new Curated(900003L, "참치마요 덮밥", "밥 200g, 참치캔 100g, 마요네즈 15g, 양파 30g, 김가루 2g",
                    "양파를 얇게 썰어 찬물에 담갔다 물기를 뺀다. 기름을 뺀 참치에 마요네즈를 섞는다. 밥 위에 양파와 참치마요를 올리고 김가루를 뿌린다.", 1,
                    List.of(new Part("밥", 200, "g"), new Part("참치캔", 100, "g"),
                            new Part("마요네즈", 15, "g"), new Part("양파", 30, "g"),
                            new Part("김가루", 2, "g")),
                    "양파", new Part("오이", 30, "g"),
                    "양파 대신 깨끗이 씻어 물기를 뺀 오이를 얇게 썬다. 참치는 기름을 빼고 마요네즈와 섞는다. 불을 쓰지 않는 덮밥이다.", "오이 참치마요 덮밥",
                    "오이를 깨끗이 씻어 물기를 빼고 얇게 썬다. 참치캔의 기름을 빼고 마요네즈와 섞는다. 밥 위에 참치마요와 오이, 김가루를 올린다."),
            900011L, new Curated(900011L, "토마토 달걀볶음", "토마토 200g, 달걀 2개, 대파 15g, 소금 2g, 식용유 10ml",
                    "달걀을 풀어 부드럽게 먼저 볶아 덜어둔다. 대파와 토마토를 볶아 즙이 나오면 달걀을 다시 넣는다. 소금으로 간한다.", 1,
                    List.of(new Part("토마토", 200, "g"), new Part("달걀", 2, "개"),
                            new Part("대파", 15, "g"), new Part("소금", 2, "g"),
                            new Part("식용유", 10, "ml")),
                    "대파", new Part("양파", 15, "g"),
                    "대파 대신 양파를 볶는다. 달걀은 완전히 익힌다.", "양파 토마토 달걀볶음",
                    "달걀을 완전히 익혀 덜어둔다. 양파와 토마토를 식용유에 볶는다. 달걀을 다시 넣고 소금으로 간한다."),
            900022L, new Curated(900022L, "바나나 오트밀", "오트밀 50g, 우유 200ml, 바나나 1개, 꿀 10g, 견과류 15g",
                    "냄비에 오트밀과 우유를 넣고 약불에서 저어가며 끓인다. 걸쭉해지면 그릇에 담는다. 바나나와 견과류, 꿀을 올린다.", 1,
                    List.of(new Part("오트밀", 50, "g"), new Part("우유", 200, "ml"),
                            new Part("바나나", 1, "개"), new Part("꿀", 10, "g"),
                            new Part("견과류", 15, "g")),
                    "우유", new Part("두유", 200, "ml"),
                    "우유 대신 두유로 오트밀을 끓인다. 그릇에 담은 뒤 바나나, 견과류, 꿀을 올린다. 견과류 알레르기를 확인한다.", "두유 바나나 오트밀",
                    "오트밀과 두유를 냄비에 넣고 약불에서 저어가며 끓인다. 걸쭉해지면 그릇에 담는다. 바나나와 견과류, 꿀을 올린다.")
    );

    private final RecipeDetailRepository recipes;
    private final IngredientRepository ingredients;
    private final RecipeAdaptationDraftRepository drafts;
    private final RecipeVariantRepository variants;
    private final ShoppingPlanRepository plans;
    private final ShoppingListService shopping;
    private final UserRepository users;
    private final RecipeAdaptationModel model;
    private final CuratedMealCatalog mealCatalog;
    private final ObjectMapper json;

    public RecipeAdaptationService(RecipeDetailRepository recipes, IngredientRepository ingredients,
            RecipeAdaptationDraftRepository drafts, RecipeVariantRepository variants,
            ShoppingPlanRepository plans, ShoppingListService shopping, UserRepository users,
            RecipeAdaptationModel model, ObjectMapper json, CuratedMealCatalog mealCatalog) {
        this.recipes = recipes;
        this.ingredients = ingredients;
        this.drafts = drafts;
        this.variants = variants;
        this.plans = plans;
        this.shopping = shopping;
        this.users = users;
        this.model = model;
        this.mealCatalog = mealCatalog;
        this.json = json;
    }

    public Eligibility eligibility(Long id) {
        RecipeDetail recipe = recipes.findById(id).orElse(null);
        Curated curated = CATALOG.get(id);
        if (recipe == null || curated == null || !sourceMatches(recipe, curated))
            return new Eligibility(false, false, "이 레시피는 재료와 조리법을 아직 검토하지 않아 바꿔 만들 수 없어요.", model.enabled());
        if (!model.enabled()) return new Eligibility(false, true, "AI 연결 설정이 필요해요. 원본 장보기는 계속 사용할 수 있어요.", false);
        return new Eligibility(true, true, "냉장고 재료로 바꿔 만들 수 있어요.", true);
    }

    public List<AvailableRecipe> availableRecipes() {
        if (!model.enabled()) return List.of();
        return CATALOG.values().stream().sorted(Comparator.comparingLong(Curated::id))
                .map(curated -> recipes.findById(curated.id()).orElse(null))
                .filter(recipe -> recipe != null && sourceMatches(recipe, CATALOG.get(recipe.getRcpSno())))
                .map(recipe -> new AvailableRecipe(recipe.getRcpSno(), recipe.getRcpTtl(), recipe.getRcpImgUrl()))
                .toList();
    }

    public Preview preview(PreviewRequest request, String userID) {
        if (request == null || request.requestId() == null || !request.requestId().matches("[A-Za-z0-9_-]{8,80}"))
            throw new AdaptationError(400, "INVALID_REQUEST", "요청 정보를 확인해 주세요.");
        if (!"public".equals(request.recipeType()) || request.recipeId() == null)
            throw new AdaptationError(400, "INVALID_RECIPE", "공개 레시피를 선택해 주세요.");
        if (request.targetServings() == null || request.targetServings() < 1 || request.targetServings() > 4)
            throw new AdaptationError(400, "INVALID_SERVINGS", "1~4인분으로 선택해 주세요.");
        if (request.mode() == null || !Set.of("PANTRY_ONLY", "ALLOW_ONE_PURCHASE").contains(request.mode()))
            throw new AdaptationError(400, "INVALID_MODE", "장보기 조건을 확인해 주세요.");
        String requestHash = hash(request.recipeType() + "|" + request.recipeId() + "|"
                + request.targetServings() + "|" + request.mode());
        var previous = drafts.findByUserIDAndRequestId(userID, request.requestId());
        if (previous.isPresent()) {
            if (!requestHash.equals(previous.get().getPayloadHash()))
                throw new AdaptationError(409, "REQUEST_REUSED", "다른 조건으로 다시 요청해 주세요.");
            return readDraft(previous.get());
        }
        RecipeDetail recipe = recipes.findById(request.recipeId())
                .orElseThrow(() -> new AdaptationError(404, "RECIPE_NOT_FOUND", "레시피를 찾지 못했어요."));
        Curated curated = CATALOG.get(request.recipeId());
        if (curated == null || !sourceMatches(recipe, curated))
            throw new AdaptationError(422, "RECIPE_UNVERIFIED", "이 레시피는 아직 바꿔 만들 수 없어요.");
        if (!model.enabled()) throw new AdaptationError(503, "AI_UNAVAILABLE", "AI 연결 설정이 필요해요.");
        if (drafts.countByUserIDAndCreatedAtAfter(userID, LocalDate.now().atStartOfDay()) >= 20)
            throw new AdaptationError(429, "AI_QUOTA_REACHED", "오늘은 변형 제안을 20번까지 볼 수 있어요.");

        List<Ingredient> stock = ingredients.findByUserID(userID);
        List<ShoppingPlanNeedDTO> reservedNeeds = shopping.getPlanNeeds(userID);
        List<ShoppingListItemDTO> listedItems = shopping.get(userID);
        String inventoryHash = inventoryHash(stock, reservedNeeds, listedItems);
        List<Part> sourceParts = new ArrayList<>();
        CuratedMealCatalog.Meal source = mealCatalog.require(request.recipeId());
        for (CuratedMealCatalog.Requirement part : source.requirements()) {
            int scaled = part.quantity() * request.targetServings() / source.baseServings();
            if (part.quantity() * request.targetServings() % source.baseServings() != 0)
                throw new AdaptationError(422, "QUANTITY_REVIEW_REQUIRED", "이 인분의 재료량은 직접 확인해야 해요.");
            sourceParts.add(new Part(part.name(), scaled, part.unit()));
        }
        List<Line> sourceLines = sourceParts.stream()
                .map(part -> line(part, stock, reservedNeeds, listedItems)).toList();
        List<Part> required = new ArrayList<>(sourceParts);
        Part original = required.stream().filter(p -> p.name().equals(curated.replaceFrom())).findFirst().orElseThrow();
        if (sourceLines.stream().filter(row -> row.name().equals(original.name()))
                .allMatch(row -> row.missing() == 0))
            throw new AdaptationError(422, "SOURCE_ALREADY_AVAILABLE", "원본 레시피를 그대로 만들 수 있어요.");
        Part replacement = new Part(curated.replaceWith().name(),
                curated.replaceWith().quantity() * request.targetServings() / source.baseServings(),
                curated.replaceWith().unit());
        required.remove(original);
        required.add(replacement);
        List<Line> lines = required.stream().map(p -> line(p, stock, reservedNeeds, listedItems)).toList();
        List<String> needsReview = new ArrayList<>(required.stream()
                .filter(part -> stockAmount(stock, part) < part.quantity())
                .filter(part -> stock.stream().anyMatch(row -> normalize(row.getName()).equals(normalize(part.name()))
                        && row.getQuantity() != null && row.getQuantity() > 0
                        && usable(row.getExpirationDate()) && !part.unit().equals(row.getUnit())))
                .map(part -> part.name() + " · 냉장고 단위 확인 (필요 단위 " + part.unit() + ")").toList());
        for (Line line : lines) {
            if (line.missing() == 0) continue;
            if (listedItems.stream().anyMatch(row -> activeListItem(row)
                    && normalize(row.name()).equals(normalize(line.name()))
                    && (!row.quantityConfirmed() || !line.unit().equals(row.unit()))))
                needsReview.add(line.name() + " · 장보기 목록 수량·단위 확인");
        }
        long missingKinds = lines.stream().filter(line -> line.missing() > 0).count();
        long newPurchaseKinds = lines.stream().filter(line -> line.toBuy() > 0).count();
        boolean replacementAvailable = lines.stream().anyMatch(row -> row.name().equals(replacement.name())
                && row.unit().equals(replacement.unit()) && row.missing() == 0);
        String status = !needsReview.isEmpty() ? "REVIEW_REQUIRED" : replacementAvailable
                && (missingKinds == 0 || "ALLOW_ONE_PURCHASE".equals(request.mode()) && newPurchaseKinds <= 1)
                ? "READY" : "NO_VARIANT";
        String reason;
        List<String> steps;
        if ("READY".equals(status)) {
            List<String> allowed = required.stream().map(Part::name).toList();
            List<RecipeAdaptationModel.IngredientUse> modelIngredients = lines.stream()
                    .map(row -> new RecipeAdaptationModel.IngredientUse(row.name(), row.quantity(),
                            row.unit(), Math.max(0, row.stock() - row.reserved()), row.missing(),
                            row.listed(), row.toBuy()))
                    .toList();
            RecipeAdaptationModel.Suggestion suggestion;
            try { suggestion = model.rewrite(recipe.getRcpTtl(), curated.safeSteps(),
                    original.name(), replacement.name(), request.targetServings(), modelIngredients,
                    curated.cookingRule()); }
            catch (IllegalStateException ex) { throw new AdaptationError(503, "AI_UNAVAILABLE", "지금은 제안을 만들지 못했어요. 다시 시도해 주세요."); }
            try { validateSuggestion(suggestion, curated, original.name(), replacement.name(), allowed); }
            catch (AdaptationError unsafe) {
                suggestion = new RecipeAdaptationModel.Suggestion(
                        "AI 제안이 검증을 통과하지 못해 검토된 조리 순서를 표시해요. " + curated.cookingRule(),
                        List.of(curated.safeSteps().split("(?<=\\.)\\s+")));
                validateSuggestion(suggestion, curated, original.name(), replacement.name(), allowed);
            }
            reason = suggestion.reason();
            steps = suggestion.steps();
        } else {
            reason = "REVIEW_REQUIRED".equals(status)
                    ? "냉장고나 장보기 목록의 수량·단위를 확인한 뒤 다시 계산해 주세요."
                    : "현재 냉장고 재료와 장보기 조건으로는 필요한 양을 맞출 수 없어요.";
            steps = List.of();
        }
        RecipeAdaptationDraft draft = new RecipeAdaptationDraft();
        draft.setUserID(userID);
        draft.setRequestId(request.requestId());
        draft.setPayloadHash(requestHash);
        draft.setRecipeId(recipe.getRcpSno());
        draft.setSourceHash(sourceHash(recipe));
        draft.setInventoryHash(inventoryHash);
        draft.setStatus(status);
        draft.setExpiresAt(LocalDateTime.now().plusMinutes(15));
        Preview result = new Preview(null, status, recipe.getRcpSno(), recipe.getRcpTtl(),
                curated.variantTitle(), request.targetServings(), request.mode(), lines,
                new Change("REPLACE", original.name() + " " + original.quantity() + original.unit(),
                        replacement.name() + " " + replacement.quantity() + replacement.unit(), curated.cookingRule()),
                reason, steps, draft.getExpiresAt(), needsReview,
                recipe.getCkgMtrlCn(), recipe.getSteps(), sourceLines);
        if (!inventoryHash.equals(inventoryHash(ingredients.findByUserID(userID),
                shopping.getPlanNeeds(userID), shopping.get(userID)))
                || !draft.getSourceHash().equals(sourceHash(recipes.findById(request.recipeId()).orElse(recipe))))
            throw new AdaptationError(409, "INVENTORY_CHANGED", "냉장고나 원본이 바뀌었어요. 다시 계산해 주세요.");
        draft.setResultJson(toJson(result));
        try { draft = drafts.saveAndFlush(draft); }
        catch (DataIntegrityViolationException duplicate) {
            var existing = drafts.findByUserIDAndRequestId(userID, request.requestId());
            if (existing.isPresent() && requestHash.equals(existing.get().getPayloadHash())) return readDraft(existing.get());
            throw new AdaptationError(409, "REQUEST_REUSED", "같은 요청이 이미 처리됐어요.");
        }
        return withId(result, draft.getId());
    }

    public Preview getDraft(Long id, String userID) {
        return readDraft(drafts.findByIdAndUserID(id, userID)
                .orElseThrow(() -> new AdaptationError(404, "DRAFT_NOT_FOUND", "제안을 찾지 못했어요.")));
    }

    @Transactional
    public ConfirmResult confirm(Long draftId, ConfirmRequest request, String userID) {
        if (request == null || request.requestId() == null || !request.requestId().matches("[A-Za-z0-9_-]{8,80}")
                || !Set.of("MAKE_NOW", "ADD_TO_SHOPPING").contains(request.action()))
            throw new AdaptationError(400, "INVALID_REQUEST", "저장할 방법을 선택해 주세요.");
        users.findByIdForUpdate(userID)
                .orElseThrow(() -> new AdaptationError(401, "AUTH_REQUIRED", "다시 로그인해 주세요."));
        RecipeAdaptationDraft draft = drafts.findByIdAndUserID(draftId, userID)
                .orElseThrow(() -> new AdaptationError(404, "DRAFT_NOT_FOUND", "제안을 찾지 못했어요."));
        if (draft.getConfirmedVariantId() != null) {
            RecipeVariant saved = variants.findByIdAndUserID(draft.getConfirmedVariantId(), userID)
                    .orElseThrow(() -> new AdaptationError(409, "VARIANT_DELETED", "삭제된 변형이에요. 새로 계산해 주세요."));
            if (!request.requestId().equals(draft.getConfirmRequestId())
                    || !request.action().equals(draft.getConfirmAction()))
                throw new AdaptationError(409, "REQUEST_REUSED", "이미 저장한 변형이에요.");
            Long planId = plans.findByUserIDAndRequestId(userID, planRequestId(draftId, request.requestId()))
                    .map(p -> p.getId()).orElse(null);
            return new ConfirmResult(saved.getId(), planId, request.action());
        }
        Preview preview = readDraft(draft);
        if (!"READY".equals(preview.status()))
            throw new AdaptationError(422, "NO_VALID_VARIANT", "확정할 수 있는 변형이 없어요.");
        long missingKinds = preview.ingredients().stream().filter(line -> line.missing() > 0).count();
        if ("MAKE_NOW".equals(request.action()) && missingKinds > 0)
            throw new AdaptationError(422, "PURCHASE_REQUIRED", "부족한 재료를 장보기에 담아 주세요.");
        if ("ADD_TO_SHOPPING".equals(request.action()) && missingKinds == 0)
            throw new AdaptationError(422, "NOTHING_TO_BUY", "살 재료가 없어요. 이대로 만들 수 있어요.");
        RecipeDetail source = recipes.findById(draft.getRecipeId())
                .orElseThrow(() -> new AdaptationError(409, "SOURCE_CHANGED", "원본 레시피가 바뀌었어요."));
        if (!draft.getSourceHash().equals(sourceHash(source)))
            throw new AdaptationError(409, "SOURCE_CHANGED", "원본 레시피가 바뀌었어요. 다시 계산해 주세요.");
        List<Ingredient> latest = ingredients.findByUserID(userID);
        if (!draft.getInventoryHash().equals(inventoryHash(latest,
                shopping.getPlanNeeds(userID), shopping.get(userID))))
            throw new AdaptationError(409, "INVENTORY_CHANGED", "냉장고 또는 장보기 계획이 바뀌었어요. 다시 계산해 주세요.");
        RecipeVariant variant = new RecipeVariant();
        variant.setUserID(userID);
        variant.setSourceRecipeId(source.getRcpSno());
        variant.setTitle(preview.title());
        variant.setResultJson(toJson(preview));
        variant = variants.saveAndFlush(variant);
        Long planId = null;
        if ("ADD_TO_SHOPPING".equals(request.action())) {
            List<ShoppingPlanCreateRequest.ShoppingPlanIngredientRequest> needs = preview.ingredients().stream()
                    .map(line -> new ShoppingPlanCreateRequest.ShoppingPlanIngredientRequest(
                            line.name(), line.quantity(), line.unit(), true)).toList();
            List<ShoppingPlanCreateRequest.ShoppingPlanIngredientRequest> items = preview.ingredients().stream()
                    .filter(line -> line.toBuy() > 0)
                    .map(line -> new ShoppingPlanCreateRequest.ShoppingPlanIngredientRequest(
                            line.name(), line.toBuy(), line.unit(), true)).toList();
            var plan = shopping.addPlan(new ShoppingPlanCreateRequest(planRequestId(draftId, request.requestId()), "public",
                    source.getRcpSno(), preview.title(), preview.servings(), items, needs), userID);
            planId = plan.id();
            var entity = plans.findById(planId).orElseThrow();
            entity.setVariantId(variant.getId());
        }
        draft.setConfirmedVariantId(variant.getId());
        draft.setConfirmRequestId(request.requestId());
        draft.setConfirmAction(request.action());
        draft.setStatus("CONFIRMED");
        return new ConfirmResult(variant.getId(), planId, request.action());
    }

    public SavedVariant variant(Long id, String userID) {
        RecipeVariant row = variants.findByIdAndUserID(id, userID)
                .orElseThrow(() -> new AdaptationError(404, "VARIANT_NOT_FOUND", "저장한 레시피를 찾지 못했어요."));
        return new SavedVariant(row.getId(), row.getSourceRecipeId(), fromJson(row.getResultJson()), row.getCreatedAt());
    }

    public List<VariantSummary> variants(String userID) {
        return variants.findByUserIDOrderByCreatedAtDesc(userID).stream()
                .map(row -> new VariantSummary(row.getId(), row.getSourceRecipeId(), row.getTitle(),
                        fromJson(row.getResultJson()).sourceTitle(), row.getCreatedAt())).toList();
    }

    @Transactional
    public void deleteVariant(Long id, String userID) {
        users.findByIdForUpdate(userID)
                .orElseThrow(() -> new AdaptationError(401, "AUTH_REQUIRED", "다시 로그인해 주세요."));
        RecipeVariant row = variants.findByIdAndUserID(id, userID)
                .orElseThrow(() -> new AdaptationError(404, "VARIANT_NOT_FOUND", "저장한 레시피를 찾지 못했어요."));
        boolean activePlan = plans.findByUserIDAndCanceledAtIsNullAndCompletedAtIsNullOrderByCreatedAtDesc(userID)
                .stream().anyMatch(plan -> id.equals(plan.getVariantId()));
        if (activePlan) throw new AdaptationError(409, "ACTIVE_PLAN_EXISTS", "이 레시피의 장보기 계획을 먼저 완료하거나 취소해 주세요.");
        variants.delete(row);
    }

    private String planRequestId(Long draftId, String confirmRequestId) {
        return "adapt_" + hash(draftId + "|" + confirmRequestId).substring(0, 40);
    }

    private Preview readDraft(RecipeAdaptationDraft draft) {
        if (draft.getExpiresAt().isBefore(LocalDateTime.now()) && draft.getConfirmedVariantId() == null)
            throw new AdaptationError(410, "DRAFT_EXPIRED", "제안이 만료됐어요. 다시 계산해 주세요.");
        return withId(fromJson(draft.getResultJson()), draft.getId());
    }

    private Preview withId(Preview row, Long id) {
        return new Preview(id, row.status(), row.sourceRecipeId(), row.sourceTitle(), row.title(),
                row.servings(), row.mode(), row.ingredients(), row.change(), row.reason(), row.steps(),
                row.expiresAt(), row.needsReview(), row.sourceIngredients(), row.sourceSteps(), row.sourceLines());
    }

    private void validateSuggestion(RecipeAdaptationModel.Suggestion suggestion, Curated curated, String from, String to,
                                    List<String> allowed) {
        if (suggestion == null || suggestion.reason() == null || suggestion.reason().isBlank()
                || suggestion.reason().length() > 200 || suggestion.steps() == null
                || suggestion.steps().size() < 2 || suggestion.steps().size() > 5)
            throw new AdaptationError(503, "AI_UNAVAILABLE", "조리 순서를 확인하지 못했어요.");
        String all = String.join(" ", suggestion.steps());
        if (all.contains(from) || !all.contains(to) || all.contains("반숙") || suggestion.steps().stream()
                .anyMatch(step -> step == null || step.isBlank() || step.length() > 180))
            throw new AdaptationError(503, "AI_UNAVAILABLE", "조리 순서를 확인하지 못했어요.");
        for (String name : allowed) {
            if (!all.contains(name) && !("달걀".equals(name) && all.contains("계란"))
                    && !("참치캔".equals(name) && all.contains("참치")))
                throw new AdaptationError(503, "AI_UNAVAILABLE", "조리 순서를 확인하지 못했어요.");
        }
        boolean hasEgg = allowed.stream().anyMatch(name -> "달걀".equals(name) || "계란".equals(name));
        String firstEggStep = suggestion.steps().stream()
                .filter(step -> step.contains("달걀") || step.contains("계란")).findFirst().orElse("");
        boolean eggCooked = firstEggStep.matches(".*완전히.{0,8}익.*");
        if (hasEgg && !eggCooked) throw new AdaptationError(503, "AI_UNAVAILABLE", "달걀 조리 순서를 확인하지 못했어요.");
        if (curated.id() == 900001L && suggestion.steps().stream()
                .noneMatch(step -> step.contains("양파") && step.contains("볶")))
            throw new AdaptationError(503, "AI_UNAVAILABLE", "양파 조리 순서를 확인하지 못했어요.");
        if (curated.id() == 900001L && suggestion.steps().stream()
                .noneMatch(step -> step.contains("달걀") && step.contains("밥") && step.contains("올")))
            throw new AdaptationError(503, "AI_UNAVAILABLE", "달걀을 담는 순서를 확인하지 못했어요.");
        if (curated.id() == 900002L && !suggestion.steps().get(suggestion.steps().size() - 1).contains("참기름"))
            throw new AdaptationError(503, "AI_UNAVAILABLE", "참기름 조리 순서를 확인하지 못했어요.");
        if (curated.id() == 900003L && suggestion.steps().stream()
                .noneMatch(step -> step.contains("오이") && step.contains("씻") && step.contains("물기")))
            throw new AdaptationError(503, "AI_UNAVAILABLE", "오이 손질 순서를 확인하지 못했어요.");
        if (curated.id() == 900022L) {
            int bowl = -1;
            int topping = -1;
            for (int i = 0; i < suggestion.steps().size(); i++) {
                String step = suggestion.steps().get(i);
                if (bowl < 0 && step.contains("그릇")) bowl = i;
                if (topping < 0 && step.contains("바나나") && step.contains("견과류") && step.contains("꿀")) topping = i;
            }
            if (bowl < 0 || topping < bowl)
                throw new AdaptationError(503, "AI_UNAVAILABLE", "오트밀을 담는 순서를 확인하지 못했어요.");
        }
    }

    private boolean sourceMatches(RecipeDetail recipe, Curated curated) {
        if (!curated.title().equals(recipe.getRcpTtl())) return false;
        try { mealCatalog.require(curated.id()); }
        catch (IllegalArgumentException error) { return false; }
        return curated.title().equals(recipe.getRcpTtl())
                && curated.rawIngredients().equals(recipe.getCkgMtrlCn())
                && curated.rawSteps().equals(recipe.getSteps());
    }

    private Line line(Part part, List<Ingredient> stock, List<ShoppingPlanNeedDTO> reservedNeeds,
                      List<ShoppingListItemDTO> listedItems) {
        int available = stockAmount(stock, part);
        int reserved = reservedNeeds.stream()
                .filter(row -> normalize(row.name()).equals(normalize(part.name())) && part.unit().equals(row.unit()))
                .mapToInt(row -> row.quantity() == null ? 0 : row.quantity()).sum();
        int missing = Math.max(0, part.quantity() + reserved - available);
        int listed = Math.min(missing, listedItems.stream()
                .filter(this::activeListItem)
                .filter(row -> row.quantityConfirmed() && part.unit().equals(row.unit())
                        && normalize(row.name()).equals(normalize(part.name())))
                .mapToInt(row -> row.quantity() == null ? 0 : row.quantity()).sum());
        return new Line(part.name(), part.quantity(), part.unit(), available, reserved,
                missing, listed, Math.max(0, missing - listed));
    }

    private boolean activeListItem(ShoppingListItemDTO row) {
        return row.completedAt() == null && row.fridgeIngredientId() == null;
    }

    private int stockAmount(List<Ingredient> stock, Part part) {
        return stock.stream().filter(row -> normalize(row.getName()).equals(normalize(part.name()))
                && part.unit().equals(row.getUnit()) && row.getQuantity() != null
                && row.getQuantity() > 0 && usable(row.getExpirationDate()))
                .mapToInt(Ingredient::getQuantity).sum();
    }

    private boolean usable(String expiry) {
        if (expiry == null || expiry.isBlank()) return true;
        try { return !LocalDate.parse(expiry).isBefore(LocalDate.now()); }
        catch (DateTimeParseException error) { return false; }
    }

    private String inventoryHash(List<Ingredient> stock, List<ShoppingPlanNeedDTO> reservedNeeds,
                                 List<ShoppingListItemDTO> listedItems) {
        StringBuilder value = new StringBuilder();
        stock.stream().sorted(Comparator.comparing(Ingredient::getId)).forEach(row -> value.append(row.getId())
                .append('|').append(row.getName()).append('|').append(row.getQuantity()).append('|')
                .append(row.getUnit()).append('|').append(row.getExpirationDate()).append(';'));
        reservedNeeds.stream().sorted(Comparator.comparing(row -> row.planId() + "|" + row.name()))
                .forEach(row -> value.append("need|").append(row.planId()).append('|').append(row.name())
                        .append('|').append(row.quantity()).append('|').append(row.unit()).append(';'));
        listedItems.stream().filter(this::activeListItem).sorted(Comparator.comparing(ShoppingListItemDTO::id))
                .forEach(row -> value.append("list|").append(row.id()).append('|').append(row.name())
                        .append('|').append(row.quantity()).append('|').append(row.unit()).append('|')
                        .append(row.quantityConfirmed()).append('|').append(row.purchased()).append(';'));
        return hash(value.toString());
    }

    private String sourceHash(RecipeDetail recipe) {
        return hash(recipe.getRcpTtl() + "|" + recipe.getCkgMtrlCn() + "|" + recipe.getSteps());
    }

    private String normalize(String name) {
        if (name == null) return "";
        String compact = name.replaceAll("\\s+", "").toLowerCase(Locale.ROOT);
        return switch (compact) {
            case "계란" -> "달걀";
            case "배추김치" -> "김치";
            case "다진마늘" -> "마늘";
            default -> compact;
        };
    }

    private String hash(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch (Exception error) { throw new IllegalStateException(error); }
    }

    private String toJson(Preview row) {
        try { return json.writeValueAsString(row); }
        catch (JsonProcessingException error) { throw new IllegalStateException(error); }
    }

    private Preview fromJson(String value) {
        try {
            Preview row = json.readValue(value, Preview.class);
            return new Preview(row.draftId(), row.status(), row.sourceRecipeId(), row.sourceTitle(),
                    row.title(), row.servings(), row.mode(), normalizeLegacyLines(row.ingredients()),
                    row.change(), row.reason(), row.steps(), row.expiresAt(), row.needsReview(),
                    row.sourceIngredients(), row.sourceSteps(), normalizeLegacyLines(row.sourceLines()));
        }
        catch (JsonProcessingException error) { throw new IllegalStateException(error); }
    }

    private List<Line> normalizeLegacyLines(List<Line> lines) {
        if (lines == null) return null;
        return lines.stream().map(row -> row.missing() > 0 && row.listed() == 0 && row.toBuy() == 0
                ? new Line(row.name(), row.quantity(), row.unit(), row.stock(), row.reserved(),
                        row.missing(), 0, row.missing()) : row).toList();
    }

    public static class AdaptationError extends RuntimeException {
        public final int status;
        public final String code;
        public AdaptationError(int status, String code, String message) {
            super(message);
            this.status = status;
            this.code = code;
        }
    }
}
