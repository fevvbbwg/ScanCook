package org.example.backend.Service;

import org.example.backend.Entity.RecipeDetail;

import java.util.List;

public interface RecipeSearchService {
    List<RecipeDetail> searchRecipes(String keyword);
}
