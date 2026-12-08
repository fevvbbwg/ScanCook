package org.example.backend;

import org.example.backend.Entity.Ingredient;
import org.example.backend.Entity.User;
import org.example.backend.Dto.ShoppingListCreateRequest;
import org.example.backend.Repository.IngredientRepository;
import org.example.backend.Repository.RecipeVariantRepository;
import org.example.backend.Repository.ShoppingPlanRepository;
import org.example.backend.Repository.UserRepository;
import org.example.backend.Service.RecipeAdaptationModel;
import org.example.backend.Service.RecipeAdaptationService;
import org.example.backend.Service.RecipeAdaptationService.AdaptationError;
import org.example.backend.Service.ShoppingListService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;

@SpringBootTest
@ActiveProfiles("local")
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:recipe_adaptation;MODE=MySQL;DATABASE_TO_LOWER=TRUE;NON_KEYWORDS=USER",
        "spring.jpa.hibernate.ddl-auto=create-drop"
})
class RecipeAdaptationFlowTests {
    @Autowired RecipeAdaptationService service;
    @Autowired IngredientRepository ingredients;
    @Autowired RecipeVariantRepository variants;
    @Autowired ShoppingPlanRepository plans;
    @Autowired UserRepository users;
    @Autowired ShoppingListService shopping;
    @MockitoBean RecipeAdaptationModel model;

    @Test
    void previewConfirmAndRetryDoNotConsumeInventoryOrDuplicateVariant() {
        when(model.enabled()).thenReturn(true);
        assertEquals(5, service.availableRecipes().size());
        when(model.rewrite(anyString(), anyString(), anyString(), anyString(), anyInt(), anyList(), anyString()))
                .thenReturn(new RecipeAdaptationModel.Suggestion("버터 대신 참기름을 마지막에 넣어요.",
                        List.of("밥 위에 완전히 익힌 달걀을 올려요.", "간장과 참기름을 두르고 김가루를 뿌려요.")));
        String owner = account();
        stock(owner, "밥", 1, "팩");
        stock(owner, "달걀", 1, "개");
        stock(owner, "간장", 10, "ml");
        stock(owner, "참기름", 10, "ml");
        stock(owner, "김가루", 1, "봉");

        String previewId = requestId();
        var input = new RecipeAdaptationService.PreviewRequest(previewId, "public", 900002L, 1, "PANTRY_ONLY");
        var preview = service.preview(input, owner);
        assertEquals("READY", preview.status());
        assertTrue(preview.sourceSteps().contains("버터"));
        assertEquals(1, preview.sourceLines().stream().filter(row -> row.missing() > 0).count());
        assertEquals(0, preview.ingredients().stream().filter(row -> row.missing() > 0).count());
        assertEquals(preview.draftId(), service.preview(input, owner).draftId());
        assertEquals(0, preview.ingredients().stream().mapToInt(RecipeAdaptationService.Line::missing).sum());

        String confirmId = requestId();
        var confirm = new RecipeAdaptationService.ConfirmRequest(confirmId, "MAKE_NOW");
        var result = service.confirm(preview.draftId(), confirm, owner);
        assertEquals(result.variantId(), service.confirm(preview.draftId(), confirm, owner).variantId());
        assertEquals(preview.sourceSteps(), service.variant(result.variantId(), owner).recipe().sourceSteps());
        assertNull(result.shoppingPlanId());
        assertEquals(1, variants.findByUserIDOrderByCreatedAtDesc(owner).size());
        assertEquals(10, ingredients.findByUserID(owner).stream()
                .filter(row -> row.getName().equals("참기름")).findFirst().orElseThrow().getQuantity());
        assertThrows(AdaptationError.class, () -> service.variant(result.variantId(), account()));
        service.deleteVariant(result.variantId(), owner);
        assertTrue(service.variants(owner).isEmpty());
        assertEquals("VARIANT_DELETED", assertThrows(AdaptationError.class,
                () -> service.confirm(preview.draftId(), confirm, owner)).code);
    }

    @Test
    void tunaMayoAdaptationUsesTheReviewedCucumberSubstitution() {
        when(model.enabled()).thenReturn(true);
        when(model.rewrite(anyString(), anyString(), anyString(), anyString(), anyInt(), anyList(), anyString()))
                .thenReturn(new RecipeAdaptationModel.Suggestion("양파 대신 오이를 넣어 산뜻하게 만들어요.", List.of(
                        "밥을 준비하고 참치캔은 기름을 빼 마요네즈와 섞어요.",
                        "오이를 깨끗이 씻어 물기를 빼고 얇게 썰어요.",
                        "밥에 참치마요와 오이를 올리고 김가루를 뿌려요.")));
        String owner = account();
        stock(owner, "밥", 200, "g");
        stock(owner, "참치캔", 100, "g");
        stock(owner, "마요네즈", 15, "g");
        stock(owner, "오이", 30, "g");
        stock(owner, "김가루", 2, "g");

        var preview = service.preview(new RecipeAdaptationService.PreviewRequest(
                requestId(), "public", 900003L, 1, "PANTRY_ONLY"), owner);

        assertEquals("READY", preview.status());
        assertEquals("양파 30g", preview.change().from());
        assertEquals("오이 30g", preview.change().to());
        assertTrue(preview.steps().stream().anyMatch(step -> step.contains("오이") && step.contains("씻") && step.contains("물기")));
        assertFalse(String.join(" ", preview.steps()).contains("양파"));
    }

