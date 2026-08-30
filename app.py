import os
import sqlite3
import json
import time
import threading
from datetime import datetime
from flask import Flask, render_template, jsonify, request

app = Flask(__name__)
DB_PATH = 'mahasetu.db'

# Ensure database directory exists
def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

# Helper to log audit events
def add_audit_log(component, action, details):
    conn = get_db_connection()
    cursor = conn.cursor()
    timestamp = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    cursor.execute(
        "INSERT INTO audit_logs (timestamp, component, action, details) VALUES (?, ?, ?, ?)",
        (timestamp, component, action, details)
    )
    conn.commit()
    conn.close()

# Database Setup
def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # 1. Citizen Profile (MahaSetu Registry)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS citizen_profile (
            citizen_id TEXT PRIMARY KEY,
            name TEXT,
            address TEXT,
            phone TEXT,
            email TEXT,
            dob TEXT
        )
    ''')

    # 2. Departments Configuration
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS departments (
            id TEXT PRIMARY KEY,
            name TEXT,
            status TEXT, -- ONLINE, OFFLINE
            field_mappings TEXT -- JSON Mapping of MahaSetu attributes to Dept attributes
        )
    ''')

    # 3. Department Isolated Records (Simulated Department Databases)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS department_records (
            dept_id TEXT,
            citizen_id TEXT,
            record_data TEXT, -- JSON structure of their unique database schema
            PRIMARY KEY (dept_id, citizen_id)
        )
    ''')

    # 4. Sync Transactions
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS sync_transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            citizen_id TEXT,
            attribute TEXT,
            old_value TEXT,
            new_value TEXT,
            timestamp TEXT,
            status TEXT -- SUCCESS, PARTIAL, FAILED
        )
    ''')

    # 5. Sync Requests (Individual department updates under a transaction)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS sync_requests (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            transaction_id INTEGER,
            dept_id TEXT,
            field TEXT,
            value TEXT,
            status TEXT, -- SUCCESS, RETRYING, FAILED
            error_message TEXT,
            attempts INTEGER,
            last_attempt TEXT
        )
    ''')

    # 6. Conflicts Table
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS conflicts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            citizen_id TEXT,
            dept_id TEXT,
            field TEXT,
            mahasetu_value TEXT,
            dept_value TEXT,
            status TEXT -- PENDING, RESOLVED
        )
    ''')

    # 7. Verification Tasks (Admin queue for conflict resolution)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS verification_tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            conflict_id INTEGER,
            timestamp TEXT,
            status TEXT, -- OPEN, RESOLVED
            resolution_choice TEXT
        )
    ''')

    # 8. Audit Logs
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TEXT,
            component TEXT,
            action TEXT,
            details TEXT
        )
    ''')

    conn.commit()
    conn.close()

