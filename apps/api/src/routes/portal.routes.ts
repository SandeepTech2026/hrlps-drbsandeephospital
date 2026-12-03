import { Router } from 'express';
import { requestOtp, verifyOtp, getPatientHistory } from '../controllers/portal.controller';
import { authenticatePatient, requirePortalEnabled } from '../middlewares/auth.middleware';
import { otpRateLimit } from '../middlewares/rate-limit.middleware';

const router = Router();

// The whole portal is off unless PORTAL_ENABLED=true on a non-production
// server (see config/env.ts). It is rebuilt with real one-time passwords
// before it is offered to patients.
router.use(requirePortalEnabled);

// Public routes for Patient Portal Login
router.post('/request-otp', otpRateLimit, requestOtp);
router.post('/verify-otp', otpRateLimit, verifyOtp);

// Protected routes (requires a PATIENT portal token, never a staff token)
router.get('/history', authenticatePatient, getPatientHistory);

export default router;
