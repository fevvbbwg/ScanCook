package org.example.backend.Dto;

import java.time.LocalDateTime;

public record ShoppingListItemDTO(Long id, String name, String category, Integer quantity, String unit,
                                  String note, boolean purchased, String sourceRecipeTitles,
                                  Long fridgeIngredientId, LocalDateTime createdAt,
                                  LocalDateTime purchasedAt, LocalDateTime transferredAt,
                                  Long planId, boolean quantityConfirmed, String storageLocation,
                                  LocalDateTime completedAt, String requestedName, Long tripId) {}