# Initial Data Reset Helper
def seed_data(scenario_id=1):
    conn = get_db_connection()
    cursor = conn.cursor()

    # Clear existing records
    cursor.execute("DELETE FROM citizen_profile")
    cursor.execute("DELETE FROM departments")
    cursor.execute("DELETE FROM department_records")
    cursor.execute("DELETE FROM sync_transactions")
    cursor.execute("DELETE FROM sync_requests")
    cursor.execute("DELETE FROM conflicts")
    cursor.execute("DELETE FROM verification_tasks")
    cursor.execute("DELETE FROM audit_logs")

    # Insert default citizen
    cursor.execute('''
        INSERT INTO citizen_profile (citizen_id, name, address, phone, email, dob)
        VALUES (?, ?, ?, ?, ?, ?)
    ''', ("MH-9827-2026", "Vishnu Kumar", "102, Shanti Nagar, Mumbai 400001", "9876543210", "vishnu.kumar@mahamail.in", "1985-05-15"))

    # Six core departments & their schemas
    depts = [
        ("identity", "Identity (CIDR/Aadhaar)", "ONLINE", {
            "name": "fullname",
            "address": "current_address",
            "phone": "mobile_no"
        }),
        ("pan", "PAN/Tax Department", "ONLINE", {
            "name": "taxpayer_name",
            "address": "taxpayer_address"
        }),
        ("revenue", "Revenue & Land Records", "ONLINE", {
            "name": "landowner_name",
            "address": "property_address"
        }),
        ("transport", "Transport (RTO)", "ONLINE", {
            "name": "driver_name",
            "address": "licence_address",
            "phone": "registered_mobile"
        }),
        ("municipal", "Municipal Corporation", "ONLINE", {
            "name": "owner_name",
            "address": "property_address"
        }),
        ("welfare", "Social Welfare Department", "ONLINE", {
            "name": "beneficiary_name",
            "address": "benefit_address",
            "phone": "contact_phone"
        })
    ]

    for dept_id, name, status, mapping in depts:
        cursor.execute('''
            INSERT INTO departments (id, name, status, field_mappings)
            VALUES (?, ?, ?, ?)
        ''', (dept_id, name, status, json.dumps(mapping)))

    # Seed local database records for each department
    # Scenario 2 requires a conflict where Transport has "Vishnu Kumer" (with an 'e')
    transport_name = "Vishnu Kumer" if scenario_id == 2 else "Vishnu Kumar"
    
    dept_records = {
        "identity": {
            "fullname": "Vishnu Kumar",
            "current_address": "102, Shanti Nagar, Mumbai 400001",
            "mobile_no": "9876543210",
            "aadhaar_no": "XXXX-XXXX-8921"
        },
        "pan": {
            "taxpayer_name": "Vishnu Kumar",
            "taxpayer_address": "102, Shanti Nagar, Mumbai 400001",
            "pan_no": "ABCDE1234F"
        },
        "revenue": {
            "landowner_name": "Vishnu Kumar",
            "property_address": "102, Shanti Nagar, Mumbai 400001",
            "survey_no": "45/A"
        },
        "transport": {
            "driver_name": transport_name,
            "licence_address": "102, Shanti Nagar, Mumbai 400001",
            "registered_mobile": "9876543210",
            "dl_no": "MH-12-2020-0012345"
        },
        "municipal": {
            "owner_name": "Vishnu Kumar",
            "property_address": "102, Shanti Nagar, Mumbai 400001",
            "holding_no": "MC-908"
        },
        "welfare": {
            "beneficiary_name": "Vishnu Kumar",
            "benefit_address": "102, Shanti Nagar, Mumbai 400001",
            "contact_phone": "9876543210",
            "subsidy_type": "Senior Citizen Subsidy"
        }
    }

    for dept_id, records in dept_records.items():
        cursor.execute('''
            INSERT INTO department_records (dept_id, citizen_id, record_data)
            VALUES (?, ?, ?)
        ''', (dept_id, "MH-9827-2026", json.dumps(records)))

    # Handle scenario setup logs and toggles
    timestamp = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    if scenario_id == 2:
        # Create the conflict explicitly in database
        cursor.execute('''
            INSERT INTO conflicts (citizen_id, dept_id, field, mahasetu_value, dept_value, status)
            VALUES (?, ?, ?, ?, ?, ?)
        ''', ("MH-9827-2026", "transport", "name", "Vishnu Kumar", "Vishnu Kumer", "PENDING"))
        conflict_id = cursor.lastrowid
        cursor.execute('''
            INSERT INTO verification_tasks (conflict_id, timestamp, status)
            VALUES (?, ?, ?)
        ''', (conflict_id, timestamp, "OPEN"))
        
        cursor.execute("INSERT INTO audit_logs (timestamp, component, action, details) VALUES (?, ?, ?, ?)",
            (timestamp, "System", "Conflict Detected", "Scenario 2 Initialized. Conflict found: Transport 'driver_name' is 'Vishnu Kumer' vs MahaSetu Registry 'Vishnu Kumar'. Task created."))
    elif scenario_id == 3:
        # Toggle Transport to Offline
        cursor.execute("UPDATE departments SET status = 'OFFLINE' WHERE id = 'transport'")
        cursor.execute("INSERT INTO audit_logs (timestamp, component, action, details) VALUES (?, ?, ?, ?)",
            (timestamp, "System", "API Offline Toggle", "Scenario 3 Initialized. Transport (RTO) Mock API set to OFFLINE. Prepared for Retry Queue Demo."))
    else:
        cursor.execute("INSERT INTO audit_logs (timestamp, component, action, details) VALUES (?, ?, ?, ?)",
            (timestamp, "System", "Reset", "Scenario 1 Initialized. Healthy Interoperability Ecosystem established."))

    conn.commit()
    conn.close()

