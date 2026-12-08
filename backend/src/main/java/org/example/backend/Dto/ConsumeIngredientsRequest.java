package org.example.backend.Dto;

import java.util.List;

public record ConsumeIngredientsRequest(String userID, List<Item> items) {
    public record Item(Long id, Integer quantity) {}
}
