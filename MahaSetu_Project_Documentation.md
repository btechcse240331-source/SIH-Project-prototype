# MahaSetu: Smart Government Interoperability & Service Orchestration Platform

### SIH Problem Statement ID: SIH26129
> **Problem Description:** *System integration and interoperability among government digital platforms, resulting in fragmented service delivery.*

---

## 1. Executive Summary & Vision
MahaSetu is an enterprise-grade integration framework designed to streamline and orchestrate cross-registry service delivery in regional government environments. Instead of consolidating all public data into a single, insecure database or requiring manual re-applications from citizens, MahaSetu introduces a secure **federated hub-and-spoke interoperability layer**. 

Autonomous departmental registries (Identity, Tax, Transport, Municipal, Land, and Welfare) communicate using secure adapters. When a verified correction is approved in one registry, the platform automatically maps downstream dependencies, secures granular citizen consent, translates data formats, and synchronizes updates across all connected databases.

```
+--------------------------------------------------------------+
|                        CITIZEN PORTAL                        |
|   (OTP Auth, Profile Matrix, Micro-Portals, Live Tracker)    |
+------------------------------+-------------------------------+
                               |
                               v (REST APIs & Consent Policies)
+------------------------------+-------------------------------+
|                       MAHASETU ORCHESTRATOR                  |
|    (Consent Engines, Schema Translators, Sync Engine, Audit) |
+------------------------------+-------------------------------+
                               |
      +------------------------+------------------------+
      |                        |                        |
      v                        v                        v
+-----+------+           +-----+------+           +-----+------+
|   Aadhaar  |           |  PAN Card  |           | Transport  |
|  Identity  |           |  Tax Node  |           |  RTO Node  |
+------------+           +------------+           +------------+
```

---

## 2. Key Technology Engines & Core Features

### 🔄 The SetuSync Interoperability Engine
The synchronization engine tracks dependencies between attributes. When a change is approved at a source node, SetuSync resolves the mapping table, identifies dependent registries, and initiates API queries to propagate the update to target databases.

### 🛡️ Granular Consent Policy Manager
Ensures complete privacy compliance. No citizen data is shared or synchronized without explicit consent. During update workflows, citizens configure granular consent checklists, indicating exactly which downstream databases are permitted to receive updates.

### 📝 Canonical Schema Translator
Maps generic canonical attributes to department-specific columns on the fly using built-in adapter classes.
* *Canonical Name* `name` translations:
  * Identity Registry -> `citizenName`
  * Tax Registry (PAN) -> `holderName`
  * Transport Registry (RTO) -> `driverName`

### 🔍 Fuzzy Levenshtein Conflict Scanner
Performs real-time scans across regional databases to detect typos and discrepancies (e.g. `VISHNU KUMAR` in Aadhaar vs `VISHNU KUMER` in RTO). It calculates the Levenshtein distance and flags mismatched records for administrative action.

### ⏳ Failed Transaction Retry Queue
Manages network delivery failures. If a downstream department database is offline during an update, the request is placed in a retry queue. The admin can trigger manual or automatic retries once the node is back online.

---

## 3. Departmental Registries (Independent Nodes)
The platform simulates six independent systems with custom database records:
1. **Identity Registry (Aadhaar)**: Auth core, biometrics verification, and SSO.
2. **PAN/Tax Registry (Income Tax)**: Holds PAN cards, holder names, and tax details.
3. **Transport Registry (RTO)**: Holds driving license addresses and contact details.
4. **Municipal Department**: Holds birth records, parent names, and municipal indexes.
5. **Revenue & Land Records**: Holds authoritative annual income bounds.
6. **Social Welfare Department**: Evaluates eligibility parameters for scholarship schemes.

---

## 4. End-to-End System Workflows

### Workflow A: Secure Citizen OTP Sign-In
1. The citizen enters their Aadhaar/Unique ID (`MH-DEMO-10001`) on the login screen.
2. The backend retrieves the registered mobile number, formats a masked display version (e.g., `+91 ****** 3310`), generates a secure 6-digit OTP, and caches it.
3. The developer bypass console displays the active code. The citizen enters the code to log in, signing a secure JWT session token.

