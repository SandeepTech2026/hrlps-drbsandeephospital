import { Router } from 'express';
import {
  listStaff,
  getStaff,
  createStaff,
  updateStaff,
  deactivateStaff,
  reactivateStaff,
  resetStaffPassword,
} from '../controllers/staff.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('staff:read'), listStaff);
router.get('/:id', requirePermission('staff:read'), getStaff);
router.post('/', requirePermission('staff:create'), createStaff);
router.put('/:id', requirePermission('staff:update'), updateStaff);
router.post('/:id/deactivate', requirePermission('staff:delete'), deactivateStaff);
router.post('/:id/reactivate', requirePermission('staff:update'), reactivateStaff);
router.post('/:id/reset-password', requirePermission('staff:update'), resetStaffPassword);

export default router;
