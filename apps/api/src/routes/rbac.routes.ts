import { Router } from 'express';
import { listPermissionCatalog, getRoleMatrix, updateRolePermissions } from '../controllers/rbac.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/permissions', requirePermission('permission:read'), listPermissionCatalog);
router.get('/matrix', requirePermission('role:read'), getRoleMatrix);
router.put('/roles/:role', requirePermission('role:manage'), updateRolePermissions);

export default router;
