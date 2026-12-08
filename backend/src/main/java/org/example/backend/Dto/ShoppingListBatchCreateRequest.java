package org.example.backend.Dto;

import java.util.List;

public record ShoppingListBatchCreateRequest(List<String> names, String recipeTitle) {}
