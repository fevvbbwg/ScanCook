-- Apply to MariaDB before deploying clients that send Idempotency-Key.
CREATE TABLE IF NOT EXISTS ingredient_mutation (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(100) NOT NULL,
    kind VARCHAR(20) NOT NULL,
    request_id VARCHAR(80) NOT NULL,
    payload_hash CHAR(64) NOT NULL,
    result_value INT NOT NULL,
    UNIQUE KEY uq_ingredient_mutation_request (user_id, kind, request_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