    @Test
    void changedInventoryBlocksConfirmation() {
        when(model.enabled()).thenReturn(true);
        when(model.rewrite(anyString(), anyString(), anyString(), anyString(), anyInt(), anyList(), anyString()))
                .thenReturn(new RecipeAdaptationModel.Suggestion("참기름을 마지막에 넣어요.",
                        List.of("밥 위에 완전히 익힌 달걀을 올려요.", "간장과 참기름을 두르고 김가루를 뿌려요.")));
        String owner = account();
        stock(owner, "밥", 1, "팩");
        stock(owner, "달걀", 1, "개");
        stock(owner, "간장", 10, "ml");
        Ingredient oil = stock(owner, "참기름", 10, "ml");
        stock(owner, "김가루", 1, "봉");
        var preview = service.preview(new RecipeAdaptationService.PreviewRequest(requestId(),
                "public", 900002L, 1, "PANTRY_ONLY"), owner);
        oil.setQuantity(5);
        ingredients.saveAndFlush(oil);
        AdaptationError error = assertThrows(AdaptationError.class, () -> service.confirm(preview.draftId(),
                new RecipeAdaptationService.ConfirmRequest(requestId(), "MAKE_NOW"), owner));
        assertEquals("INVENTORY_CHANGED", error.code);
        assertTrue(variants.findByUserIDOrderByCreatedAtDesc(owner).isEmpty());
    }

    @Test
    void purchaseModeCannotBeConfirmedAsReadyToCook() {
        when(model.enabled()).thenReturn(true);
        when(model.rewrite(anyString(), anyString(), anyString(), anyString(), anyInt(), anyList(), anyString()))
                .thenReturn(new RecipeAdaptationModel.Suggestion("버터 대신 참기름을 마지막에 넣어요.",
                        List.of("밥 위에 완전히 익힌 달걀을 올려요.", "간장과 참기름을 두르고 김가루를 뿌려요.")));
        String owner = account();
        stock(owner, "밥", 1, "팩");
        stock(owner, "달걀", 1, "개");
        stock(owner, "간장", 10, "ml");
        stock(owner, "참기름", 10, "ml");
        var preview = service.preview(new RecipeAdaptationService.PreviewRequest(requestId(),
                "public", 900002L, 1, "ALLOW_ONE_PURCHASE"), owner);
        assertEquals("READY", preview.status());
        assertEquals(1, preview.ingredients().stream().filter(row -> row.missing() > 0).count());
        AdaptationError error = assertThrows(AdaptationError.class, () -> service.confirm(preview.draftId(),
                new RecipeAdaptationService.ConfirmRequest(requestId(), "MAKE_NOW"), owner));
        assertEquals("PURCHASE_REQUIRED", error.code);
        var result = service.confirm(preview.draftId(),
                new RecipeAdaptationService.ConfirmRequest(requestId(), "ADD_TO_SHOPPING"), owner);
        assertEquals(1, plans.findById(result.shoppingPlanId()).map(plan -> plan.getVariantId() != null ? 1 : 0).orElse(0));
        assertEquals("ACTIVE_PLAN_EXISTS", assertThrows(AdaptationError.class,
                () -> service.deleteVariant(result.variantId(), owner)).code);
        shopping.cancelPlan(result.shoppingPlanId(), owner);
        service.deleteVariant(result.variantId(), owner);
        assertEquals(1, ingredients.findByUserID(owner).stream()
                .filter(row -> row.getName().equals("밥")).findFirst().orElseThrow().getQuantity());
    }

    @Test
    void incompatibleStockUnitRequiresCorrectionBeforeAiCall() {
        when(model.enabled()).thenReturn(true);
        String owner = account();
        stock(owner, "밥", 1, "개");
        stock(owner, "달걀", 1, "개");
        stock(owner, "간장", 10, "ml");
        stock(owner, "참기름", 10, "ml");
        stock(owner, "김가루", 1, "봉");
        var preview = service.preview(new RecipeAdaptationService.PreviewRequest(requestId(),
                "public", 900002L, 1, "PANTRY_ONLY"), owner);
        assertEquals("REVIEW_REQUIRED", preview.status());
        assertTrue(preview.needsReview().stream().anyMatch(name -> name.startsWith("밥")));
        AdaptationError error = assertThrows(AdaptationError.class, () -> service.confirm(preview.draftId(),
                new RecipeAdaptationService.ConfirmRequest(requestId(), "MAKE_NOW"), owner));
        assertEquals("NO_VALID_VARIANT", error.code);
    }

