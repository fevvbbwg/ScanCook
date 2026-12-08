package org.example.backend.Dto;

import java.time.LocalDateTime;

public record UserRecipeSummaryDTO(
        Long id,
        String title,
        String description,
        String ingredients,
        String category,
        String servings,
        String cookingTime,
        boolean hasImage,
        LocalDateTime updatedAt
) {}
