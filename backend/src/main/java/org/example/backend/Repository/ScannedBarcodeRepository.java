package org.example.backend.Repository;

import org.example.backend.Entity.ScannedBarcode;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ScannedBarcodeRepository extends JpaRepository<ScannedBarcode, Long> {
    List<ScannedBarcode> findTop100ByUserIDOrderByScannedAtDesc(String userID);
}
