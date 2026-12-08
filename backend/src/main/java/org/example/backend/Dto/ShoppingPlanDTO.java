package org.example.backend.Dto;

import java.time.LocalDateTime;
import java.time.LocalDate;

public record ShoppingPlanDTO(Long id, String recipeTitle, String recipeType, Long recipeId,
                              Integer servings, LocalDateTime createdAt, int itemCount, Long variantId,
                              Long groupId, LocalDate plannedCookDate) {}
