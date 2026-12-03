import { Router } from 'express';
import { getPendingLabOrders, generateLabBill, markTestCompleted, getLabBills, reprintLabBill } from '../controllers/lab.controller';
import { authenticate, authorize, requirePermission } from '../middlewares/auth.middleware';
import { Role } from '@prisma/client';

const router = Router();

router.use(authenticate);

// Read-only status view — reception needs this (labresult:read), lab techs
// and admins have it via their own default grants. Mutations below stay
// locked to the lab technician role.
router.get('/orders/pending', requirePermission('labresult:read'), getPendingLabOrders);
router.post('/bill', authorize([Role.LAB_TECHNICIAN, Role.SUPER_ADMIN]), generateLabBill);
router.put('/orders/:id/complete', authorize([Role.LAB_TECHNICIAN, Role.SUPER_ADMIN]), markTestCompleted);

// A day's bills, and printing one again (audit-logged).
router.get('/bills', authorize([Role.LAB_TECHNICIAN, Role.SUPER_ADMIN]), getLabBills);
router.post('/bills/:id/reprint', authorize([Role.LAB_TECHNICIAN, Role.SUPER_ADMIN]), reprintLabBill);

export default router;