# Policy Engine Rules Validation
def validate_policy(attribute, value):
    if attribute == 'name':
        if len(value.strip()) < 3:
            return False, "Name must be at least 3 characters long."
        if any(char.isdigit() for char in value):
            return False, "Name cannot contain digits."
        return True, "Name format validated successfully."
    elif attribute == 'address':
        if len(value.strip()) < 10:
            return False, "Address must be at least 10 characters long."
        # Check for 6-digit pin code
        import re
        if not re.search(r'\b\d{6}\b', value):
            return False, "Address must contain a valid 6-digit PIN code."
        return True, "Address format & PIN code validated successfully."
    elif attribute == 'phone':
        if not (value.isdigit() and len(value) == 10):
            return False, "Phone number must be exactly 10 digits."
        return True, "Phone number validated successfully."
    return True, "Validated."

# Dependency Engine
def detect_dependencies(attribute):
    dependencies = {
        'name': ['identity', 'pan', 'revenue', 'transport', 'municipal', 'welfare'],
        'address': ['identity', 'pan', 'revenue', 'transport', 'municipal'],
        'phone': ['identity', 'transport', 'welfare']
    }
    return dependencies.get(attribute, [])

# Simulated call to Department API
# Prevents network loops by updating local DB state directly
def execute_department_api_call(dept_id, mapped_field, new_value, citizen_id="MH-9827-2026"):
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Check department status
    cursor.execute("SELECT name, status FROM departments WHERE id = ?", (dept_id,))
    dept = cursor.fetchone()
    if not dept:
        conn.close()
        return 500, "Department not found"
    
    dept_name = dept['name']
    dept_status = dept['status']
    
    if dept_status == 'OFFLINE':
        conn.close()
        return 503, f"Department API [{dept_name}] is unavailable (HTTP 503)"
    
    # Fetch current record
    cursor.execute("SELECT record_data FROM department_records WHERE dept_id = ? AND citizen_id = ?", (dept_id, citizen_id))
    row = cursor.fetchone()
    if not row:
        conn.close()
        return 404, "Citizen record not found in department"
    
    record_data = json.loads(row['record_data'])
    record_data[mapped_field] = new_value
    
    # Simulate API network delay
    time.sleep(0.4)
    
    # Save back to database
    cursor.execute(
        "UPDATE department_records SET record_data = ? WHERE dept_id = ? AND citizen_id = ?",
        (json.dumps(record_data), dept_id, citizen_id)
    )
    conn.commit()
    conn.close()
    
    return 200, "Success"

