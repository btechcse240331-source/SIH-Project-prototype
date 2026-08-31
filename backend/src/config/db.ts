import mysql from 'mysql2/promise';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD === 'YOUR_MYSQL_ROOT_PASSWORD' ? '' : (process.env.DB_PASSWORD || ''),
};

let pool: mysql.Pool;

export async function initDatabase() {
  console.log('Initializing database connection...');
  
  // 1. Create connection without DB first to ensure DB exists
  const connection = await mysql.createConnection(dbConfig);
  const dbName = process.env.DB_NAME || 'mahasetu';
  await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
  await connection.end();

  // 2. Initialize Pool with the database name and multiple statements support
  pool = mysql.createPool({
    ...dbConfig,
    database: dbName,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    multipleStatements: true,
  });

  // 3. Run Migrations if necessary
  try {
    const [rows]: any = await pool.query(`
      SELECT COUNT(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = ? AND table_name = 'citizens'
    `, [dbName]);

    if (rows[0].count === 0) {
      console.log('Core tables not found. Running schema.sql migration...');
      const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');
      const schemaSql = fs.readFileSync(schemaPath, 'utf8');
      await pool.query(schemaSql);
      console.log('schema.sql executed successfully.');

      console.log('Seeding initial department records...');
      const seedPath = path.resolve(__dirname, '../../../database/seed.sql');
      const seedSql = fs.readFileSync(seedPath, 'utf8');
      await pool.query(seedSql);
      console.log('seed.sql executed successfully.');
    } else {
      console.log('Database already initialized. Checking for schema updates...');
      try {
        const [userCount]: any = await pool.query('SELECT COUNT(*) as count FROM citizens');
        if (userCount[0].count === 0) {
          console.log('Citizens table is empty. Running automatic seedDemoData...');
          await seedDemoData();
        }
      } catch (seedErr) {
        console.error('Failed to run automatic seeding check:', seedErr);
      }
    }

    // Check and apply incremental schema updates
    const [columns]: any = await pool.query(`
      SELECT COLUMN_NAME 
      FROM information_schema.COLUMNS 
      WHERE table_schema = ? AND table_name = 'citizens' AND column_name = 'password_hash'
    `, [dbName]);

    if (columns.length === 0) {
      console.log('Adding password_hash column to citizens table...');
      await pool.query('ALTER TABLE citizens ADD COLUMN password_hash VARCHAR(255) NOT NULL');
      console.log('password_hash column added successfully.');
    }

    const [incomeCol]: any = await pool.query(`
      SELECT COLUMN_NAME 
      FROM information_schema.COLUMNS 
      WHERE table_schema = ? AND table_name = 'citizens' AND column_name = 'income'
    `, [dbName]);

    if (incomeCol.length === 0) {
      console.log('Adding income column to citizens table...');
      await pool.query("ALTER TABLE citizens ADD COLUMN income VARCHAR(255) DEFAULT 'Not Specified'");
      console.log('income column added successfully.');
    }

    const [roleCol]: any = await pool.query(`
      SELECT COLUMN_NAME 
      FROM information_schema.COLUMNS 
      WHERE table_schema = ? AND table_name = 'citizens' AND column_name = 'role'
    `, [dbName]);

    if (roleCol.length === 0) {
      console.log('Adding role column to citizens table...');
      await pool.query("ALTER TABLE citizens ADD COLUMN role VARCHAR(50) DEFAULT 'citizen'");
      console.log('role column added successfully.');
    }

    const [deptIdCol]: any = await pool.query(`
      SELECT COLUMN_NAME 
      FROM information_schema.COLUMNS 
      WHERE table_schema = ? AND table_name = 'citizens' AND column_name = 'department_id'
    `, [dbName]);

    if (deptIdCol.length === 0) {
      console.log('Adding department_id column to citizens table...');
      await pool.query("ALTER TABLE citizens ADD COLUMN department_id INT NULL");
      console.log('department_id column added successfully.');
    }

    const [payloadCol]: any = await pool.query(`
      SELECT COLUMN_NAME 
      FROM information_schema.COLUMNS 
      WHERE table_schema = ? AND table_name = 'applications' AND column_name = 'payload'
    `, [dbName]);

    if (payloadCol.length === 0) {
      console.log('Adding payload column to applications table...');
      await pool.query("ALTER TABLE applications ADD COLUMN payload JSON NULL");
      console.log('payload column added successfully.');
    }

    // Ensure dept_update_requests table exists
    const [tableExists]: any = await pool.query(`
      SELECT COUNT(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = ? AND table_name = 'dept_update_requests'
    `, [dbName]);

    if (tableExists[0].count === 0) {
      console.log('Creating dept_update_requests table...');
      await pool.query(`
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
        ) ENGINE=InnoDB
      `);
      console.log('dept_update_requests table created successfully.');
    }

    // Ensure workflows table exists
    const [workflowsTableExists]: any = await pool.query(`
      SELECT COUNT(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = ? AND table_name = 'workflows'
    `, [dbName]);

    if (workflowsTableExists[0].count === 0) {
      console.log('Creating workflows table...');
      await pool.query(`
        CREATE TABLE IF NOT EXISTS workflows (
          id INT AUTO_INCREMENT PRIMARY KEY,
          citizen_id VARCHAR(100) NOT NULL,
          name VARCHAR(255) NOT NULL,
          status ENUM('pending','processing','completed','failed','rejected') DEFAULT 'pending',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          FOREIGN KEY (citizen_id) REFERENCES citizens(citizen_id) ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);
      console.log('workflows table created successfully.');
    }

    // Ensure workflow_steps table exists
    const [stepsTableExists]: any = await pool.query(`
      SELECT COUNT(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = ? AND table_name = 'workflow_steps'
    `, [dbName]);

    if (stepsTableExists[0].count === 0) {
      console.log('Creating workflow_steps table...');
      await pool.query(`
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
        ) ENGINE=InnoDB
      `);
      console.log('workflow_steps table created successfully.');
    }

    // Ensure documents table exists
    const [docsTableExists]: any = await pool.query(`
      SELECT COUNT(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = ? AND table_name = 'documents'
    `, [dbName]);

    if (docsTableExists[0].count === 0) {
      console.log('Creating documents table...');
      await pool.query(`
        CREATE TABLE IF NOT EXISTS documents (
          id INT AUTO_INCREMENT PRIMARY KEY,
          citizen_id VARCHAR(100) NOT NULL,
          doc_type VARCHAR(50) NOT NULL,
          file_url_or_blob_ref VARCHAR(255) NOT NULL,
          uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          verified BOOLEAN DEFAULT FALSE,
          FOREIGN KEY (citizen_id) REFERENCES citizens(citizen_id) ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);
      console.log('documents table created successfully.');
    }

    // Ensure consents table has document_id column
    const [consentCols]: any = await pool.query(`
      SELECT COLUMN_NAME 
      FROM information_schema.COLUMNS 
      WHERE table_schema = ? AND table_name = 'consents' AND column_name = 'document_id'
    `, [dbName]);

    if (consentCols.length === 0) {
      console.log('Adding document_id column to consents table...');
      await pool.query('ALTER TABLE consents ADD COLUMN document_id INT NULL');
      await pool.query('ALTER TABLE consents ADD CONSTRAINT fk_consent_document FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE');
      console.log('document_id column and foreign key reference added successfully to consents.');
    }

    // Ensure failed_requests table exists
    const [failedRequestsTableExists]: any = await pool.query(`
      SELECT COUNT(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = ? AND table_name = 'failed_requests'
    `, [dbName]);

    if (failedRequestsTableExists[0].count === 0) {
      console.log('Creating failed_requests table...');
      await pool.query(`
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
        ) ENGINE=InnoDB
      `);
      console.log('failed_requests table created successfully.');
    }

    // Ensure service_dependencies table exists
    const [dependenciesTableExists]: any = await pool.query(`
      SELECT COUNT(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = ? AND table_name = 'service_dependencies'
    `, [dbName]);

    if (dependenciesTableExists[0].count === 0) {
      console.log('Creating service_dependencies table...');
      await pool.query(`
        CREATE TABLE IF NOT EXISTS service_dependencies (
          id INT AUTO_INCREMENT PRIMARY KEY,
          attribute_name VARCHAR(100) NOT NULL,
          department_id INT NOT NULL,
          service_name VARCHAR(255) NOT NULL,
          is_dependent BOOLEAN DEFAULT TRUE,
          FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);
      console.log('service_dependencies table created successfully.');
      
      // Seed service_dependencies
      console.log('Seeding service dependencies...');
      const [depts]: any = await pool.query('SELECT department_id, code FROM departments');
      const getDeptId = (code: string) => {
        const found = depts.find((d: any) => d.code === code);
        return found ? found.department_id : null;
      };

      const depSeeds = [
        ['income', getDeptId('WELFARE'), 'Scholarship', true],
        ['income', getDeptId('REVENUE'), 'Subsidy', true],
        ['income', getDeptId('WELFARE'), 'PDS Category', true],
        ['income', getDeptId('TRANSPORT'), 'Driving Licence', false],
        
        ['address', getDeptId('TRANSPORT'), 'RC/DL Address', true],
        ['address', getDeptId('REVENUE'), 'Property Records', true],
        ['address', getDeptId('MUNICIPAL'), 'Ration Card', true],
        
        ['name', getDeptId('PAN'), 'PAN Verification', true],
        ['name', getDeptId('TRANSPORT'), 'DL Identity Verification', true],
        ['name', getDeptId('REVENUE'), 'Tax Filing Verification', true],
        ['name', getDeptId('MUNICIPAL'), 'Property Tax Verification', true],

        ['dob', getDeptId('IDENTITY'), 'Aadhaar Verification', true],
        ['dob', getDeptId('PAN'), 'PAN DOB check', true],
        ['dob', getDeptId('TRANSPORT'), 'DL Age check', true],

        ['mobile', getDeptId('IDENTITY'), 'Aadhaar Mobile Link', true],
        ['mobile', getDeptId('TRANSPORT'), 'DL Contact Update', true],
        ['mobile', getDeptId('WELFARE'), 'Scholarship Contact Link', true],
      ].filter(row => row[1] !== null);

      if (depSeeds.length > 0) {
        await pool.query(
          'INSERT INTO service_dependencies (attribute_name, department_id, service_name, is_dependent) VALUES ?',
          [depSeeds]
        );
        console.log('service_dependencies seeded successfully.');
      }
    }

    // Ensure consents table has revoked and revoked_at columns
    const [revokedCols]: any = await pool.query(`
      SELECT COLUMN_NAME 
      FROM information_schema.COLUMNS 
      WHERE table_schema = ? AND table_name = 'consents' AND column_name = 'revoked'
    `, [dbName]);

    if (revokedCols.length === 0) {
      console.log('Adding revoked and revoked_at columns to consents table...');
      await pool.query('ALTER TABLE consents ADD COLUMN revoked BOOLEAN DEFAULT FALSE, ADD COLUMN revoked_at TIMESTAMP NULL');
      console.log('revoked and revoked_at columns added successfully to consents.');
    }

    // Ensure consent_ledger table exists
    const [ledgerTableExists]: any = await pool.query(`
      SELECT COUNT(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = ? AND table_name = 'consent_ledger'
    `, [dbName]);

    if (ledgerTableExists[0].count === 0) {
      console.log('Creating consent_ledger table...');
      await pool.query(`
        CREATE TABLE IF NOT EXISTS consent_ledger (
          id INT AUTO_INCREMENT PRIMARY KEY,
          consent_id INT NOT NULL,
          accessed_by VARCHAR(100) NOT NULL,
          fields_accessed VARCHAR(255) NOT NULL,
          purpose VARCHAR(255) NOT NULL,
          expires_at TIMESTAMP NULL,
          accessed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (consent_id) REFERENCES consents(id) ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);
      console.log('consent_ledger table created successfully.');
    }

    // Ensure onboarding_requests table exists
    const [onboardingTableExists]: any = await pool.query(`
      SELECT COUNT(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = ? AND table_name = 'onboarding_requests'
    `, [dbName]);

    if (onboardingTableExists[0].count === 0) {
      console.log('Creating onboarding_requests table...');
      await pool.query(`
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
        ) ENGINE=InnoDB
      `);
      console.log('onboarding_requests table created successfully.');
    }

    // Ensure life_events table exists
    const [lifeEventsTableExists]: any = await pool.query(`
      SELECT COUNT(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = ? AND table_name = 'life_events'
    `, [dbName]);

    if (lifeEventsTableExists[0].count === 0) {
      console.log('Creating and seeding life_events...');
      await pool.query(`
        CREATE TABLE IF NOT EXISTS life_events (
          id INT AUTO_INCREMENT PRIMARY KEY,
          event_name VARCHAR(100) NOT NULL UNIQUE
        ) ENGINE=InnoDB
      `);

      await pool.query(`
        INSERT INTO life_events (event_name) VALUES
        ('Marriage'),
        ('Birth of Child'),
        ('Change of Address'),
        ('Retirement'),
        ('Change of Employment')
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS life_event_services (
          id INT AUTO_INCREMENT PRIMARY KEY,
          life_event_id INT NOT NULL,
          department_id INT NOT NULL,
          service_name VARCHAR(255) NOT NULL,
          FOREIGN KEY (life_event_id) REFERENCES life_events(id) ON DELETE CASCADE,
          FOREIGN KEY (department_id) REFERENCES departments(department_id) ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);

      // Seed mapping
      const [events]: any = await pool.query('SELECT id, event_name FROM life_events');
      const getEventId = (name: string) => events.find((e: any) => e.event_name === name)?.id;

      const [depts]: any = await pool.query('SELECT department_id, code FROM departments');
      const getDeptId = (code: string) => depts.find((d: any) => d.code === code)?.department_id;

      const serviceSeeds = [
        [getEventId('Change of Address'), getDeptId('TRANSPORT'), 'RC/DL Address Update'],
        [getEventId('Change of Address'), getDeptId('REVENUE'), 'Property Tax Address Sync'],
        [getEventId('Change of Address'), getDeptId('MUNICIPAL'), 'Ration Card Address Sync'],
        
        [getEventId('Marriage'), getDeptId('IDENTITY'), 'Official Name Update'],
        [getEventId('Marriage'), getDeptId('WELFARE'), 'Household Income Check'],

        [getEventId('Birth of Child'), getDeptId('MUNICIPAL'), 'Birth Certificate Generation'],
        [getEventId('Birth of Child'), getDeptId('WELFARE'), 'PDS Category Upgradation'],

        [getEventId('Retirement'), getDeptId('REVENUE'), 'Pension Account Registration'],
        [getEventId('Retirement'), getDeptId('WELFARE'), 'Senior Citizen Subsidy Check']
      ].filter(row => row[0] !== undefined && row[1] !== undefined);

      if (serviceSeeds.length > 0) {
        await pool.query(
          'INSERT INTO life_event_services (life_event_id, department_id, service_name) VALUES ?',
          [serviceSeeds]
        );
      }
      console.log('life_events and life_event_services seeded successfully.');
    }
  } catch (error) {
    console.error('Error running migrations:', error);
    throw error;
  }
}

export async function seedDemoData() {
  const pool = getPool();
  console.log('--- RESETTING & SEEDING DEMO DATA ---');

  // 1. Clean up operational data
  await pool.query('DELETE FROM failed_requests');
  await pool.query('DELETE FROM consent_ledger');
  await pool.query('DELETE FROM consents');
  await pool.query('DELETE FROM dept_update_requests');
  await pool.query('DELETE FROM workflow_steps');
  await pool.query('DELETE FROM workflows');
  await pool.query('DELETE FROM documents');
  await pool.query('DELETE FROM notifications');
  await pool.query('DELETE FROM department_records');
  await pool.query('DELETE FROM applications');
  await pool.query('DELETE FROM citizens');

  // Hashed password for 'password123'
  const passHash = '$2a$10$9GvFfI/r3c5yJbXQx9155O935nS7uS8.C26b5V8p3Q82kOq.XmI3O';

  // Fetch departments map
  const [depts]: any = await pool.query('SELECT department_id, code FROM departments');
  const deptMap: Record<string, number> = {};
  depts.forEach((d: any) => { deptMap[d.code] = d.department_id; });

  const municipalId = deptMap['MUNICIPAL'];
  const transportId = deptMap['TRANSPORT'];
  const revenueId = deptMap['REVENUE'];

  // 2. Insert fresh citizens/users with roles and department IDs
  await pool.query(`
    INSERT INTO citizens (citizen_id, name, dob, mobile, email, password_hash, address, role, department_id) VALUES
    ('MH-DEMO-10001', 'Demo Citizen', '1995-05-10', '+919000000001', 'citizen@mahasetu.gov.in', ?, '102, Shanti Nagar, Mumbai', 'citizen', NULL),
    ('MUNICIPAL-OFFICER-01', 'Municipal Officer', '1985-08-15', '+919000000002', 'municipal.officer@mahasetu.gov.in', ?, 'Municipal Office, Mumbai', 'dept_officer', ?),
    ('MUNICIPAL-ADMIN-01', 'Municipal Admin', '1980-04-12', '+919000000003', 'municipal.admin@mahasetu.gov.in', ?, 'Municipal Office, Mumbai', 'dept_admin', ?),
    ('TRANSPORT-OFFICER-01', 'Transport Officer', '1987-11-20', '+919000000004', 'transport.officer@mahasetu.gov.in', ?, 'Transport Office, Pune', 'dept_officer', ?),
    ('REVENUE-OFFICER-01', 'Revenue Officer', '1989-02-28', '+919000000005', 'revenue.officer@mahasetu.gov.in', ?, 'Revenue Office, Nagpur', 'dept_officer', ?),
    ('MAHASETU-ADMIN-01', 'MahaSetu Admin', '1975-09-05', '+919000000006', 'admin@mahasetu.gov.in', ?, 'Operations Center, Mumbai', 'admin', NULL),
    
    ('MH-9187-1997', 'Sarvesh Patil', '1997-08-20', '+919876543000', 'sarvesh@patil.com', ?, 'Flat 402, Shivajinagar, Pune', 'citizen', NULL),
    ('MH-5521-1994', 'Vishnu Kumar', '1994-04-12', '+919988776655', 'vishnu@kumar.com', ?, 'Sector 15, Vashi, Navi Mumbai', 'citizen', NULL),
    ('MH-4432-1998', 'Priya Patil', '1998-11-23', '+918877665544', 'priya@patil.com', ?, 'Bunglow 45, Kothrud, Pune', 'citizen', NULL),
    ('MH-1122-1990', 'Rajesh Sharma', '1990-12-05', '+917766554433', 'rajesh@sharma.com', ?, 'Gokhale Road, Thane', 'citizen', NULL)
  `, [
    passHash, 
    passHash, municipalId, 
    passHash, municipalId, 
    passHash, transportId, 
    passHash, revenueId, 
    passHash, 
    passHash, 
    passHash, 
    passHash, 
    passHash
  ]);

  // 3. Seed department records
  const records = [
    // Sarvesh Patil (Perfectly consistent data)
    ['MH-9187-1997', deptMap['IDENTITY'], 'citizenName', 'Sarvesh Patil', true],
    ['MH-9187-1997', deptMap['IDENTITY'], 'birthDate', '1997-08-20', true],
    ['MH-9187-1997', deptMap['IDENTITY'], 'cellNumber', '+919876543000', true],
    ['MH-9187-1997', deptMap['IDENTITY'], 'residenceAddress', 'Flat 402, Shivajinagar, Pune', true],
    ['MH-9187-1997', deptMap['IDENTITY'], 'declaredIncome', '750000', true],
    ['MH-9187-1997', deptMap['PAN'], 'holderName', 'Sarvesh Patil', true],
    ['MH-9187-1997', deptMap['PAN'], 'birthDay', '1997-08-20', true],
    ['MH-9187-1997', deptMap['PAN'], 'phoneNum', '+919876543000', true],
    ['MH-9187-1997', deptMap['PAN'], 'billingAddress', 'Flat 402, Shivajinagar, Pune', true],
    ['MH-9187-1997', deptMap['PAN'], 'yearlyIncome', '750000', true],
    ['MH-9187-1997', deptMap['TRANSPORT'], 'driverName', 'Sarvesh Patil', true],
    ['MH-9187-1997', deptMap['TRANSPORT'], 'licenceDob', '1997-08-20', true],
    ['MH-9187-1997', deptMap['TRANSPORT'], 'contactMobile', '+919876543000', true],
    ['MH-9187-1997', deptMap['TRANSPORT'], 'primaryAddress', 'Flat 402, Shivajinagar, Pune', true],
    ['MH-9187-1997', deptMap['TRANSPORT'], 'incomeLimit', '750000', true],

    // Vishnu Kumar (Name conflict: VISHNU KUMAR vs VISHNU KUMER)
    ['MH-5521-1994', deptMap['IDENTITY'], 'citizenName', 'VISHNU KUMAR', true],
    ['MH-5521-1994', deptMap['PAN'], 'holderName', 'VISHNU KUMAR', true],
    ['MH-5521-1994', deptMap['TRANSPORT'], 'driverName', 'VISHNU KUMER', true], // Conflict typo

    // Priya Patil (Address conflict)
    ['MH-4432-1998', deptMap['IDENTITY'], 'residenceAddress', 'Bunglow 45, Kothrud, Pune', true],
    ['MH-4432-1998', deptMap['REVENUE'], 'taxAddress', 'Bunglow 45, Kothrud, Pune', true],
    ['MH-4432-1998', deptMap['MUNICIPAL'], 'propertyAddress', 'Bunglow 48, Kothrud, Pune', true] // Mismatch Address
  ].filter(r => r[1] !== undefined);

  if (records.length > 0) {
    await pool.query(
      'INSERT INTO department_records (citizen_id, department_id, field_name, field_value, verified) VALUES ?',
      [records]
    );
  }

  // 4. Seed Consents
  await pool.query(`
    INSERT INTO consents (citizen_id, department_id, field_name, granted, purpose, expires_at) VALUES
    ('MH-9187-1997', ?, 'name', true, 'Identity verification for official sync requests', NOW() + INTERVAL 30 DAY),
    ('MH-9187-1997', ?, 'income', false, 'Annual income verification for scholarship scheme benefits', NOW() + INTERVAL 30 DAY),
    ('MH-1122-1990', ?, 'name', false, 'Identity validation for PAN card linkage', NOW() + INTERVAL 30 DAY)
  `, [deptMap['TRANSPORT'], deptMap['WELFARE'], deptMap['PAN']]);

  // 5. Seed Applications & Workflows
  // Insert an SLA breached application for Priya Patil (TRANSPORT, created 120s ago)
  await pool.query(`
    INSERT INTO applications (citizen_id, department_id, service_name, status, created_at) VALUES
    ('MH-4432-1998', ?, 'New Driving Licence', 'processing', NOW() - INTERVAL 120 SECOND),
    ('MH-9187-1997', ?, 'Minority Scholarship', 'submitted', NOW())
  `, [deptMap['TRANSPORT'], deptMap['WELFARE']]);

  // Seed an in-progress workflow for Sarvesh Patil
  const [wfResult]: any = await pool.query(
    'INSERT INTO workflows (citizen_id, name, status) VALUES ("MH-9187-1997", "Welfare Onboarding", "processing")'
  );
  const wfId = wfResult.insertId;

  await pool.query(`
    INSERT INTO workflow_steps (workflow_id, department_id, status) VALUES
    (?, ?, 'approved'),
    (?, ?, 'pending'),
    (?, ?, 'pending')
  `, [wfId, deptMap['IDENTITY'], wfId, deptMap['WELFARE'], wfId, deptMap['REVENUE']]);

  // 6. Seed Failed Requests (for retry queue demonstration)
  await pool.query(`
    INSERT INTO failed_requests (citizen_id, department_id, payload, retry_count, status) VALUES
    ('MH-1122-1990', ?, '{"action":"SYNC", "field":"name", "value":"Rajesh Sharma"}', 2, 'queued')
  `, [deptMap['PAN']]);

  // 7. Seed Initial audit logs
  await pool.query(`
    INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES
    ('SYSTEM', 'PLATFORM_BOOTSTRAP', 'system', '1', '{"version":"1.0", "status":"ready"}'),
    ('MH-9187-1997', 'USER_LOGIN', 'citizen', 'MH-9187-1997', '{"ip":"127.0.0.1"}')
  `);

  console.log('Seeded demo dataset successfully.');
}

export function getPool(): mysql.Pool {
  if (!pool) {
    throw new Error('Database pool not initialized. Call initDatabase() first.');
  }
  return pool;
}

