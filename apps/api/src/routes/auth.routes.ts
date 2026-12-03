import { Router } from 'express';
import {
  login,
  refresh,
  logout,
  me,
  updateMyName,
  createUser,
  requestPasswordReset,
  resetPassword,
} from '../controllers/auth.controller';
import { authenticate, authorize, requirePermission } from '../middlewares/auth.middleware';
import { loginRateLimit, passwordResetRateLimit } from '../middlewares/rate-limit.middleware';

const router = Router();

router.post('/login', loginRateLimit, login);
router.post('/refresh', refresh);
router.post('/logout', logout);

// Current session identity + effective permissions
router.get('/me', authenticate, me);

// The owner's own display name (staff names are set on the Staff screen).
router.put('/me/name', authenticate, authorize(['SUPER_ADMIN']), updateMyName);

// Creating users requires the user:create permission (SUPER_ADMIN via wildcard)
router.post('/users', authenticate, requirePermission('user:create'), createUser);

router.post('/request-password-reset', passwordResetRateLimit, requestPasswordReset);
router.post('/reset-password', passwordResetRateLimit, resetPassword);

export default router;
