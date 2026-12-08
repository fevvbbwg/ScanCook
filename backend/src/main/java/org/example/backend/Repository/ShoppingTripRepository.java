package org.example.backend.Repository;

import org.example.backend.Entity.ShoppingTrip;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface ShoppingTripRepository extends JpaRepository<ShoppingTrip, Long> {
    Optional<ShoppingTrip> findFirstByUserIDAndEndedAtIsNullOrderByIdDesc(String userID);
}
