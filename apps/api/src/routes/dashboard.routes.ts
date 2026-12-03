import { Router } from 'express';
import { getSuperAdminDashboard, getReceptionDashboard } from '../controllers/dashboard.controller';
import { authenticate, authorize, requirePermission } from '../middlewares/auth.middleware';
import { Role } from '@prisma/client';

const router = Router();

router.use(authenticate);

// GET /api/dashboard/summary — full Super Admin overview payload (unchanged gate)
router.get('/summary', authorize([Role.SUPER_ADMIN]), getSuperAdminDashboard);

// GET /api/dashboard/reception-summary — front-desk-scoped payload
router.get('/reception-summary', requirePermission('dashboard:read'), getReceptionDashboard);

export default router;