# Background Sync Thread / Worker
def background_retry_worker():
    while True:
        try:
            time.sleep(5) # Poll every 5 seconds
            conn = get_db_connection()
            cursor = conn.cursor()
            
            # Find pending / retrying sync requests
            cursor.execute('''
                SELECT r.id, r.transaction_id, r.dept_id, r.field, r.value, r.attempts, t.citizen_id 
                FROM sync_requests r
                JOIN sync_transactions t ON r.transaction_id = t.id
                WHERE r.status = 'RETRYING'
            ''')
            pending_requests = cursor.fetchall()
            
            for req in pending_requests:
                req_id = req['id']
                trans_id = req['transaction_id']
                dept_id = req['dept_id']
                field = req['field']
                val = req['value']
                attempts = req['attempts'] + 1
                citizen_id = req['citizen_id']
                
                # Try calling department API
                status_code, msg = execute_department_api_call(dept_id, field, val, citizen_id)
                timestamp = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
                
                db_conn = get_db_connection()
                db_cursor = db_conn.cursor()
                
                if status_code == 200:
                    db_cursor.execute(
                        "UPDATE sync_requests SET status = 'SUCCESS', attempts = ?, last_attempt = ? WHERE id = ?",
                        (attempts, timestamp, req_id)
                    )
                    # Check if entire transaction is now completed successfully
                    db_cursor.execute("SELECT id FROM sync_requests WHERE transaction_id = ? AND status != 'SUCCESS'", (trans_id,))
                    failures_left = db_cursor.fetchall()
                    
                    if not failures_left:
                        db_cursor.execute("UPDATE sync_transactions SET status = 'SUCCESS' WHERE id = ?", (trans_id,))
                        # Update main citizen registry profile
                        db_cursor.execute("SELECT attribute, new_value FROM sync_transactions WHERE id = ?", (trans_id,))
                        tx = db_cursor.fetchone()
                        db_cursor.execute(f"UPDATE citizen_profile SET {tx['attribute']} = ? WHERE citizen_id = ?", (tx['new_value'], citizen_id))
                        
                    db_conn.commit()
                    db_conn.close()
                    
                    add_audit_log(
                        "Gateway Integration Engine", 
                        "Retry Succeeded", 
                        f"Retry #{attempts} for Department [{dept_id}] succeeded. Synced {field}={val}."
                    )
                else:
                    db_cursor.execute(
                        "UPDATE sync_requests SET attempts = ?, last_attempt = ?, error_message = ? WHERE id = ?",
                        (attempts, timestamp, msg, req_id)
                    )
                    db_conn.commit()
                    db_conn.close()
                    
                    add_audit_log(
                        "Gateway Integration Engine", 
                        "Retry Failed", 
                        f"Retry #{attempts} for Department [{dept_id}] failed. Reason: {msg}."
                    )
            
            conn.close()
        except Exception as e:
            print("Background retry error: ", e)

# Start background thread
threading.Thread(target=background_retry_worker, daemon=True).start()

# Flask Web Routes
@app.route('/')
def home():
    return render_template('index.html')

# Retrieve Citizen Profile
@app.route('/api/citizen/profile', methods=['GET'])
def get_citizen_profile():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM citizen_profile WHERE citizen_id = 'MH-9827-2026'")
    citizen = cursor.fetchone()
    
    # Retrieve each department's local values for this citizen
    cursor.execute("SELECT r.dept_id, r.record_data, d.name FROM department_records r JOIN departments d ON r.dept_id = d.id WHERE r.citizen_id = 'MH-9827-2026'")
    dept_rows = cursor.fetchall()
    
    dept_data = {}
    for row in dept_rows:
        dept_data[row['dept_id']] = {
            "name": row['name'],
            "records": json.loads(row['record_data'])
        }
        
    conn.close()
    
    if citizen:
        return jsonify({
            "citizen_id": citizen['citizen_id'],
            "name": citizen['name'],
            "address": citizen['address'],
            "phone": citizen['phone'],
            "email": citizen['email'],
            "dob": citizen['dob'],
            "department_data": dept_data
        })
    return jsonify({"error": "Profile not found"}), 404

# Policy check endpoint
@app.route('/api/gateway/validate', methods=['POST'])
def gateway_validate():
    data = request.json
    attr = data.get('attribute')
    val = data.get('value')
    
    is_valid, msg = validate_policy(attr, val)
    return jsonify({"valid": is_valid, "message": msg})

# Dependency search endpoint
@app.route('/api/gateway/dependencies', methods=['GET'])
def gateway_dependencies():
    attr = request.args.get('attribute')
    depts = detect_dependencies(attr)
    
    conn = get_db_connection()
    cursor = conn.cursor()
    result = []
    for d_id in depts:
        cursor.execute("SELECT name, field_mappings FROM departments WHERE id = ?", (d_id,))
        row = cursor.fetchone()
        if row:
            mapping = json.loads(row['field_mappings'])
            result.append({
                "id": d_id,
                "name": row['name'],
                "mapped_field": mapping.get(attr)
            })
    conn.close()
    return jsonify(result)

