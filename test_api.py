import unittest
import sqlite3
import json
import os
from app import init_db, seed_data, validate_policy, detect_dependencies, execute_department_api_call

class TestMahaSetuEcosystem(unittest.TestCase):
    
    @classmethod
    def setUpClass(cls):
        # Initialize DB
        init_db()
        
    def test_database_seeding(self):
        seed_data(1)
        conn = sqlite3.connect('mahasetu.db')
        cursor = conn.cursor()
        
        # Test citizen registry exists
        cursor.execute("SELECT name FROM citizen_profile WHERE citizen_id = 'MH-9827-2026'")
        row = cursor.fetchone()
        self.assertEqual(row[0], "Vishnu Kumar")
        
        # Test departments count
        cursor.execute("SELECT COUNT(*) FROM departments")
        count = cursor.fetchone()[0]
        self.assertEqual(count, 6)
        
        conn.close()

    def test_policy_engine(self):
        # 1. Test short name failure
        valid, msg = validate_policy('name', 'Vi')
        self.assertFalse(valid)
        self.assertIn("at least 3 characters", msg)
        
        # 2. Test digits in name failure
        valid, msg = validate_policy('name', 'Vishnu123')
        self.assertFalse(valid)
        self.assertIn("cannot contain digits", msg)
        
        # 3. Test correct name pass
        valid, msg = validate_policy('name', 'Vishnu Kumar')
        self.assertTrue(valid)
        
        # 4. Test invalid address failure (missing PIN code)
        valid, msg = validate_policy('address', '102, Shanti Nagar, Mumbai')
        self.assertFalse(valid)
        self.assertIn("6-digit PIN code", msg)

    def test_dependency_engine(self):
        # Test name dependencies
        name_deps = detect_dependencies('name')
        self.assertEqual(len(name_deps), 6)
        self.assertIn('identity', name_deps)
        self.assertIn('transport', name_deps)
        
        # Test phone dependencies
        phone_deps = detect_dependencies('phone')
        self.assertEqual(len(phone_deps), 3)
        self.assertIn('welfare', phone_deps)
        self.assertNotIn('pan', phone_deps)

    def test_department_api_execution(self):
        seed_data(1)
        
        # Test online call success
        status, msg = execute_department_api_call('identity', 'fullname', 'Vishnu Dev')
        self.assertEqual(status, 200)
        self.assertEqual(msg, "Success")
        
        # Verify db updated
        conn = sqlite3.connect('mahasetu.db')
        cursor = conn.cursor()
        cursor.execute("SELECT record_data FROM department_records WHERE dept_id='identity'")
        data = json.loads(cursor.fetchone()[0])
        self.assertEqual(data['fullname'], "Vishnu Dev")
        conn.close()

    def test_conflict_detection_scenario2(self):
        # Seed scenario 2
        seed_data(2)
        
        conn = sqlite3.connect('mahasetu.db')
        cursor = conn.cursor()
        
        # Check active conflicts
        cursor.execute("SELECT COUNT(*) FROM conflicts WHERE status='PENDING'")
        count = cursor.fetchone()[0]
        self.assertEqual(count, 1)
        
        # Check verification tasks
        cursor.execute("SELECT status FROM verification_tasks WHERE conflict_id = 1")
        status = cursor.fetchone()[0]
        self.assertEqual(status, "OPEN")
        
        conn.close()

if __name__ == '__main__':
    unittest.main()
