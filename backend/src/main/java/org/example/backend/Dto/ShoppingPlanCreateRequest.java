package org.example.backend.Dto;

import java.util.List;
import java.time.LocalDate;

public record ShoppingPlanCreateRequest(String requestId, String recipeType, Long recipeId,
                                        String recipeTitle, Integer servings,
                                        List<ShoppingPlanIngredientRequest> items,
                                        List<ShoppingPlanIngredientRequest> needs,
                                        LocalDate plannedCookDate) {
    public ShoppingPlanCreateRequest(String requestId, String recipeType, Long recipeId,
                                     String recipeTitle, Integer servings,
                                     List<ShoppingPlanIngredientRequest> items,
                                     List<ShoppingPlanIngredientRequest> needs) {
        this(requestId, recipeType, recipeId, recipeTitle, servings, items, needs, null);
    }
    public record ShoppingPlanIngredientRequest(String name, Integer quantity, String unit,
                                               Boolean quantityConfirmed) {}
}
