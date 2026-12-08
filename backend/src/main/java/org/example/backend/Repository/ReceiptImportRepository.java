package org.example.backend.Repository;

import org.example.backend.Entity.ReceiptImport;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ReceiptImportRepository extends JpaRepository<ReceiptImport, Long> {
    Optional<ReceiptImport> findByUserIDAndRequestId(String userID, String requestId);
}
