import { Router } from 'express';
import { billProcedure, getProcedureBills } from '../controllers/procedures.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { Role } from '@prisma/client';

const router = Router();
router.use(authenticate);

router.post('/bill', authorize([Role.DOCTOR, Role.RECEPTIONIST]), billProcedure);
router.get('/bills', authorize([Role.SUPER_ADMIN, Role.DOCTOR, Role.RECEPTIONIST]), getProcedureBills);

export default router;
