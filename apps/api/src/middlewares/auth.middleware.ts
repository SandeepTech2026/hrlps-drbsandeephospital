import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, verifyPatientToken } from '../services/token.service';
import { PORTAL_ENABLED } from '../config/env';
import { hasPermission } from '../rbac/permissions';

interface AuthPayload {
  userId: string;
  role: string;
  hospitalId: string;
  permissions: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
      /** Set only by authenticatePatient, on patient portal routes. */
      patient?: { patientId: string };
    }
  }
}

export const authenticate = (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized: No token provided' });
      return;
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyAccessToken(token);
    req.user = {
      userId: decoded.userId,
      role: decoded.role,
      hospitalId: (decoded as any).hospitalId,
      // Older tokens (pre-RBAC) may not carry permissions; default to empty.
      permissions: decoded.permissions ?? [],
    };

    next();
  } catch (error) {
    // Distinguish expiry so the client knows to refresh rather than re-login.
    const expired = error instanceof Error && error.name === 'TokenExpiredError';
    res
      .status(401)
      .json({ error: expired ? 'Unauthorized: Token expired' : 'Unauthorized: Invalid token', code: expired ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID' });
  }
};

/**
 * Blocks every patient portal route unless the portal has been switched on.
 * See PORTAL_ENABLED in config/env.ts for why it is off by default.
 */
export const requirePortalEnabled = (_req: Request, res: Response, next: NextFunction) => {
  if (!PORTAL_ENABLED) {
    res.status(503).json({ error: 'The patient portal is not available.', code: 'PORTAL_DISABLED' });
    return;
  }
  next();
};

/**
 * Authentication for patient portal routes only. A patient token is never
 * accepted by `authenticate`, and a staff token is never accepted here.
 */
export const authenticatePatient = (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized: No token provided' });
      return;
    }
    const decoded = verifyPatientToken(authHeader.split(' ')[1]);
    req.patient = { patientId: decoded.patientId };
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized: Invalid token', code: 'TOKEN_INVALID' });
  }
};

/** Coarse role gate — kept for backward compatibility with existing routes. */
export const authorize = (roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Forbidden: Insufficient privileges' });
      return;
    }
    next();
  };
};

/**
 * Fine-grained permission gate. SUPER_ADMIN passes via the wildcard baked into
 * its token permissions, so it never needs enumerating here.
 */
export const requirePermission = (...required: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const ok = required.every((key) => hasPermission(req.user!.permissions, key));
    if (!ok) {
      res.status(403).json({ error: 'Forbidden: Missing required permission', required });
      return;
    }
    next();
  };
};
