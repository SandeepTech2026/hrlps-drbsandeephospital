import { Router } from 'express';
import {
  listDepartments,
  createDepartment,
  updateDepartment,
  deactivateDepartment,
  reactivateDepartment,
} from '../controllers/department.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('department:read'), listDepartments);
router.post('/', requirePermission('department:manage'), createDepartment);
router.put('/:id', requirePermission('department:manage'), updateDepartment);
router.post('/:id/deactivate', requirePermission('department:manage'), deactivateDepartment);
router.post('/:id/reactivate', requirePermission('department:manage'), reactivateDepartment);

export default router;
