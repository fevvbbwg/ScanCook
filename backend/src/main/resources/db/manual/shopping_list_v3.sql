-- Apply once to existing MariaDB databases after shopping_list.sql / shopping_list_v2.sql.
-- New installations can use this after creating ingredient and shopping_list_item.
ALTER TABLE ingredient ADD COLUMN IF NOT EXISTS storage_location VARCHAR(20) NOT NULL DEFAULT 'FRIDGE';

ALTER TABLE shopping_list_item ADD COLUMN IF NOT EXISTS plan_id BIGINT NULL;
ALTER TABLE shopping_list_item ADD COLUMN IF NOT EXISTS trip_id BIGINT NULL;
ALTER TABLE shopping_list_item ADD COLUMN IF NOT EXISTS quantity_confirmed BOOLEAN NULL DEFAULT TRUE;
ALTER TABLE shopping_list_item ADD COLUMN IF NOT EXISTS storage_location VARCHAR(20) NULL DEFAULT 'FRIDGE';
ALTER TABLE shopping_list_item ADD COLUMN IF NOT EXISTS requested_name VARCHAR(80) NULL;
ALTER TABLE shopping_list_item ADD COLUMN IF NOT EXISTS completed_at DATETIME NULL;

CREATE TABLE IF NOT EXISTS shopping_trip (
    id BIGINT NOT NULL AUTO_INCREMENT,
    userID VARCHAR(100) NOT NULL,
    started_at DATETIME NULL,
    ended_at DATETIME NULL,
    PRIMARY KEY (id),
    KEY idx_shopping_trip_user (userID, ended_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS shopping_plan (
    id BIGINT NOT NULL AUTO_INCREMENT,
    userID VARCHAR(100) NOT NULL,
    request_id VARCHAR(80) NOT NULL,
    payload_hash CHAR(64) NULL,
    recipe_type VARCHAR(40) NULL,
    recipe_id BIGINT NULL,
    recipe_title VARCHAR(120) NULL,
    servings INT NULL,
    created_at DATETIME NULL,
    canceled_at DATETIME NULL,
    completed_at DATETIME NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_shopping_plan_request (userID, request_id),
    KEY idx_shopping_plan_user_active (userID, canceled_at, completed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS shopping_plan_need (
    id BIGINT NOT NULL AUTO_INCREMENT,
    userID VARCHAR(100) NOT NULL,
    plan_id BIGINT NOT NULL,
    name VARCHAR(80) NOT NULL,
    quantity INT NULL,
    unit VARCHAR(10) NULL,
    PRIMARY KEY (id),
    KEY idx_plan_need_user (userID, plan_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
