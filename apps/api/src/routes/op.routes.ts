import { Router } from 'express';
import { createOpVisit, previewOpVisit, getVerifyReceipt, assignDoctor, downloadOpReceiptPDF } from '../controllers/op.controller';
import { authenticate, authorize, requirePermission } from '../middlewares/auth.middleware';
import { Role } from '@prisma/client';

const router = Router();

// Public route for QR code verification
router.get('/verify/:receiptNumber', getVerifyReceipt);

// Fee check before registering: "fee due" or "free follow-up". Read-only.
router.get('/preview', authenticate, authorize([Role.RECEPTIONIST, Role.SUPER_ADMIN]), previewOpVisit);

// Only RECEPTIONIST and SUPER_ADMIN can create OP visits
router.post('/', authenticate, authorize([Role.RECEPTIONIST, Role.SUPER_ADMIN]), createOpVisit);
router.put('/:id/assign-doctor', authenticate, requirePermission('queue:update'), assignDoctor);
router.get('/:id/receipt.pdf', authenticate, requirePermission('billing:read'), downloadOpReceiptPDF);

export default router;
