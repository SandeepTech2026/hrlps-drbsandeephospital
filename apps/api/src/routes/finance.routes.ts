import { Router } from 'express';
import { getTransactions, getDailyClosing, generateDischargeBill, exportLedgerCsv, getAnalyticsData } from '../controllers/finance.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { Role } from '@prisma/client';

const router = Router();
router.use(authenticate);

router.get('/transactions', authorize([Role.SUPER_ADMIN]), getTransactions);
router.get('/export-ledger', authorize([Role.SUPER_ADMIN]), exportLedgerCsv);
router.get('/analytics', authorize([Role.SUPER_ADMIN]), getAnalyticsData);
router.get('/daily-closing', authorize([Role.SUPER_ADMIN, Role.RECEPTIONIST]), getDailyClosing);
router.post('/discharge', authorize([Role.SUPER_ADMIN, Role.RECEPTIONIST, Role.DOCTOR]), generateDischargeBill);

export default router;
