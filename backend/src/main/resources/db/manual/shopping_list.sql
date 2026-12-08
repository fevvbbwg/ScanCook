-- MariaDB production schema for the ScanCook shopping list feature.
CREATE TABLE IF NOT EXISTS shopping_list_item (
    id BIGINT NOT NULL AUTO_INCREMENT,
    name VARCHAR(80) NOT NULL,
    normalized_name VARCHAR(80) NOT NULL,
    category VARCHAR(40) NOT NULL DEFAULT '기타',
    quantity INT NOT NULL DEFAULT 1,
    unit VARCHAR(10) NOT NULL DEFAULT '개',
    note VARCHAR(300) NULL,
    purchased BOOLEAN NOT NULL DEFAULT FALSE,
    source_recipe_titles VARCHAR(1000) NULL,
    fridge_ingredient_id BIGINT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    purchased_at DATETIME NULL,
    transferred_at DATETIME NULL,
    userID VARCHAR(100) NOT NULL,
    PRIMARY KEY (id),
    KEY idx_shopping_item_user (userID, purchased, id),
    KEY idx_shopping_item_active_name (userID, normalized_name, fridge_ingredient_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
