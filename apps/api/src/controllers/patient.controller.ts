import { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import prisma from '../config/db';
import { Prisma } from '@prisma/client';
import { logAudit } from '../services/audit.service';
import { nextPatientCode } from '../services/sequence.service';

// Optional registration-form fields beyond the original required set — kept as
// a named list so registerPatient/updatePatient stay in sync with the schema.
const OPTIONAL_PATIENT_FIELDS = [
  'middleName', 'photoUrl', 'bloodGroup', 'alternateMobile', 'email', 'occupation',
  'maritalStatus', 'city', 'state', 'pincode', 'emergencyRelation', 'aadhaar',
  'nationalId', 'insuranceProvider', 'insurancePolicyNumber', 'existingDiseases',
  'allergies', 'preferredLanguage', 'notes', 'branchId',
] as const;

function pickOptionalFields(body: Record<string, unknown>) {
  const data: Record<string, unknown> = {};
  for (const key of OPTIONAL_PATIENT_FIELDS) {
    if (body[key] !== undefined) data[key] = body[key] || null;
  }
  return data;
}

// The saved file extension comes from this allowlist, never from the uploaded
// file's own name: files in /uploads are served back to browsers, so a file
// saved as .html or .svg could run script in a staff member's session.
const PHOTO_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const photoStorage = multer.diskStorage({
  destination: path.join(__dirname, '../../uploads'),
  filename: (_req, file, cb) => {
    const ext = PHOTO_EXTENSIONS[file.mimetype];
    cb(null, `patient-photo-${Date.now()}-${crypto.randomBytes(12).toString('hex')}${ext}`);
  },
});

export const uploadPatientPhotoMiddleware = multer({
  storage: photoStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (_req, file, cb) => {
    if (!PHOTO_EXTENSIONS[file.mimetype]) {
      cb(new Error('Only JPEG, PNG or WebP photos are allowed'));
      return;
    }
    cb(null, true);
  },
}).single('photo');

export const uploadPatientPhoto = async (req: Request, res: Response) => {
  if (!req.file) {
    res.status(400).json({ error: 'No photo uploaded' });
    return;
  }
  res.status(201).json({ photoUrl: `/uploads/${req.file.filename}` });
};

/**
 * Advisory duplicate-detection pre-check — reception decides whether to
 * continue with a new registration or open the matched existing patient.
 * Never blocks POST /api/patients itself, matching the advisory-only pattern
 * searchPatients already uses.
 */
export const checkDuplicatePatient = async (req: Request, res: Response) => {
  try {
    const { mobile, aadhaar, firstName, lastName, dateOfBirth } = req.query;

    const or: Prisma.PatientWhereInput[] = [];
    if (typeof mobile === 'string' && mobile.trim()) or.push({ mobile: mobile.trim() });
    if (typeof aadhaar === 'string' && aadhaar.trim()) or.push({ aadhaar: aadhaar.trim() });
    if (
      typeof firstName === 'string' && firstName.trim() &&
      typeof lastName === 'string' && lastName.trim() &&
      typeof dateOfBirth === 'string' && dateOfBirth.trim()
    ) {
      const dob = new Date(dateOfBirth);
      if (!isNaN(dob.getTime())) {
        or.push({
          firstName: { equals: firstName.trim(), mode: 'insensitive' },
          lastName: { equals: lastName.trim(), mode: 'insensitive' },
          dateOfBirth: dob,
        });
      }
    }

    if (or.length === 0) {
      res.json({ matches: [] });
      return;
    }

    const matches = await prisma.patient.findMany({
      where: { isDeleted: false, hospitalId: req.user!.hospitalId, OR: or },
      take: 5,
      select: {
        id: true, patientCode: true, firstName: true, lastName: true,
        gender: true, dateOfBirth: true, mobile: true, aadhaar: true, photoUrl: true,
      },
    });

    res.json({ matches });
  } catch (error) {
    console.error('[patient.checkDuplicate] error', error);
    res.status(500).json({ error: 'Failed to check for duplicate patients' });
  }
};

/**
 * A patient photo, for signed-in staff with permission to read patients.
 * Only names this controller itself gives to uploaded photos are accepted, so
 * the route can never be used to read any other file.
 */
export const getPatientPhoto = async (req: Request, res: Response) => {
  const fileName = String(req.params.fileName);
  if (!/^patient-photo-[0-9]+-[0-9a-f]+\.[a-z0-9]{1,5}$/i.test(fileName)) {
    res.status(404).json({ error: 'Photo not found' });
    return;
  }
  // The photo must belong to a patient of the caller's hospital.
  const owner = await prisma.patient.findFirst({
    where: { hospitalId: req.user!.hospitalId, photoUrl: { endsWith: `/${fileName}` } },
    select: { id: true },
  });
  const filePath = path.join(__dirname, '../../uploads', fileName);
  // A photo just uploaded for a patient who is still being registered has no
  // patient yet; it is shown only while it is fresh.
  const fresh = Date.now() - Number(/^patient-photo-([0-9]+)-/.exec(fileName)![1]) < 60 * 60 * 1000;
  if ((!owner && !fresh) || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Photo not found' });
    return;
  }
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(filePath);
};

export const registerPatient = async (req: Request, res: Response) => {
  try {
    const { firstName, lastName, gender, dateOfBirth, mobile, address, emergencyContact } = req.body;

    // The patient code is taken inside the same transaction that creates the
    // patient, so two desks can never be given the same code.
    const hospitalId = req.user!.hospitalId;
    const newPatient = await prisma.$transaction(async (tx) => {
      const patientCode = await nextPatientCode(tx, hospitalId);
      return tx.patient.create({
        data: {
          hospitalId,
          patientCode,
          firstName,
          lastName,
          gender,
          dateOfBirth: new Date(dateOfBirth),
          mobile,
          address,
          emergencyContact,
          ...pickOptionalFields(req.body),
        }
      });
    });

    await logAudit(
      req.user!.userId,
      'REGISTER_PATIENT',
      'PATIENT_MANAGEMENT',
      null,
      { id: newPatient.id, patientCode: newPatient.patientCode },
      req.ip as string,
      req.headers['user-agent']
    );

    res.status(201).json(newPatient);
  } catch (error) {
    console.error('[patient.register] error', error);
    res.status(500).json({ error: 'Failed to register patient' });
  }
};

export const searchPatients = async (req: Request, res: Response) => {
  try {
    const { query } = req.query;
    
    if (!query) {
      const patients = await prisma.patient.findMany({ where: { hospitalId: req.user!.hospitalId }, take: 50, orderBy: { createdAt: 'desc' } });
      res.json(patients);
      return;
    }

    const searchQuery = String(query);
    const patients = await prisma.patient.findMany({
      where: {
        hospitalId: req.user!.hospitalId,
        OR: [
          { patientCode: { contains: searchQuery, mode: 'insensitive' } },
          { firstName: { contains: searchQuery, mode: 'insensitive' } },
          { lastName: { contains: searchQuery, mode: 'insensitive' } },
          { mobile: { contains: searchQuery } }
        ]
      },
      take: 20
    });

    res.json(patients);
  } catch (error) {
    res.status(500).json({ error: 'Failed to search patients' });
  }
};

export const getPatientById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const patient = await prisma.patient.findUnique({
      where: { id: id as string },
      include: {
        branch: { select: { id: true, name: true } },
        opVisits: { orderBy: { visitDate: 'desc' }, take: 20 },
        consultations: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: { doctor: { select: { username: true, fullName: true } } },
        },
        prescriptions: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: { items: true },
        },
        labOrders: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: { service: { select: { name: true } } },
        },
        labBills: { orderBy: { createdAt: 'desc' }, take: 20 },
        medicineBills: { orderBy: { createdAt: 'desc' }, take: 20 },
        procedureBills: { orderBy: { createdAt: 'desc' }, take: 20, include: { procedure: { select: { name: true } } } },
        admissions: {
          orderBy: { admissionDate: 'desc' },
          take: 20,
          include: { 
            bed: { include: { room: true } },
            dischargeBill: true
          },
        },
        surgeries: { orderBy: { scheduledDate: 'desc' }, take: 20 },
        admissionRecommendations: { orderBy: { createdAt: 'desc' }, take: 20 },
        appointments: {
          orderBy: { scheduledAt: 'desc' },
          take: 20,
          include: {
            doctor: { select: { username: true, fullName: true } },
            department: { select: { name: true } },
          },
        },
      },
    });

    if (!patient) {
      res.status(404).json({ error: 'Patient not found' });
      return;
    }

    res.json(patient);
  } catch (error) {
    console.error('[patient.getById] error', error);
    res.status(500).json({ error: 'Failed to fetch patient' });
  }
};

