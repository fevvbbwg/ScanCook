-- Apply to an existing MariaDB database if the legacy scanned_barcode table is absent.
CREATE TABLE IF NOT EXISTS scanned_barcode (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    barcode_value VARCHAR(255) NULL,
    scanned_at DATETIME NULL,
    user_id VARCHAR(255) NULL,
    INDEX idx_scanned_barcode_owner_time (user_id, scanned_at)
);
