package org.example.backend.Repository;

import org.example.backend.Entity.RecipeVariant;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface RecipeVariantRepository extends JpaRepository<RecipeVariant, Long> {
    Optional<RecipeVariant> findByIdAndUserID(Long id, String userID);
    List<RecipeVariant> findByUserIDOrderByCreatedAtDesc(String userID);
}
