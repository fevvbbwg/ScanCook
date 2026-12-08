package org.example.backend.Dto;

import java.util.List;

public record ShoppingListBatchResult(int requestedCount, int uniqueCount, int createdCount,
                                      int mergedCount, List<ShoppingListItemDTO> items) {}
