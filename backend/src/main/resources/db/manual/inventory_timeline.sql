-- Apply once after meal_preview.sql for existing MariaDB installations.
CREATE TABLE IF NOT EXISTS inventory_movement (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    ingredient_id BIGINT NOT NULL,
    canonical_name VARCHAR(255) NOT NULL,
    unit VARCHAR(255) NOT NULL,
    delta INT NOT NULL,
    reason VARCHAR(255) NOT NULL,
    source_id BIGINT NULL,
    created_at DATETIME NULL,
    INDEX idx_inventory_movement_key (user_id, canonical_name, unit)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS receipt_import_item (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    import_id BIGINT NULL,
    ingredient_id BIGINT NULL,
    shopping_item_id BIGINT NULL,
    confirmed_name VARCHAR(255) NULL,
    input_quantity INT NULL,
    input_unit VARCHAR(255) NULL,
    content_amount INT NULL,
    content_unit VARCHAR(255) NULL,
    stored_quantity INT NULL,
    stored_unit VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- A one-time snapshot anchors rows that existed before movement logging.
INSERT INTO inventory_movement (user_id, ingredient_id, canonical_name, unit, delta, reason, created_at)
SELECT i.userID, i.id,
       CASE WHEN LOWER(REPLACE(i.name, ' ', '')) = '계란' THEN '달걀'
            ELSE LOWER(REPLACE(i.name, ' ', '')) END,
       COALESCE(i.unit, '개'), COALESCE(i.quantity, 1), 'BASELINE', NOW()
FROM ingredient i
WHERE NOT EXISTS (SELECT 1 FROM inventory_movement m WHERE m.user_id = i.userID AND m.ingredient_id = i.id);
