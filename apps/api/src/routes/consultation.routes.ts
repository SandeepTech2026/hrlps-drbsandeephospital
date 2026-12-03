import { Router } from 'express';
import { requireModule } from '../config/modules';
import {
  startConsultation,
  getConsultation,
  getDoctorConsultations,
  updateConsultation,
  completeConsultation,
  createFollowUp,
  createReferral,
  downloadPrescriptionPDF,
  getVerifyConsultation,
  createAmendment,
  listAmendments,
  listAllAmendments,
  createAdmissionRecommendation,
} from '../controllers/consultation.controller';
import { authenticate, authorize, requirePermission } from '../middlewares/auth.middleware';
import { Role } from '@prisma/client';

const router = Router();

// Public route for QR code verification / Patient Portal-compatible sharing — mirrors op.routes.ts's /verify/:receiptNumber.
router.get('/verify/:id', getVerifyConsultation);

router.use(authenticate);

router.get('/', requirePermission('consultation:read'), getDoctorConsultations);
router.post('/start', requirePermission('consultation:create'), startConsultation);

// Super Admin's hospital-wide amendment register — a literal "/amendments"
// segment must be registered before the generic "/:id" route below, or
// Express would try to match it as a consultation id.
router.get('/amendments', authorize([Role.SUPER_ADMIN]), listAllAmendments);

router.get('/:id', requirePermission('consultation:read'), getConsultation);
router.patch('/:id', requirePermission('consultation:update'), updateConsultation);
router.post('/:id/complete', requirePermission('consultation:update'), completeConsultation);
router.post('/:id/follow-up', requirePermission('consultation:update'), createFollowUp);
router.post('/:id/referral', requirePermission('consultation:update'), createReferral);
// Admission belongs to the inpatient module, which is switched off until it is finished.
router.post('/:id/admission-recommendation', requireModule('ip'), requirePermission('consultation:update'), createAdmissionRecommendation);
router.post('/:id/amend', requirePermission('consultation:update'), createAmendment);
router.get('/:id/amendments', requirePermission('consultation:read'), listAmendments);

// PDF Download — Doctor, Pharmacist (read prescription only, per spec), Super Admin.
router.get('/:id/pdf', authorize([Role.DOCTOR, Role.PHARMACIST, Role.SUPER_ADMIN]), downloadPrescriptionPDF);

export default router;
