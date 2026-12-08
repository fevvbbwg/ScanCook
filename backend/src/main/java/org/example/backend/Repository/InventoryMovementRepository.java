package org.example.backend.Repository;

import org.example.backend.Entity.InventoryMovement;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface InventoryMovementRepository extends JpaRepository<InventoryMovement, Long> {
    List<InventoryMovement> findByUserIDAndCanonicalNameAndUnitOrderByIdAsc(String userID, String canonicalName, String unit);
    List<InventoryMovement> findByUserIDAndReasonAndSourceId(String userID, String reason, Long sourceId);
    boolean existsByUserIDAndIngredientId(String userID, Long ingredientId);
}
