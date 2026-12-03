import { Router } from 'express';
import {
  addService,
  getServices,
  updateServicePrice,
  updateService,
  deactivateService,
  reactivateService,
} from '../controllers/services.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('service:read'), getServices);
router.post('/', requirePermission('service:create'), addService);
router.put('/:id/price', requirePermission('service:update'), updateServicePrice); // legacy narrow update, kept for compatibility
router.put('/:id', requirePermission('service:update'), updateService);
router.post('/:id/deactivate', requirePermission('service:delete'), deactivateService);
router.post('/:id/reactivate', requirePermission('service:update'), reactivateService);

export default router;
