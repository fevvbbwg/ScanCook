package org.example.backend.Service;

import org.example.backend.Dto.IngredientDTO;
import org.example.backend.Dto.ConsumeIngredientsRequest;
import java.util.List;

public interface IngredientService {
    void saveIngredient(IngredientDTO ingredientDTO);
    List<IngredientDTO> getIngredients(String userID);
    void deleteIngredient(Long id, String userID);
    void updateIngredient(Long id, IngredientDTO dto, String userID);
    int consumeIngredients(ConsumeIngredientsRequest request);
    int consumeIngredients(ConsumeIngredientsRequest request, Long planId);
    int increaseIngredient(Long id, String userID, int amount, String unit);
}