# Core Synchronize Endpoint
@app.route('/api/gateway/sync', methods=['POST'])
def gateway_sync():
    data = request.json
    citizen_id = "MH-9827-2026"
    attribute = data.get('attribute')
    new_value = data.get('value')
    consented_depts = data.get('consent', []) # Array of dept IDs
    
    # 1. Validation
    is_valid, policy_msg = validate_policy(attribute, new_value)
    if not is_valid:
        return jsonify({"success": False, "error": f"Policy Validation Failed: {policy_msg}"}), 400
        
    # Get current value for audit logging
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(f"SELECT {attribute} FROM citizen_profile WHERE citizen_id = ?", (citizen_id,))
    row = cursor.fetchone()
    old_value = row[attribute] if row else ""
    
    # 2. Open synchronization transaction
    timestamp = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    cursor.execute('''
        INSERT INTO sync_transactions (citizen_id, attribute, old_value, new_value, timestamp, status)
        VALUES (?, ?, ?, ?, ?, ?)
    ''', (citizen_id, attribute, old_value, new_value, timestamp, 'PARTIAL'))
    transaction_id = cursor.lastrowid
    
    add_audit_log(
        "API Gateway", 
        "Transaction Initiated", 
        f"Initiated transaction #{transaction_id} to update {attribute} from '{old_value}' to '{new_value}'."
    )
    
    # 3. Retrieve department schema mappings
    cursor.execute("SELECT id, name, status, field_mappings FROM departments")
    depts_dict = {d['id']: d for d in cursor.fetchall()}
    
    results = []
    all_succeeded = True
    any_retrying = False
    
    # 4. Run update flow for consented departments
    for dept_id in consented_depts:
        if dept_id not in depts_dict:
            continue
            
        dept = depts_dict[dept_id]
        mappings = json.loads(dept['field_mappings'])
        mapped_field = mappings.get(attribute)
        
        if not mapped_field:
            continue
            
        add_audit_log(
            "Common Data Model Mapper", 
            "Data Translated", 
            f"Mapped MahaSetu.{attribute} -> {dept['name']}.{mapped_field} with value '{new_value}'"
        )
        
        # Call the department mock API
        status_code, msg = execute_department_api_call(dept_id, mapped_field, new_value, citizen_id)
        
        req_status = 'SUCCESS'
        if status_code == 200:
            add_audit_log(
                "API Gateway", 
                "Mock API Call Success", 
                f"Successfully updated {dept['name']} via mock endpoint. Status: 200 OK."
            )
        else:
            req_status = 'RETRYING'
            all_succeeded = False
            any_retrying = True
            add_audit_log(
                "Gateway Integration Engine", 
                "Mock API Call Failed", 
                f"Failed to update {dept['name']} database. HTTP {status_code}: {msg}. Request queued in Retry Queue."
            )
            
        cursor.execute('''
            INSERT INTO sync_requests (transaction_id, dept_id, field, value, status, error_message, attempts, last_attempt)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ''', (transaction_id, dept_id, mapped_field, new_value, req_status, msg if status_code != 200 else None, 1, timestamp))
        
        results.append({
            "department": dept['name'],
            "status": req_status,
            "error": msg if status_code != 200 else None
        })
        
    # Commit changes
    if all_succeeded:
        cursor.execute("UPDATE sync_transactions SET status = 'SUCCESS' WHERE id = ?", (transaction_id,))
        # Update main citizen registry profile
        cursor.execute(f"UPDATE citizen_profile SET {attribute} = ? WHERE citizen_id = ?", (new_value, citizen_id))
        add_audit_log(
            "Workflow Engine", 
            "Transaction Completed", 
            f"Transaction #{transaction_id} successfully synchronized across all systems."
        )
    elif any_retrying:
        cursor.execute("UPDATE sync_transactions SET status = 'PARTIAL' WHERE id = ?", (transaction_id,))
        add_audit_log(
            "Workflow Engine", 
            "Transaction Partial", 
            f"Transaction #{transaction_id} partially completed. Failing endpoints queued for retry."
        )
    else:
        cursor.execute("UPDATE sync_transactions SET status = 'FAILED' WHERE id = ?", (transaction_id,))
        
    conn.commit()
    conn.close()
    
    final_status = 'SUCCESS' if all_succeeded else ('PARTIAL' if any_retrying else 'FAILED')
    
    return jsonify({
        "success": True,
        "transaction_id": transaction_id,
        "status": final_status,
        "details": results
    })

