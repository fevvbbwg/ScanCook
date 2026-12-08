package org.example.backend.Dto;

public record ShoppingListCreateRequest(String name, String recipeTitle, String category,
                                        Integer quantity, String unit, String note) {}