    @Test
    void existingShoppingItemIsReusedWithoutDuplicatePurchase() {
        when(model.enabled()).thenReturn(true);
        when(model.rewrite(anyString(), anyString(), anyString(), anyString(), anyInt(), anyList(), anyString()))
                .thenReturn(new RecipeAdaptationModel.Suggestion("버터 대신 참기름을 마지막에 넣어요.",
                        List.of("밥 위에 완전히 익힌 달걀을 올려요.", "간장과 참기름을 두르고 김가루를 뿌려요.")));
        String owner = account();
        stock(owner, "밥", 1, "팩");
        stock(owner, "달걀", 1, "개");
        stock(owner, "간장", 10, "ml");
        stock(owner, "참기름", 10, "ml");
        shopping.add(new ShoppingListCreateRequest("김가루", null, null, 1, "봉", null), owner);

        var preview = service.preview(new RecipeAdaptationService.PreviewRequest(requestId(),
                "public", 900002L, 1, "ALLOW_ONE_PURCHASE"), owner);
        assertEquals("READY", preview.status());
        var garnish = preview.ingredients().stream().filter(row -> row.name().equals("김가루")).findFirst().orElseThrow();
        assertEquals(1, garnish.missing());
        assertEquals(1, garnish.listed());
        assertEquals(0, garnish.toBuy());

        var result = service.confirm(preview.draftId(),
                new RecipeAdaptationService.ConfirmRequest(requestId(), "ADD_TO_SHOPPING"), owner);
        assertEquals(0, shopping.getPlans(owner).stream()
                .filter(plan -> plan.id().equals(result.shoppingPlanId())).findFirst().orElseThrow().itemCount());
        assertEquals(1, shopping.get(owner).stream().filter(item -> item.name().equals("김가루")).count());
    }

    @Test
    void shoppingListChangeInvalidatesPreviewBeforeSaving() {
        when(model.enabled()).thenReturn(true);
        when(model.rewrite(anyString(), anyString(), anyString(), anyString(), anyInt(), anyList(), anyString()))
                .thenReturn(new RecipeAdaptationModel.Suggestion("버터 대신 참기름을 마지막에 넣어요.",
                        List.of("밥 위에 완전히 익힌 달걀을 올려요.", "간장과 참기름을 두르고 김가루를 뿌려요.")));
        String owner = account();
        stock(owner, "밥", 1, "팩");
        stock(owner, "달걀", 1, "개");
        stock(owner, "간장", 10, "ml");
        stock(owner, "참기름", 10, "ml");
        shopping.add(new ShoppingListCreateRequest("김가루", null, null, 1, "봉", null), owner);
        var preview = service.preview(new RecipeAdaptationService.PreviewRequest(requestId(),
                "public", 900002L, 1, "ALLOW_ONE_PURCHASE"), owner);
        shopping.add(new ShoppingListCreateRequest("김가루", null, null, 2, "봉", null), owner);
        AdaptationError error = assertThrows(AdaptationError.class, () -> service.confirm(preview.draftId(),
                new RecipeAdaptationService.ConfirmRequest(requestId(), "ADD_TO_SHOPPING"), owner));
        assertEquals("INVENTORY_CHANGED", error.code);
        assertTrue(service.variants(owner).isEmpty());
    }

    @Test
    void unsafeModelStepsUseReviewedCookingSteps() {
        when(model.enabled()).thenReturn(true);
        when(model.rewrite(anyString(), anyString(), anyString(), anyString(), anyInt(), anyList(), anyString()))
                .thenReturn(new RecipeAdaptationModel.Suggestion("버터 대신 참기름을 사용해요.",
                        List.of("밥 위에 달걀을 올려요.", "간장과 김가루를 뿌린 뒤 참기름을 넣어요.")));
        String owner = account();
        stock(owner, "밥", 1, "팩");
        stock(owner, "달걀", 1, "개");
        stock(owner, "간장", 10, "ml");
        stock(owner, "참기름", 10, "ml");
        stock(owner, "김가루", 1, "봉");
        var preview = service.preview(new RecipeAdaptationService.PreviewRequest(
                requestId(), "public", 900002L, 1, "PANTRY_ONLY"), owner);
        assertEquals("READY", preview.status());
        assertTrue(preview.reason().startsWith("AI 제안이 검증을 통과하지 못해"));
        assertTrue(preview.steps().get(0).contains("달걀을 완전히 익"));
        assertTrue(preview.steps().get(preview.steps().size() - 1).contains("참기름"));
        assertTrue(service.variants(owner).isEmpty());
    }

    private String account() {
        String id = "adapt_" + UUID.randomUUID().toString().substring(0, 8);
        User user = new User();
        user.setUserID(id);
        user.setUsername("테스터");
        user.setEmail(id + "@example.com");
        user.setPassword("test-hash");
        users.saveAndFlush(user);
        return id;
    }

    private Ingredient stock(String owner, String name, int quantity, String unit) {
        Ingredient row = new Ingredient();
        row.setUserID(owner);
        row.setName(name);
        row.setCategory("기타");
        row.setQuantity(quantity);
        row.setUnit(unit);
        return ingredients.saveAndFlush(row);
    }

    private String requestId() { return "adapt_" + UUID.randomUUID().toString().replace("-", ""); }
}
