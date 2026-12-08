package org.example.backend.Service;

import org.example.backend.Dto.RecipeHistoryDTO;
import java.util.List;

public interface RecipeHistoryService {
    void saveRecipeHistory(String userID, String recipeId);
    List<RecipeHistoryDTO> getUserRecipeHistory(String userID);
}