### Workflow B: Unified Services Portal Update
1. The citizen opens the **Discover Services** directory and clicks **Enter Portal** on any service card.
2. They select the type of service (e.g., *Birth Certificate Name Correction*) and fill in the input fields.
3. They configure sync permissions using checklist toggles (e.g., *"Update PAN Card Registry"* and *"Update Driving Licence Registry"*).
4. Submitting triggers a popup modal displaying a success confirmation and a tracking ID (`Ref ID: MS-2026-00xxx`).
5. Clicking **Track Application** routes the citizen to the homepage, which focuses the **Live Application Interop Tracker** on this request.

### Workflow C: Officer Review & Downstream Sync
1. The department officer logs in and accesses their pending queue.
2. They review the citizen's correction request and click **Approve**.
3. The backend updates the source registry, logs an audit trail entry, and sends the citizen a notification.
4. The **SetuSync Engine** runs in the background. It reads the citizen's consent parameters and sends sync calls to downstream target databases (e.g., RTO, PAN).
5. The citizen's live tracking flowchart on the homepage updates in real-time.

### Workflow D: Fuzzy Conflict Resolution
1. The administrator opens the **Conflicts Center** and inputs a citizen's ID.
2. The scanner compares records across databases and flags typos (e.g. `VISHNU KUMER` vs `VISHNU KUMAR`).
3. The administrator clicks **Resolve Mismatch**.
4. The system updates all databases with the correct value and logs the resolution in the audit ledger.

---

## 5. Database Schema Specifications
MahaSetu uses a relational MySQL database to manage data consistency:

```sql
-- Core Citizens Registry
CREATE TABLE citizens (
  citizen_id VARCHAR(100) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  dob DATE NOT NULL,
  mobile VARCHAR(20) NOT NULL,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  address TEXT NOT NULL,
  income VARCHAR(255) DEFAULT 'Not Specified',
  role VARCHAR(50) DEFAULT 'citizen',
  department_id INT NULL
);

-- Vaulted Documents
CREATE TABLE documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  citizen_id VARCHAR(100) NOT NULL,
  doc_type VARCHAR(50) NOT NULL,
  file_url_or_blob_ref VARCHAR(255) NOT NULL,
  uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  verified BOOLEAN DEFAULT FALSE,
  FOREIGN KEY (citizen_id) REFERENCES citizens(citizen_id) ON DELETE CASCADE
);

-- Granular Consent Entries
CREATE TABLE consents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  citizen_id VARCHAR(100) NOT NULL,
  department_id INT NOT NULL,
  field_name VARCHAR(100) NOT NULL,
  document_id INT NULL,
  granted BOOLEAN DEFAULT TRUE,
  purpose VARCHAR(255) NOT NULL,
  revoked BOOLEAN DEFAULT FALSE,
  revoked_at TIMESTAMP NULL,
  expires_at TIMESTAMP NULL,
  granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Department Mapped Records
CREATE TABLE department_records (
  id INT AUTO_INCREMENT PRIMARY KEY,
  citizen_id VARCHAR(100) NOT NULL,
  department_id INT NOT NULL,
  field_name VARCHAR(100) NOT NULL,
  field_value TEXT NOT NULL,
  verified BOOLEAN DEFAULT FALSE,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Platform Failed Queue
CREATE TABLE failed_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  citizen_id VARCHAR(100) NOT NULL,
  department_id INT NULL,
  payload JSON NOT NULL,
  retry_count INT DEFAULT 0,
  status ENUM('queued','retrying','resolved','dead') DEFAULT 'queued',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

---

## 6. How to Run the Project

### Prerequisites
* Node.js (v18+)
* MySQL Server (v8.0+)

### Database Setup
1. Configure database environment variables in `backend/.env`:
   ```ini
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=YourDatabasePassword
   DB_NAME=mahasetu
   JWT_SECRET=mahasetu_jwt_sih_token_secret_key
   PORT=3001
   ```
2. Start the backend. On startup, the system automatically checks for the database, runs migrations (`database/schema.sql` and `database/seed.sql`), and seeds default demo accounts if the citizens table is empty.

### Running Backend Server
```bash
cd backend
npm install
npm run dev
```

### Running Frontend React client
```bash
cd frontend
npm install
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) in your browser. Use the sandbox switcher at the top of the screen to quickly test and evaluate different system roles.
