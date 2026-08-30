-- SIH Interoperability Prototype (MahaSetu) Database Schema
-- Version 1.0 - Scaffolding

CREATE TABLE IF NOT EXISTS citizens (
  citizen_id VARCHAR(100) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  dob DATE NOT NULL,
  mobile VARCHAR(15) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  address TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS departments (
  department_id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  code VARCHAR(50) UNIQUE NOT NULL,
  api_endpoint_mock VARCHAR(255) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS department_records (
  id INT AUTO_INCREMENT PRIMARY KEY,
  citizen_id VARCHAR(100) NOT NULL,
  department_id INT NOT NULL,
  field_name VARCHAR(100) NOT NULL,
  field_value TEXT NOT NULL,
  verified BOOLEAN DEFAULT FALSE,
  last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (citizen_id) REFERENCES citizens(citizen_id) ON DELETE CASCADE,
  FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS applications (
  application_id INT AUTO_INCREMENT PRIMARY KEY,
  citizen_id VARCHAR(100) NOT NULL,
  department_id INT NOT NULL,
  service_name VARCHAR(100) NOT NULL,
  status ENUM('submitted','processing','verification','approved','completed','rejected') DEFAULT 'submitted',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (citizen_id) REFERENCES citizens(citizen_id) ON DELETE CASCADE,
  FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS consents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  citizen_id VARCHAR(100) NOT NULL,
  department_id INT NOT NULL,
  field_name VARCHAR(100) NOT NULL,
  granted BOOLEAN DEFAULT FALSE,
  purpose VARCHAR(255) NOT NULL,
  granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP NULL,
  FOREIGN KEY (citizen_id) REFERENCES citizens(citizen_id) ON DELETE CASCADE,
  FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  actor VARCHAR(100) NOT NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(100) NOT NULL,
  entity_id VARCHAR(100) NOT NULL,
  details JSON NULL,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  citizen_id VARCHAR(100) NOT NULL,
  message TEXT NOT NULL,
  channel ENUM('email','sms','inapp') NOT NULL,
  read_status BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (citizen_id) REFERENCES citizens(citizen_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS dept_update_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  citizen_id VARCHAR(100) NOT NULL,
  department_id INT NOT NULL,
  field_name VARCHAR(100) NOT NULL,
  new_value TEXT NOT NULL,
  status ENUM('pending','update_requested','verification','updated','failed') DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (citizen_id) REFERENCES citizens(citizen_id) ON DELETE CASCADE,
  FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS workflows (
  id INT AUTO_INCREMENT PRIMARY KEY,
  citizen_id VARCHAR(100) NOT NULL,
  name VARCHAR(255) NOT NULL,
  status ENUM('pending','processing','completed','failed','rejected') DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (citizen_id) REFERENCES citizens(citizen_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS workflow_steps (
  id INT AUTO_INCREMENT PRIMARY KEY,
  workflow_id INT NOT NULL,
  department_id INT NOT NULL,
  status ENUM('pending','processing','approved','rejected','failed') DEFAULT 'pending',
  response JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (workflow_id) REFERENCES workflows(id) ON DELETE CASCADE,
  FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS documents (
    id INT AUTO_INCREMENT PRIMARY KEY,
    citizen_id VARCHAR(100) NOT NULL,
    doc_type VARCHAR(50) NOT NULL,
    file_url_or_blob_ref VARCHAR(255) NOT NULL,
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    verified BOOLEAN DEFAULT FALSE,
    FOREIGN KEY (citizen_id) REFERENCES citizens(citizen_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS failed_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  citizen_id VARCHAR(100) NOT NULL,
  department_id INT NULL,
  payload JSON NOT NULL,
  retry_count INT DEFAULT 0,
  status ENUM('queued','retrying','resolved','dead') DEFAULT 'queued',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (citizen_id) REFERENCES citizens(citizen_id) ON DELETE CASCADE,
  FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS service_dependencies (
  id INT AUTO_INCREMENT PRIMARY KEY,
  attribute_name VARCHAR(100) NOT NULL,
  department_id INT NOT NULL,
  service_name VARCHAR(255) NOT NULL,
  is_dependent BOOLEAN DEFAULT TRUE,
  FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS consent_ledger (
  id INT AUTO_INCREMENT PRIMARY KEY,
  consent_id INT NOT NULL,
  accessed_by VARCHAR(100) NOT NULL,
  fields_accessed VARCHAR(255) NOT NULL,
  purpose VARCHAR(255) NOT NULL,
  expires_at TIMESTAMP NULL,
  accessed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (consent_id) REFERENCES consents(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS onboarding_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  code VARCHAR(50) NOT NULL UNIQUE,
  description TEXT NULL,
  contact_email VARCHAR(255) NOT NULL,
  stage ENUM('registered', 'api_added', 'fields_mapped', 'sandbox_tested', 'security_checked', 'connected') DEFAULT 'registered',
  api_endpoint VARCHAR(255) NULL,
  schema_request TEXT NULL,
  schema_response TEXT NULL,
  field_mappings JSON NULL,
  sandbox_passed BOOLEAN DEFAULT FALSE,
  security_checked BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS life_events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  event_name VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS life_event_services (
  id INT AUTO_INCREMENT PRIMARY KEY,
  life_event_id INT NOT NULL,
  department_id INT NOT NULL,
  service_name VARCHAR(255) NOT NULL,
  FOREIGN KEY (life_event_id) REFERENCES life_events(id) ON DELETE CASCADE,
  FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE CASCADE
) ENGINE=InnoDB;
