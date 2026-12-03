import { Router } from 'express';
import { admitPatient, getAdmissions, transferBed, getAdmissionRecommendations, dischargePatient, downloadDischargeBillPDF } from '../controllers/admissions.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { Role } from '@prisma/client';

const router = Router();
router.use(authenticate);

router.get('/recommendations', authorize([Role.RECEPTIONIST, Role.DOCTOR, Role.SUPER_ADMIN]), getAdmissionRecommendations);

router.post('/', authorize([Role.DOCTOR, Role.RECEPTIONIST]), admitPatient);
router.get('/', authorize([Role.DOCTOR, Role.RECEPTIONIST, Role.SUPER_ADMIN]), getAdmissions);
router.post('/:id/transfer', authorize([Role.DOCTOR, Role.RECEPTIONIST, Role.SUPER_ADMIN]), transferBed);
router.post('/:id/discharge', authorize([Role.DOCTOR, Role.RECEPTIONIST, Role.SUPER_ADMIN]), dischargePatient);
router.get('/:id/discharge-bill.pdf', authorize([Role.DOCTOR, Role.RECEPTIONIST, Role.SUPER_ADMIN]), downloadDischargeBillPDF);

export default router;
