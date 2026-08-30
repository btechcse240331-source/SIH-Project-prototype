import { Router, Response, Request } from 'express';
import fs from 'fs';
import path from 'path';
import { verifyJWT, AuthenticatedRequest } from '../middleware/auth.js';
import { getPool } from '../config/db.js';

const router = Router();

// POST /api/documents/upload (Citizen uploads credential)
router.post('/upload', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { docType, fileName, fileData } = req.body;
  const citizenId = req.citizen?.citizen_id;

  if (!citizenId) {
    return res.status(401).json({ error: 'Unauthorized: Citizen context missing' });
  }

  if (!docType || !fileName || !fileData) {
    return res.status(400).json({ error: 'docType, fileName, and fileData (base64) are required' });
  }

  try {
    const pool = getPool();

    // 1. Ensure uploads directory exists
    const uploadDir = './uploads';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    // 2. Decode and save file to disk
    const base64Content = fileData.replace(/^data:.*;base64,/, '');
    const cleanFileName = `${citizenId}_${docType.replace(/\s+/g, '_')}_${Date.now()}${path.extname(fileName) || '.pdf'}`;
    const filePath = path.join(uploadDir, cleanFileName);

    fs.writeFileSync(filePath, base64Content, 'base64');
    const relativeUrl = `/uploads/${cleanFileName}`;

    // 3. Save details to database
    const [result]: any = await pool.query(
      'INSERT INTO documents (citizen_id, doc_type, file_url_or_blob_ref, verified) VALUES (?, ?, ?, true)',
      [citizenId, docType, relativeUrl]
    );

    // 4. Log to audit_log
    await pool.query(
      'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [
        citizenId,
        'DOCUMENT_UPLOADED',
        'document',
        result.insertId.toString(),
        JSON.stringify({ doc_type: docType, file_name: fileName, path: relativeUrl })
      ]
    );

    return res.json({
      message: 'Document vaulted successfully',
      document: {
        id: result.insertId,
        citizen_id: citizenId,
        doc_type: docType,
        file_url_or_blob_ref: relativeUrl,
        verified: true
      }
    });

  } catch (error: any) {
    console.error('Error uploading document:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// POST /api/documents/:id/request-access (Department requests access to vaulted doc)
router.post('/:id/request-access', verifyJWT, async (req: Request, res: Response) => {
  const { id } = req.params; // document ID
  const { departmentCode, purpose } = req.body;

  if (!departmentCode || !purpose) {
    return res.status(400).json({ error: 'departmentCode and purpose are required' });
  }

  try {
    const pool = getPool();

    // 1. Validate document exists
    const [docs]: any = await pool.query(
      'SELECT id, citizen_id, doc_type FROM documents WHERE id = ?',
      [id]
    );

    if (docs.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const doc = docs[0];

    // 2. Fetch department details
    const [depts]: any = await pool.query(
      'SELECT department_id FROM departments WHERE code = ?',
      [departmentCode]
    );

    if (depts.length === 0) {
      return res.status(404).json({ error: 'Department code not found' });
    }

    const departmentId = depts[0].department_id;

    // 3. Create a pending consent request scoped to this document_id
    const fieldName = `document_${doc.doc_type.toLowerCase()}`;
    
    // Check if there is already a pending request to prevent duplicate rows
    const [existing]: any = await pool.query(
      'SELECT id FROM consents WHERE citizen_id = ? AND department_id = ? AND document_id = ? AND granted IS NULL',
      [doc.citizen_id, departmentId, doc.id]
    );

    let consentId;
    if (existing.length > 0) {
      consentId = existing[0].id;
    } else {
      const [insertRes]: any = await pool.query(
        'INSERT INTO consents (citizen_id, department_id, field_name, document_id, purpose, granted) VALUES (?, ?, ?, ?, ?, NULL)',
        [doc.citizen_id, departmentId, fieldName, doc.id, purpose]
      );
      consentId = insertRes.insertId;
    }

    // 4. Log to audit_log
    await pool.query(
      'INSERT INTO audit_log (actor, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [
        `Dept:${departmentCode}`,
        'DOCUMENT_ACCESS_REQUESTED',
        'document_consent',
        consentId.toString(),
        JSON.stringify({ document_id: doc.id, citizen_id: doc.citizen_id, doc_type: doc.doc_type })
      ]
    );

    return res.json({
      message: 'Access request submitted. Awaiting citizen consent approval.',
      consent_id: consentId,
      citizen_id: doc.citizen_id,
      doc_type: doc.doc_type
    });

  } catch (error: any) {
    console.error('Error requesting document access:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

// GET /api/documents/:citizenId (List vaulted docs and departments who currently hold access)
router.get('/:citizenId', verifyJWT, async (req: AuthenticatedRequest, res: Response) => {
  const { citizenId } = req.params;

  // Access control
  if (req.citizen?.role !== 'admin' && req.citizen?.citizen_id !== citizenId) {
    return res.status(403).json({ error: 'Forbidden: Access denied to this vaulted folder' });
  }

  try {
    const pool = getPool();

    // 1. Fetch vaulted documents
    const [docs]: any = await pool.query(
      'SELECT id, citizen_id, doc_type, file_url_or_blob_ref, uploaded_at, verified FROM documents WHERE citizen_id = ?',
      [citizenId]
    );

    const vaultedDocs: any[] = [];

    // 2. For each document, query departments with active, non-expired granted consent
    for (const doc of docs) {
      const [shares]: any = await pool.query(
        `SELECT d.code, d.name 
         FROM consents c
         JOIN departments d ON c.department_id = d.department_id
         WHERE c.document_id = ? AND c.granted = true AND (c.expires_at IS NULL OR c.expires_at > NOW())`,
        [doc.id]
      );

      vaultedDocs.push({
        ...doc,
        access_granted_to: shares.map((s: any) => ({ code: s.code, name: s.name }))
      });
    }

    return res.json(vaultedDocs);

  } catch (error: any) {
    console.error('Error listing vaulted documents:', error);
    return res.status(500).json({ error: 'Internal server error', details: error.message });
  }
});

export default router;

