import { Router } from 'express';
import { listAuditLogs, getAuditFacets, exportAuditLogsCsv } from '../controllers/audit.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate);

// Literal routes registered before any future /:id route would go here.
router.get('/facets', requirePermission('audit:read'), getAuditFacets);
router.get('/export', requirePermission('audit:read'), exportAuditLogsCsv);
router.get('/', requirePermission('audit:read'), listAuditLogs);

export default router;
