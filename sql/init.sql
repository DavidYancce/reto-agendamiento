CREATE TABLE IF NOT EXISTS appointments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  request_id VARCHAR(36) NOT NULL UNIQUE,
  insured_id CHAR(5) NOT NULL,
  schedule_id INT NOT NULL,
  country_iso ENUM('PE','CL') NOT NULL,
  date DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_insured_id (insured_id)
);



