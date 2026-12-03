import { Router } from 'express';
import { listQueue, skipQueueEntry } from '../controllers/queue.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate);
router.get('/', requirePermission('queue:read'), listQueue);
router.post('/:id/skip', requirePermission('queue:update'), skipQueueEntry);

export default router;
