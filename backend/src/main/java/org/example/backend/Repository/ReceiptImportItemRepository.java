package org.example.backend.Repository;

import org.example.backend.Entity.ReceiptImportItem;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface ReceiptImportItemRepository extends JpaRepository<ReceiptImportItem, Long> {
    Optional<ReceiptImportItem> findByIdAndUserID(Long id, String userID);
}
