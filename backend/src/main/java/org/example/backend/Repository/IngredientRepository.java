package org.example.backend.Repository;

import org.example.backend.Entity.Ingredient;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface IngredientRepository extends JpaRepository<Ingredient, Long> {
    List<Ingredient> findByUserID(String userID);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select ingredient from Ingredient ingredient where ingredient.id = :id")
    Optional<Ingredient> findByIdForUpdate(@Param("id") Long id);
}
