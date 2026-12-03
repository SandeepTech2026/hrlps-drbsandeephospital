import { Router } from 'express';
import {
  getPendingPrescriptions,
  generateMedicineBill,
  closePrescription,
  getClosedPrescriptions,
  getPharmacyBills,
  reprintPharmacyBill,
} from '../controllers/pharmacy.controller';
import { authenticate, authorize, requirePermission } from '../middlewares/auth.middleware';
import { Role } from '@prisma/client';

const router = Router();

router.use(authenticate);

// Read-only status view — reception already has medicine:read. Billing
// mutation stays locked to the pharmacist role.
router.get('/prescriptions/pending', requirePermission('medicine:read'), getPendingPrescriptions);
router.post('/bill', authorize([Role.PHARMACIST, Role.SUPER_ADMIN]), generateMedicineBill);

// Close a prescription without a bill (reason required, audit-logged).
router.post('/prescriptions/:id/close', authorize([Role.PHARMACIST, Role.SUPER_ADMIN]), closePrescription);
// The owner's list of prescriptions closed without a bill.
router.get('/prescriptions/closed', authorize([Role.SUPER_ADMIN]), getClosedPrescriptions);

// A day's bills, and printing one again (audit-logged).
router.get('/bills', authorize([Role.PHARMACIST, Role.SUPER_ADMIN]), getPharmacyBills);
router.post('/bills/:id/reprint', authorize([Role.PHARMACIST, Role.SUPER_ADMIN]), reprintPharmacyBill);

export default router;
