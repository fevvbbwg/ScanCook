package org.example.backend.Dto;

import java.util.List;

public record ShoppingListPurchaseBatchRequest(List<Long> ids, boolean purchased) {}
