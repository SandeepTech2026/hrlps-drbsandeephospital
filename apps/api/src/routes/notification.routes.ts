import { Router } from 'express';
import {
  listTemplates,
  createTemplate,
  updateTemplate,
  deactivateTemplate,
  reactivateTemplate,
  listNotificationLogs,
} from '../controllers/notification.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/templates', requirePermission('notification:read'), listTemplates);
router.post('/templates', requirePermission('notification:manage'), createTemplate);
router.put('/templates/:id', requirePermission('notification:manage'), updateTemplate);
router.post('/templates/:id/deactivate', requirePermission('notification:manage'), deactivateTemplate);
router.post('/templates/:id/reactivate', requirePermission('notification:manage'), reactivateTemplate);

router.get('/logs', requirePermission('notification:read'), listNotificationLogs);

export default router;
