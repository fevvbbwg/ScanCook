-- Apply once after shopping_list_v3.sql on an existing MariaDB database.
ALTER TABLE shopping_plan ADD COLUMN IF NOT EXISTS planned_cook_date DATE NULL;
ALTER TABLE shopping_plan ADD COLUMN IF NOT EXISTS group_id BIGINT NULL;

CREATE TABLE IF NOT EXISTS meal_plan_group (
    id BIGINT NOT NULL AUTO_INCREMENT,
    userID VARCHAR(100) NOT NULL,
    request_id VARCHAR(80) NOT NULL,
    payload_hash VARCHAR(64) NOT NULL,
    first_recipe_id BIGINT NULL,
    second_recipe_id BIGINT NULL,
    first_servings INT NULL,
    second_servings INT NULL,
    first_date DATE NULL,
    swapped BOOLEAN NULL,
    created_at DATETIME NULL,
    canceled_at DATETIME NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_meal_plan_group_request (userID, request_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
