import { Router } from 'express';
import { listBranches, createBranch, updateBranch, deactivateBranch, reactivateBranch } from '../controllers/branch.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('branch:read'), listBranches);
router.post('/', requirePermission('branch:manage'), createBranch);
router.put('/:id', requirePermission('branch:manage'), updateBranch);
router.post('/:id/deactivate', requirePermission('branch:manage'), deactivateBranch);
router.post('/:id/reactivate', requirePermission('branch:manage'), reactivateBranch);

export default router;
