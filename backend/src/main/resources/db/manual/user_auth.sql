-- Apply once to an existing MariaDB user table before starting the updated server.
ALTER TABLE user ADD COLUMN auth_version INTEGER NULL DEFAULT 0;
ALTER TABLE user ADD COLUMN recovery_code_hash VARCHAR(255) NULL;
