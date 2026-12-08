-- Apply to existing MariaDB installations after user_auth.sql and ingredient_quantity.sql/note.sql.
CREATE TABLE IF NOT EXISTS user_recipe (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    title VARCHAR(150) NOT NULL,
    description VARCHAR(2000) NULL,
    ingredients VARCHAR(2000) NULL,
    steps VARCHAR(10000) NULL,
    category VARCHAR(255) NULL,
    servings VARCHAR(255) NULL,
    cooking_time VARCHAR(255) NULL,
    image_base64 LONGTEXT NULL,
    image_mime_type VARCHAR(80) NULL,
    created_at DATETIME NULL,
    updated_at DATETIME NULL,
    INDEX idx_user_recipe_owner (user_id)
);

CREATE TABLE IF NOT EXISTS receipt_import (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    request_id VARCHAR(80) NOT NULL,
    payload_hash CHAR(64) NULL,
    saved_count INTEGER NULL,
    created_at DATETIME NULL,
    UNIQUE KEY uq_receipt_request (user_id, request_id)
);

-- Older installs may already have receipt_import without a request payload fingerprint.
ALTER TABLE receipt_import ADD COLUMN IF NOT EXISTS payload_hash CHAR(64) NULL;
ALTER TABLE user_recipe ADD COLUMN IF NOT EXISTS image_mime_type VARCHAR(80) NULL;
