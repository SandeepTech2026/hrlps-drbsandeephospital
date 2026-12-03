import { Router } from 'express';
import { getRevenueLeakageReport } from '../controllers/leakage.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { Role } from '@prisma/client';

const router = Router();
router.use(authenticate);

router.get('/report', authorize([Role.SUPER_ADMIN]), getRevenueLeakageReport);

export default router;