/* -------------------------------------------------------------------------- */
/* Super Admin directory: search, filter, paginate, edit, archive, export     */
/* -------------------------------------------------------------------------- */

function buildDirectoryWhere(query: Request['query']): Prisma.PatientWhereInput {
  const { search, gender, branchId, status = 'active' } = query;
  const where: Prisma.PatientWhereInput = {};

  if (status === 'active') where.isDeleted = false;
  else if (status === 'inactive') where.isDeleted = true;
  // status === 'all' -> no filter

  if (typeof gender === 'string' && gender) where.gender = gender;
  if (typeof branchId === 'string' && branchId) where.branchId = branchId;

  if (typeof search === 'string' && search.trim()) {
    const q = search.trim();
    where.OR = [
      { patientCode: { contains: q, mode: 'insensitive' } },
      { firstName: { contains: q, mode: 'insensitive' } },
      { lastName: { contains: q, mode: 'insensitive' } },
      { mobile: { contains: q } },
    ];
  }

  return where;
}

const DIRECTORY_SELECT = {
  id: true,
  patientCode: true,
  firstName: true,
  lastName: true,
  gender: true,
  dateOfBirth: true,
  mobile: true,
  address: true,
  emergencyContact: true,
  branchId: true,
  isDeleted: true,
  createdAt: true,
  branch: { select: { id: true, name: true } },
} satisfies Prisma.PatientSelect;

