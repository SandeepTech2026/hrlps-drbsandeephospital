import { Router } from 'express';
import { addProvider, getProviders, submitClaim, getClaims, updateClaimStatus } from '../controllers/insurance.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { Role } from '@prisma/client';

const router = Router();
router.use(authenticate);

router.post('/providers', authorize([Role.SUPER_ADMIN, Role.RECEPTIONIST]), addProvider);
router.get('/providers', authorize([Role.SUPER_ADMIN, Role.RECEPTIONIST]), getProviders);
router.post('/claims', authorize([Role.SUPER_ADMIN, Role.RECEPTIONIST]), submitClaim);
router.get('/claims', authorize([Role.SUPER_ADMIN, Role.RECEPTIONIST]), getClaims);
router.put('/claims/:id/status', authorize([Role.SUPER_ADMIN]), updateClaimStatus);

export default router;