# Scenario Preset Triggers
@app.route('/api/scenario/reset', methods=['POST'])
def reset_scenario():
    data = request.json
    scenario_id = int(data.get('scenario', 1))
    seed_data(scenario_id)
    return jsonify({"success": True, "message": f"Scenario {scenario_id} initialized."})

# Toggle Department status (Online/Offline) from Dashboard
@app.route('/api/admin/toggle-dept', methods=['POST'])
def toggle_department():
    data = request.json
    dept_id = data.get('id')
    
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT status, name FROM departments WHERE id = ?", (dept_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        return jsonify({"success": False, "error": "Department not found"}), 404
        
    new_status = 'OFFLINE' if row['status'] == 'ONLINE' else 'ONLINE'
    cursor.execute("UPDATE departments SET status = ? WHERE id = ?", (new_status, dept_id))
    conn.commit()
    conn.close()
    
    add_audit_log(
        "Admin Dashboard", 
        "API Status Toggled", 
        f"Admin toggled {row['name']} API to {new_status}."
    )
    return jsonify({"success": True, "new_status": new_status})

# Admin Dashboard Telemetry Data
@app.route('/api/admin/dashboard', methods=['GET'])
def get_admin_dashboard():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # 1. Connected systems (Depts list)
    cursor.execute("SELECT id, name, status, field_mappings FROM departments")
    depts = [dict(row) for row in cursor.fetchall()]
    
    # Calculate health
    online_count = sum(1 for d in depts if d['status'] == 'ONLINE')
    health_rate = round((online_count / len(depts)) * 100) if depts else 0
    
    # 2. Sync success rate
    cursor.execute("SELECT COUNT(*), status FROM sync_transactions GROUP BY status")
    tx_counts = {r['status']: r['COUNT(*)'] for r in cursor.fetchall()}
    total_tx = sum(tx_counts.values())
    success_rate = round((tx_counts.get('SUCCESS', 0) / total_tx) * 100) if total_tx > 0 else 100
    
    # 3. Queue stats
    cursor.execute("SELECT COUNT(*) FROM sync_requests WHERE status = 'RETRYING'")
    pending_requests = cursor.fetchone()[0]
    
    cursor.execute("SELECT COUNT(*) FROM sync_requests WHERE status = 'FAILED'")
    failed_requests = cursor.fetchone()[0]
    
    # 4. Conflicts list
    cursor.execute("SELECT c.*, d.name as dept_name FROM conflicts c JOIN departments d ON c.dept_id = d.id WHERE c.status = 'PENDING'")
    conflicts = [dict(row) for row in cursor.fetchall()]
    
    # 5. Verification Tasks
    cursor.execute('''
        SELECT t.id as task_id, c.id as conflict_id, c.dept_id, d.name as dept_name, c.field, c.mahasetu_value, c.dept_value 
        FROM verification_tasks t 
        JOIN conflicts c ON t.conflict_id = c.id
        JOIN departments d ON c.dept_id = d.id
        WHERE t.status = 'OPEN'
    ''')
    verification_tasks = [dict(row) for row in cursor.fetchall()]
    
    # 6. Audit logs
    cursor.execute("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 50")
    logs = [dict(row) for row in cursor.fetchall()]
    
    conn.close()
    
    return jsonify({
        "departments": depts,
        "api_health_rate": health_rate,
        "success_rate": success_rate,
        "pending_requests": pending_requests,
        "failed_requests": failed_requests,
        "conflicts": conflicts,
        "verification_tasks": verification_tasks,
        "audit_logs": logs
    })

