package org.example.backend.Dto;

import java.util.List;

public record ReceiptBatchRequest(String requestId, List<Item> items) {
    public record Item(String name, String category, Integer quantity, String unit,
                       String storageLocation, Long shoppingItemId,
                       Integer contentAmount, String contentUnit) {}
}
