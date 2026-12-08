package org.example.backend.Dto;

public record ShoppingListTransferRequest(String category, Integer quantity, String unit,
                                          String expirationDate, Integer contentAmount, String contentUnit) {}