export const listPatientsDirectory = async (req: Request, res: Response) => {
  try {
    const where = buildDirectoryWhere(req.query);
    const { page = '1', pageSize = '20' } = req.query;

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const sizeNum = Math.min(100, Math.max(1, parseInt(String(pageSize), 10) || 20));

    const [data, total] = await Promise.all([
      prisma.patient.findMany({
        where,
        select: DIRECTORY_SELECT,
        orderBy: { createdAt: 'desc' },
        skip: (pageNum - 1) * sizeNum,
        take: sizeNum,
      }),
      prisma.patient.count({ where }),
    ]);

    res.json({ data, total, page: pageNum, pageSize: sizeNum });
  } catch (error) {
    console.error('[patient.directory] error', error);
    res.status(500).json({ error: 'Failed to load patients' });
  }
};

export const updatePatient = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.patient.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Patient not found' });
      return;
    }

    const { firstName, lastName, gender, dateOfBirth, mobile, address, emergencyContact } = req.body;

    const updated = await prisma.patient.update({
      where: { id },
      data: {
        ...(firstName !== undefined && { firstName }),
        ...(lastName !== undefined && { lastName }),
        ...(gender !== undefined && { gender }),
        ...(dateOfBirth !== undefined && { dateOfBirth: new Date(dateOfBirth) }),
        ...(mobile !== undefined && { mobile }),
        ...(address !== undefined && { address }),
        ...(emergencyContact !== undefined && { emergencyContact: emergencyContact || null }),
        ...pickOptionalFields(req.body),
      },
      select: DIRECTORY_SELECT,
    });

    await logAudit(req.user!.userId, 'UPDATE_PATIENT', 'PATIENT_MANAGEMENT', existing, updated, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[patient.update] error', error);
    res.status(500).json({ error: 'Failed to update patient' });
  }
};

export const deactivatePatient = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.patient.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Patient not found' });
      return;
    }

    const updated = await prisma.patient.update({
      where: { id },
      data: { isDeleted: true },
      select: DIRECTORY_SELECT,
    });

    await logAudit(req.user!.userId, 'DEACTIVATE_PATIENT', 'PATIENT_MANAGEMENT', { isDeleted: false }, { isDeleted: true }, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[patient.deactivate] error', error);
    res.status(500).json({ error: 'Failed to deactivate patient' });
  }
};

export const reactivatePatient = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.patient.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Patient not found' });
      return;
    }

    const updated = await prisma.patient.update({
      where: { id },
      data: { isDeleted: false },
      select: DIRECTORY_SELECT,
    });

    await logAudit(req.user!.userId, 'REACTIVATE_PATIENT', 'PATIENT_MANAGEMENT', { isDeleted: true }, { isDeleted: false }, req.ip);

    res.json(updated);
  } catch (error) {
    console.error('[patient.reactivate] error', error);
    res.status(500).json({ error: 'Failed to reactivate patient' });
  }
};

const csvEscape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export const exportPatientsCsv = async (req: Request, res: Response) => {
  try {
    const where = buildDirectoryWhere(req.query);

    const patients = await prisma.patient.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 5000, // safety cap for a single export
      select: {
        patientCode: true,
        firstName: true,
        lastName: true,
        gender: true,
        dateOfBirth: true,
        mobile: true,
        address: true,
        emergencyContact: true,
        isDeleted: true,
        createdAt: true,
        branch: { select: { name: true } },
      },
    });

    const header = [
      'Patient Code',
      'First Name',
      'Last Name',
      'Gender',
      'Date of Birth',
      'Mobile',
      'Address',
      'Emergency Contact',
      'Branch',
      'Status',
      'Registered On',
    ];

    const rows = patients.map((p) =>
      [
        p.patientCode,
        p.firstName,
        p.lastName,
        p.gender,
        p.dateOfBirth.toISOString().slice(0, 10),
        p.mobile,
        p.address,
        p.emergencyContact ?? '',
        p.branch?.name ?? '',
        p.isDeleted ? 'Inactive' : 'Active',
        p.createdAt.toISOString().slice(0, 10),
      ]
        .map(csvEscape)
        .join(',')
    );

    const csv = [header.map(csvEscape).join(','), ...rows].join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="patients-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv);
  } catch (error) {
    console.error('[patient.export] error', error);
    res.status(500).json({ error: 'Failed to export patients' });
  }
};
