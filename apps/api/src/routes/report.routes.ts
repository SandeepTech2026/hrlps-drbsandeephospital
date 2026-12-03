import { Router } from 'express';
import { getDashboardStats, getDailyCollection, getCollectionsReport } from '../controllers/report.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { Role } from '@prisma/client';

const router = Router();

router.use(authenticate);
router.use(authorize([Role.SUPER_ADMIN]));

router.get('/dashboard', getDashboardStats);
router.get('/daily-collection', getDailyCollection);
router.get('/collections', getCollectionsReport);

export default router;
