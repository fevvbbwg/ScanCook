-- MariaDB: apply once before enabling recipe adaptation endpoints.
CREATE TABLE IF NOT EXISTS recipe_adaptation_draft (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  userID VARCHAR(100) NOT NULL,
  request_id VARCHAR(80) NOT NULL,
  payload_hash VARCHAR(64) NOT NULL,
  recipe_id BIGINT NOT NULL,
  source_hash VARCHAR(64) NOT NULL,
  inventory_hash VARCHAR(64) NOT NULL,
  status VARCHAR(30) NOT NULL,
  result_json LONGTEXT NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL,
  confirmed_variant_id BIGINT NULL,
  confirm_request_id VARCHAR(80) NULL,
  confirm_action VARCHAR(30) NULL,
  UNIQUE KEY uq_adaptation_request (userID, request_id),
  KEY idx_adaptation_owner (userID, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS recipe_variant (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  userID VARCHAR(100) NOT NULL,
  source_recipe_id BIGINT NOT NULL,
  title VARCHAR(120) NOT NULL,
  result_json LONGTEXT NOT NULL,
  created_at DATETIME NOT NULL,
  KEY idx_variant_owner (userID, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE shopping_plan ADD COLUMN IF NOT EXISTS variant_id BIGINT NULL;
