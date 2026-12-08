package org.example.backend.Repository;

import org.example.backend.Entity.UserRecipe;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.example.backend.Dto.UserRecipeSummaryDTO;

import java.util.List;

public interface UserRecipeRepository extends JpaRepository<UserRecipe, Long> {
    @Query("select new org.example.backend.Dto.UserRecipeSummaryDTO(r.id, r.title, r.description, r.ingredients, "
            + "r.category, r.servings, r.cookingTime, case when r.imageBase64 is null or r.imageBase64 = '' then false else true end, r.updatedAt) "
            + "from UserRecipe r where r.userId = :userId order by r.updatedAt desc")
    List<UserRecipeSummaryDTO> findSummariesByUserId(@Param("userId") String userId);
}
