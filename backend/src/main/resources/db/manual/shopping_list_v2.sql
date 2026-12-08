-- Run once only when upgrading an existing shopping_list_item table from v1.
ALTER TABLE shopping_list_item ADD COLUMN normalized_name VARCHAR(80) NULL AFTER name;
ALTER TABLE shopping_list_item ADD COLUMN category VARCHAR(40) NOT NULL DEFAULT '기타' AFTER normalized_name;
ALTER TABLE shopping_list_item ADD COLUMN quantity INT NOT NULL DEFAULT 1 AFTER category;
ALTER TABLE shopping_list_item ADD COLUMN unit VARCHAR(10) NOT NULL DEFAULT '개' AFTER quantity;
ALTER TABLE shopping_list_item ADD COLUMN note VARCHAR(300) NULL AFTER unit;
ALTER TABLE shopping_list_item ADD COLUMN created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE shopping_list_item ADD COLUMN purchased_at DATETIME NULL;
ALTER TABLE shopping_list_item ADD COLUMN transferred_at DATETIME NULL;

UPDATE shopping_list_item SET normalized_name = LOWER(REPLACE(TRIM(name), ' ', '')) WHERE normalized_name IS NULL;
ALTER TABLE shopping_list_item MODIFY normalized_name VARCHAR(80) NOT NULL;
CREATE INDEX idx_shopping_item_active_name ON shopping_list_item (userID, normalized_name, fridge_ingredient_id);
