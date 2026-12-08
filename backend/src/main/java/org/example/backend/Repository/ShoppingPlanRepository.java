package org.example.backend.Repository;

import org.example.backend.Entity.ShoppingPlan;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ShoppingPlanRepository extends JpaRepository<ShoppingPlan, Long> {
    List<ShoppingPlan> findByUserIDAndCanceledAtIsNullOrderByCreatedAtDesc(String userID);
    List<ShoppingPlan> findByUserIDAndCanceledAtIsNullAndCompletedAtIsNullOrderByCreatedAtDesc(String userID);
    Optional<ShoppingPlan> findByUserIDAndRequestId(String userID, String requestId);
    Optional<ShoppingPlan> findByIdAndUserID(Long id, String userID);
    List<ShoppingPlan> findByUserIDAndGroupIdOrderByPlannedCookDate(String userID, Long groupId);
}
