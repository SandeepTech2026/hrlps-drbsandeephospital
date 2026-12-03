import { Router } from 'express';
import {
  addSupplier,
  getSuppliers,
  addPurchase,
  adjustStock,
  addMedicine,
  getMedicines,
  listMedicinesDirectory,
  updateMedicine,
  updateMedicinePrice,
  deactivateMedicine,
  reactivateMedicine,
} from '../controllers/inventory.controller';
import { authenticate, authorize, requirePermission } from '../middlewares/auth.middleware';
import { Role } from '@prisma/client';

const router = Router();
router.use(authenticate);

// Medicines (Phase 1) — literal /medicines/directory must be registered
// before /medicines/:id so Express doesn't match "directory" as an id.
router.get('/medicines/directory', requirePermission('medicine:read'), listMedicinesDirectory);
router.post('/medicines', requirePermission('medicine:create'), addMedicine);
router.get('/medicines', requirePermission('medicine:read'), getMedicines);
router.put('/medicines/:id/price', requirePermission('pricing:manage'), updateMedicinePrice); // price changes are owner-controlled
router.put('/medicines/:id', requirePermission('medicine:update'), updateMedicine);
router.post('/medicines/:id/deactivate', requirePermission('medicine:delete'), deactivateMedicine);
router.post('/medicines/:id/reactivate', requirePermission('medicine:update'), reactivateMedicine);

// Suppliers (unchanged — out of scope for this increment)
router.post('/suppliers', authorize([Role.SUPER_ADMIN, Role.PHARMACIST]), addSupplier);
router.get('/suppliers', authorize([Role.SUPER_ADMIN, Role.PHARMACIST]), getSuppliers);

// Purchases (unchanged — out of scope for this increment)
router.post('/purchases', authorize([Role.SUPER_ADMIN, Role.PHARMACIST]), addPurchase);

// Adjustments (unchanged — out of scope for this increment)
router.post('/adjust', authorize([Role.SUPER_ADMIN]), adjustStock);

export default router;
