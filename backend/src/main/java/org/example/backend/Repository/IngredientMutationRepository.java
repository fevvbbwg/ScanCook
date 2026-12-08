package org.example.backend.Repository;

import org.example.backend.Entity.IngredientMutation;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface IngredientMutationRepository extends JpaRepository<IngredientMutation, Long> {
    Optional<IngredientMutation> findByUserIDAndKindAndRequestId(String userID, String kind, String requestId);
}
