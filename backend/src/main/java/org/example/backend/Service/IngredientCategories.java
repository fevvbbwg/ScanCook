package org.example.backend.Service;

import java.util.Set;

public final class IngredientCategories {
    public static final Set<String> ALLOWED = Set.of(
            "채소", "과일", "유제품", "달걀·난류", "육류", "수산물", "곡류", "냉동식품", "음료", "조미료", "기타"
    );

    private IngredientCategories() {}

    public static boolean isAllowed(String category) {
        return category != null && ALLOWED.contains(category.trim());
    }
}
