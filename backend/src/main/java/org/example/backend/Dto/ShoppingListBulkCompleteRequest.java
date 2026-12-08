package org.example.backend.Dto;

import java.util.List;

public record ShoppingListBulkCompleteRequest(List<Item> items) {
    public record Item(Long id, String storageLocation, Integer quantity, String unit,
                       Integer contentAmount, String contentUnit) {}
}
