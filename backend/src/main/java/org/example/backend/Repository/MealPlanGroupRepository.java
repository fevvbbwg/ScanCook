package org.example.backend.Repository;

import org.example.backend.Entity.MealPlanGroup;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface MealPlanGroupRepository extends JpaRepository<MealPlanGroup, Long> {
    Optional<MealPlanGroup> findByUserIDAndRequestId(String userID, String requestId);
    Optional<MealPlanGroup> findByIdAndUserID(Long id, String userID);
}
