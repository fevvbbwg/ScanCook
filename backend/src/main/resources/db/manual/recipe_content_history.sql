-- Run once on an existing MariaDB database after confirming the columns are absent.
ALTER TABLE recipe ADD COLUMN COOKING_STEPS TEXT NULL;
ALTER TABLE recipe_history ADD COLUMN created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE recipe_history SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL;
