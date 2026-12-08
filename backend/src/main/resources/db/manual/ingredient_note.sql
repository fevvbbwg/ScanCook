-- Run once on MariaDB installations that already have the ingredient table.
ALTER TABLE ingredient ADD COLUMN note VARCHAR(500) NULL;
