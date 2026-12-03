import { Router } from 'express';
import {
  listAppointments,
  createAppointment,
  updateAppointment,
  updateAppointmentStatus,
} from '../controllers/appointment.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate);

router.get('/', requirePermission('appointment:read'), listAppointments);
router.post('/', requirePermission('appointment:create'), createAppointment);
router.put('/:id', requirePermission('appointment:update'), updateAppointment);
router.put('/:id/status', requirePermission('appointment:update'), updateAppointmentStatus);

export default router;
