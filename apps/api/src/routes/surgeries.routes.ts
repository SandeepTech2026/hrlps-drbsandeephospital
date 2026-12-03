import { Router } from 'express';
import { scheduleSurgery, getSurgeries, updateSurgery, updateSurgeryStatus } from '../controllers/surgeries.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

const router = Router();
router.use(authenticate);

router.post('/', requirePermission('operation:manage'), scheduleSurgery);
router.get('/', requirePermission('operation:read'), getSurgeries);
router.put('/:id', requirePermission('operation:manage'), updateSurgery);
router.put('/:id/status', requirePermission('operation:manage'), updateSurgeryStatus);

export default router;
