package org.example.backend.Dto;

public record ShoppingListCompleteRequest(String storageLocation, String category,
                                          Integer quantity, String unit, String expirationDate,
                                          Integer contentAmount, String contentUnit) {}
