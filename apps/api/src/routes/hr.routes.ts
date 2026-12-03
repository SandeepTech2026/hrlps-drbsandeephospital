import { Router } from 'express';
import { markAttendance, getAttendance, processPayroll } from '../controllers/hr.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { Role } from '@prisma/client';

const router = Router();
router.use(authenticate);

router.post('/attendance', authorize([Role.SUPER_ADMIN, Role.RECEPTIONIST]), markAttendance);
router.get('/attendance', authorize([Role.SUPER_ADMIN]), getAttendance);
router.post('/payroll', authorize([Role.SUPER_ADMIN]), processPayroll);

export default router;
