import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export interface AuthenticatedRequest extends Request {
  citizen?: {
    citizen_id: string;
    role: string;
    department_id?: number | null;
  };
}

export function verifyJWT(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: No token provided' });
  }

  const token = authHeader.split(' ')[1];
  const jwtSecret = process.env.JWT_SECRET || 'mahasetu_secret_key_123';

  try {
    const decoded = jwt.verify(token, jwtSecret) as { citizen_id: string; role: string; department_id?: number | null };
    req.citizen = {
      citizen_id: decoded.citizen_id,
      role: decoded.role,
      department_id: decoded.department_id || null
    };
    next();
  } catch (error) {
    return res.status(403).json({ error: 'Forbidden: Invalid or expired token' });
  }
}

export function requireRole(allowedRoles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.citizen) {
      return res.status(401).json({ error: 'Unauthorized: User session not found' });
    }

    if (!allowedRoles.includes(req.citizen.role)) {
      return res.status(403).json({ error: 'Forbidden: Insufficient permissions' });
    }

    next();
  };
}

