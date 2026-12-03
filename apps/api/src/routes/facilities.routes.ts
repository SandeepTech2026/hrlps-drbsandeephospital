import { Router } from 'express';
import { createRoom, getRooms, createBed, getBeds } from '../controllers/facilities.controller';
import { authenticate, authorize } from '../middlewares/auth.middleware';
import { Role } from '@prisma/client';

const router = Router();
router.use(authenticate);

router.post('/rooms', authorize([Role.SUPER_ADMIN]), createRoom);
router.get('/rooms', authorize([Role.DOCTOR, Role.RECEPTIONIST, Role.SUPER_ADMIN]), getRooms);

router.post('/beds', authorize([Role.SUPER_ADMIN]), createBed);
router.get('/beds', authorize([Role.DOCTOR, Role.RECEPTIONIST, Role.SUPER_ADMIN]), getBeds);

export default router;
