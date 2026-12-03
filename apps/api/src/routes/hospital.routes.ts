import { Router } from 'express';
import { getHospital, updateHospital } from '../controllers/hospital.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate);

// Read: every signed-in member of staff (the details are printed on every
// receipt, prescription and bill). Change: the owner only.
router.get('/', getHospital);
router.put('/', requirePermission('hospital:manage'), updateHospital);

export default router;
