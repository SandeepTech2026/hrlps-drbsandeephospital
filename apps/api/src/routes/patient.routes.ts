import { Router } from 'express';
import {
  registerPatient,
  searchPatients,
  getPatientById,
  listPatientsDirectory,
  updatePatient,
  deactivatePatient,
  reactivatePatient,
  exportPatientsCsv,
  checkDuplicatePatient,
  uploadPatientPhoto,
  uploadPatientPhotoMiddleware,
  getPatientPhoto,
} from '../controllers/patient.controller';
import { authenticate, requirePermission } from '../middlewares/auth.middleware';

const router = Router();

router.use(authenticate);

// Literal routes must be registered before the /:id param route below,
// otherwise Express would match them as an id value.
router.get('/directory', requirePermission('patient:read'), listPatientsDirectory);
router.get('/export', requirePermission('patient:read'), exportPatientsCsv);
router.get('/check-duplicate', requirePermission('patient:read'), checkDuplicatePatient);
router.post('/upload-photo', requirePermission('patient:create'), uploadPatientPhotoMiddleware, uploadPatientPhoto);
router.get('/photo/:fileName', requirePermission('patient:read'), getPatientPhoto);

router.post('/', requirePermission('patient:create'), registerPatient);
router.get('/', requirePermission('patient:read'), searchPatients); // legacy flat-array search, used by OP registration
router.get('/:id', requirePermission('patient:read'), getPatientById);
router.put('/:id', requirePermission('patient:update'), updatePatient);
router.post('/:id/deactivate', requirePermission('patient:delete'), deactivatePatient);
router.post('/:id/reactivate', requirePermission('patient:update'), reactivatePatient);

export default router;