# Admin Resolution for Conflict (Scenario 2)
@app.route('/api/admin/resolve-conflict', methods=['POST'])
def resolve_conflict():
    data = request.json
    task_id = data.get('task_id')
    choice = data.get('choice') # 'mahasetu' or 'department'
    citizen_id = "MH-9827-2026"
    
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Get conflict details
    cursor.execute('''
        SELECT t.conflict_id, c.dept_id, c.field, c.mahasetu_value, c.dept_value 
        FROM verification_tasks t 
        JOIN conflicts c ON t.conflict_id = c.id
        WHERE t.id = ?
    ''', (task_id,))
    task = cursor.fetchone()
    
    if not task:
        conn.close()
        return jsonify({"success": False, "error": "Verification task not found"}), 404
        
    dept_id = task['dept_id']
    field = task['field']
    mahasetu_val = task['mahasetu_value']
    dept_val = task['dept_value']
    conflict_id = task['conflict_id']
    
    cursor.execute("SELECT name, field_mappings FROM departments WHERE id = ?", (dept_id,))
    dept = cursor.fetchone()
    mappings = json.loads(dept['field_mappings'])
    mapped_field = mappings.get(field)
    
    resolved_val = mahasetu_val if choice == 'mahasetu' else dept_val
    
    # 1. Update the mismatching department record to the chosen resolved value
    cursor.execute("SELECT record_data FROM department_records WHERE dept_id = ? AND citizen_id = ?", (dept_id, citizen_id))
    row = cursor.fetchone()
    if row:
        records = json.loads(row['record_data'])
        records[mapped_field] = resolved_val
        cursor.execute(
            "UPDATE department_records SET record_data = ? WHERE dept_id = ? AND citizen_id = ?",
            (json.dumps(records), dept_id, citizen_id)
        )
        
    # 2. Update MahaSetu registry if citizen chose the department's value
    if choice == 'department':
        cursor.execute(f"UPDATE citizen_profile SET {field} = ? WHERE citizen_id = ?", (resolved_val, citizen_id))
        
    # 3. Mark task & conflict as resolved
    cursor.execute("UPDATE verification_tasks SET status = 'RESOLVED', resolution_choice = ? WHERE id = ?", (choice, task_id))
    cursor.execute("UPDATE conflicts SET status = 'RESOLVED' WHERE id = ?", (conflict_id,))
    
    conn.commit()
    conn.close()
    
    add_audit_log(
        "Verification Panel", 
        "Conflict Resolved", 
        f"Admin resolved conflict #{conflict_id} by selecting [{choice}] value: '{resolved_val}'. Updated records."
    )
    
    return jsonify({"success": True, "message": "Conflict successfully resolved."})

# Onboard a New Department Mock API
@app.route('/api/admin/onboard', methods=['POST'])
def onboard_department():
    data = request.json
    dept_id = data.get('id').lower().strip()
    name = data.get('name').strip()
    mapping_str = data.get('mapping') # json string
    initial_records_str = data.get('initial_records') # json string
    
    # Basic validations
    if not (dept_id and name and mapping_str):
        return jsonify({"success": False, "error": "Missing parameters"}), 400
        
    try:
        mapping = json.loads(mapping_str)
        initial_records = json.loads(initial_records_str) if initial_records_str else {}
    except ValueError:
        return jsonify({"success": False, "error": "Invalid JSON format in mappings or initial records"}), 400
        
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Insert config
    cursor.execute('''
        INSERT OR REPLACE INTO departments (id, name, status, field_mappings)
        VALUES (?, ?, ?, ?)
    ''', (dept_id, name, 'ONLINE', json.dumps(mapping)))
    
    # Insert mock records
    cursor.execute('''
        INSERT OR REPLACE INTO department_records (dept_id, citizen_id, record_data)
        VALUES (?, ?, ?)
    ''', (dept_id, "MH-9827-2026", json.dumps(initial_records)))
    
    conn.commit()
    conn.close()
    
    add_audit_log(
        "Department Onboarding Engine", 
        "New Department Connected", 
        f"Onboarded department [{name}] with mappings: {mapping_str}."
    )
    return jsonify({"success": True, "message": f"Department {name} successfully onboarded and connected!"})

if __name__ == '__main__':
    # Initialize DB and seed Scenario 1 values
    if not os.path.exists(DB_PATH):
        init_db()
        seed_data(1)
    else:
        # Re-verify schema exists
        init_db()
        
    app.run(debug=True, port=5000)
