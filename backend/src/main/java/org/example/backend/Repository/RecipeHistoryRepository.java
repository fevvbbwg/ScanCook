package org.example.backend.Repository;

import org.example.backend.Entity.RecipeHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.Pageable;
import java.util.List;
import java.util.Optional;

public interface RecipeHistoryRepository extends JpaRepository<RecipeHistory, Long> {
    List<RecipeHistory> findByUser_UserIDOrderByCreatedAtDesc(String userID, Pageable pageable);
    Optional<RecipeHistory> findFirstByUser_UserIDAndRecipeDetail_RcpSno(String userID, Long recipeId);
}
