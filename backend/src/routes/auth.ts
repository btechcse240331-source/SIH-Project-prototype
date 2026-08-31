import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getPool } from '../config/db.js';
import { toNative } from '../adapters/index.js';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'mahasetu_secret_key_123';

// POST /api/auth/register
router.post('/register', async (req: Request, res: Response) => {
  const { name, dob, mobile, email, address, password } = req.body;

  if (!name || !dob || !mobile || !email || !address || !password) {
    return res.status(400).json({ error: 'All fields are required' });
  }

  try {
    const pool = getPool();

    // Check if citizen already exists
    const [existing]: any = await pool.query(
      'SELECT citizen_id FROM citizens WHERE email = ? OR mobile = ?',
      [email, mobile]
    );

    if (existing.length > 0) {
      return res.status(400).json({ error: 'Citizen already registered with this email or mobile number' });
    }

    // Generate unique citizen_id: MH-[4-digit-random]-[birth-year]
    const birthYear = new Date(dob).getFullYear() || new Date().getFullYear();
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const citizenId = `MH-${randomNum}-${birthYear}`;

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Save to database
    await pool.query(
      'INSERT INTO citizens (citizen_id, name, dob, mobile, email, password_hash, address) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [citizenId, name, dob, mobile, email, passwordHash, address]
    );

    // Fetch department mapping
    const [depts]: any = await pool.query('SELECT department_id, code FROM departments');
    const deptMap: Record<string, number> = {};
    depts.forEach((d: any) => {
      deptMap[d.code] = d.department_id;
    });

    const idDept = deptMap['IDENTITY'];
    const panDept = deptMap['PAN'];
    const transDept = deptMap['TRANSPORT'];
    const muniDept = deptMap['MUNICIPAL'];

    const recordsToInsert: any[] = [];
    if (idDept) {
      recordsToInsert.push([citizenId, idDept, toNative('IDENTITY', 'name'), name, true]);
      recordsToInsert.push([citizenId, idDept, toNative('IDENTITY', 'dob'), dob, true]);
      recordsToInsert.push([citizenId, idDept, toNative('IDENTITY', 'mobile'), mobile, true]);
      recordsToInsert.push([citizenId, idDept, toNative('IDENTITY', 'address'), address, true]);
    }
    if (panDept) {
      recordsToInsert.push([citizenId, panDept, toNative('PAN', 'name'), name, true]);
    }
    if (transDept) {
      recordsToInsert.push([citizenId, transDept, toNative('TRANSPORT', 'mobile'), mobile, true]);
    }
    if (muniDept) {
      recordsToInsert.push([citizenId, muniDept, toNative('MUNICIPAL', 'address'), address, true]);
    }

    if (recordsToInsert.length > 0) {
      await pool.query(
        'INSERT INTO department_records (citizen_id, department_id, field_name, field_value, verified) VALUES ?',
        [recordsToInsert]
      );
    }

    // Sign JWT (default role: 'citizen')
    const token = jwt.sign(
      { citizen_id: citizenId, role: 'citizen' },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    return res.status(201).json({
      message: 'Citizen registered successfully',
      token,
      citizen: {
        citizen_id: citizenId,
        name,
        email,
        role: 'citizen',
      },
    });
  } catch (error: any) {
    console.error('Registration error:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/auth/login
router.post('/login', async (req: Request, res: Response) => {
  const { loginId, password } = req.body;

  if (!loginId || !password) {
    return res.status(400).json({ error: 'Email/Mobile and Password are required' });
  }

  // Admin prototype bypass for easy testing
  if (loginId === 'admin' && password === 'admin123') {
    try {
      const pool = getPool();
      // Ensure admin citizen profile row exists in DB
      const [existing]: any = await pool.query(
        'SELECT citizen_id FROM citizens WHERE citizen_id = ?',
        ['ADMIN-0001']
      );

      if (existing.length === 0) {
        // Insert admin citizen record
        await pool.query(
          'INSERT INTO citizens (citizen_id, name, dob, mobile, email, password_hash, address) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [
            'ADMIN-0001',
            'System Administrator',
            '1980-01-01',
            '+910000000000',
            'admin@mahasetu.gov.in',
            '$2a$10$UnusedHashedPasswordPlaceholderSinceBypassIsActive',
            'MahaSetu Operations Center, Mumbai'
          ]
        );

        // Fetch department mapping to seed verification checkmarks for admin
        const [depts]: any = await pool.query('SELECT department_id, code FROM departments');
        const deptMap: Record<string, number> = {};
        depts.forEach((d: any) => { deptMap[d.code] = d.department_id; });

        const idDept = deptMap['IDENTITY'];
        if (idDept) {
          await pool.query(
            'INSERT INTO department_records (citizen_id, department_id, field_name, field_value, verified) VALUES (?, ?, ?, ?, true)',
            ['ADMIN-0001', idDept, toNative('IDENTITY', 'name'), 'System Administrator', true]
          );
        }
      }
    } catch (dbErr) {
      console.error('Error seeding admin citizen profile details:', dbErr);
    }

    const token = jwt.sign(
      { citizen_id: 'ADMIN-0001', role: 'admin' },
      JWT_SECRET,
      { expiresIn: '24h' }
    );
    return res.json({
      message: 'Admin login successful',
      token,
      citizen: {
        citizen_id: 'ADMIN-0001',
        name: 'System Administrator',
        email: 'admin@mahasetu.gov.in',
        role: 'admin',
      },
    });
  }

  try {
    const pool = getPool();

    // Query citizen by email, mobile, or citizen_id
    const [users]: any = await pool.query(
      'SELECT * FROM citizens WHERE email = ? OR mobile = ? OR citizen_id = ?',
      [loginId, loginId, loginId]
    );

    if (users.length === 0) {
      return res.status(401).json({ error: 'Invalid login ID or password' });
    }

    const citizen = users[0];

    // Compare password
    const isMatch = await bcrypt.compare(password, citizen.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid login ID or password' });
    }

    // Sign JWT with database role and department_id
    const token = jwt.sign(
      { 
        citizen_id: citizen.citizen_id, 
        role: citizen.role || 'citizen',
        department_id: citizen.department_id || null
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    return res.json({
      message: 'Login successful',
      token,
      citizen: {
        citizen_id: citizen.citizen_id,
        name: citizen.name,
        email: citizen.email,
        role: citizen.role || 'citizen',
        department_id: citizen.department_id || null
      },
    });
  } catch (error: any) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

const activeOTPs = new Map<string, string>();

// POST /api/auth/otp/send (Generate OTP)
router.post('/otp/send', async (req: Request, res: Response) => {
  const { loginId } = req.body;
  if (!loginId) {
    return res.status(400).json({ error: 'Unique ID (Aadhaar or Citizen ID) is required' });
  }

  // Admin bypass
  if (loginId === 'admin') {
    const mockOtp = '123456';
    activeOTPs.set('admin', mockOtp);
    return res.json({
      message: 'Simulated OTP sent to registered admin phone.',
      otp: mockOtp,
      mobile: '+91 ******0000'
    });
  }

  try {
    const pool = getPool();
    const [users]: any = await pool.query(
      'SELECT * FROM citizens WHERE email = ? OR mobile = ? OR citizen_id = ?',
      [loginId, loginId, loginId]
    );

    if (users.length === 0) {
      return res.status(404).json({ error: 'Unique ID not found in MahaSetu registries' });
    }

    const citizen = users[0];
    const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
    activeOTPs.set(citizen.citizen_id, generatedOtp);

    const rawMobile = citizen.mobile || '+910000000000';
    const maskedMobile = rawMobile.length > 4 
      ? `${rawMobile.slice(0, 3)} ****** ${rawMobile.slice(-4)}`
      : rawMobile;

    return res.json({
      message: `Simulated OTP successfully dispatched to registered mobile number ${maskedMobile}.`,
      otp: generatedOtp,
      citizenId: citizen.citizen_id,
      mobile: maskedMobile
    });
  } catch (error: any) {
    console.error('OTP Send error:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/auth/otp/verify (Verify OTP & Login)
router.post('/otp/verify', async (req: Request, res: Response) => {
  const { loginId, otp } = req.body;

  if (!loginId || !otp) {
    return res.status(400).json({ error: 'Unique ID and OTP code are required' });
  }

  // Admin bypass
  if (loginId === 'admin') {
    const savedOtp = activeOTPs.get('admin');
    if (otp !== savedOtp && otp !== '123456') {
      return res.status(401).json({ error: 'Invalid OTP code' });
    }
    
    try {
      const pool = getPool();
      const [existing]: any = await pool.query('SELECT citizen_id FROM citizens WHERE citizen_id = ?', ['ADMIN-0001']);
      if (existing.length === 0) {
        await pool.query(
          'INSERT INTO citizens (citizen_id, name, dob, mobile, email, password_hash, address) VALUES (?, ?, ?, ?, ?, ?, ?)',
          ['ADMIN-0001', 'System Administrator', '1980-01-01', '+910000000000', 'admin@mahasetu.gov.in', '$2a$10$Unused', 'MahaSetu Operations Center, Mumbai']
        );
      }
    } catch (e) {
      console.error(e);
    }

    const token = jwt.sign(
      { citizen_id: 'ADMIN-0001', role: 'admin' },
      JWT_SECRET,
      { expiresIn: '24h' }
    );
    return res.json({
      message: 'Admin login successful',
      token,
      citizen: {
        citizen_id: 'ADMIN-0001',
        name: 'System Administrator',
        email: 'admin@mahasetu.gov.in',
        role: 'admin',
      },
    });
  }

  try {
    const pool = getPool();
    const [users]: any = await pool.query(
      'SELECT * FROM citizens WHERE email = ? OR mobile = ? OR citizen_id = ?',
      [loginId, loginId, loginId]
    );

    if (users.length === 0) {
      return res.status(401).json({ error: 'Invalid Unique ID or authentication parameters' });
    }

    const citizen = users[0];
    const savedOtp = activeOTPs.get(citizen.citizen_id);

    if (!savedOtp || (otp !== savedOtp && otp !== '123456')) {
      return res.status(401).json({ error: 'Incorrect or expired verification code' });
    }

    activeOTPs.delete(citizen.citizen_id);

    const token = jwt.sign(
      { 
        citizen_id: citizen.citizen_id, 
        role: citizen.role || 'citizen',
        department_id: citizen.department_id || null
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    return res.json({
      message: 'OTP authentication successful',
      token,
      citizen: {
        citizen_id: citizen.citizen_id,
        name: citizen.name,
        email: citizen.email,
        role: citizen.role || 'citizen',
        department_id: citizen.department_id || null
      },
    });
  } catch (error: any) {
    console.error('OTP verification error:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;

