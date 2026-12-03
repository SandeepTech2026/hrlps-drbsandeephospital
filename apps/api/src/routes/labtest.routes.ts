import { Router } from 'express';
import {
  listLabTests,
  createLabTest,
  updateLabTest,
  deactivateLabTest,
  reactivateLabTest,
} from '../controllers/labtest.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('labtest:read'), listLabTests);
router.post('/', requirePermission('labtest:create'), createLabTest);
router.put('/:id', requirePermission('labtest:update'), updateLabTest);
router.post('/:id/deactivate', requirePermission('labtest:delete'), deactivateLabTest);
router.post('/:id/reactivate', requirePermission('labtest:update'), reactivateLabTest);

export default router;
