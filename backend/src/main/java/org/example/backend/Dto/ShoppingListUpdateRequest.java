package org.example.backend.Dto;

public record ShoppingListUpdateRequest(String name, String category, Integer quantity,
                                        String unit, String note) {}
