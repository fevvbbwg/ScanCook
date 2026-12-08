package org.example.backend.Repository;

import org.example.backend.Entity.ShoppingPlanNeed;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ShoppingPlanNeedRepository extends JpaRepository<ShoppingPlanNeed, Long> {
    List<ShoppingPlanNeed> findByUserID(String userID);
    List<ShoppingPlanNeed> findByUserIDAndPlanId(String userID, Long planId);
}
