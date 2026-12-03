import { Router } from 'express';
import { listDepartments, listBranches } from '../controllers/lookup.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate);
router.get('/departments', requirePermission('department:read'), listDepartments);
router.get('/branches', requirePermission('branch:read'), listBranches);

export default router;
