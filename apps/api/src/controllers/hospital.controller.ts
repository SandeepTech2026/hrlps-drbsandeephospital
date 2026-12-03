import { Request, Response } from 'express';
import prisma from '../config/db';
import { Prisma } from '@prisma/client';
import { logAudit } from '../services/audit.service';
import { getHospitalProfile, HOSPITAL_PROFILE_SELECT, HospitalProfile } from '../services/hospital.service';
import { roundMoney } from '../utils/validation';
import { num } from '../utils/money';

/**
 * The hospital's own details: name, address, phone and registration numbers.
 *
 * Every signed-in member of staff may read them, because every desk prints
 * documents that carry them. Only the owner (or a role the owner has granted
 * `hospital:manage`) may change them, and every change is written to the
 * audit log with the old and new values.
 */

type EditableField = Exclude<keyof HospitalProfile, 'id' | 'opFee' | 'followUpDays'>;

interface FieldRule {
  label: string;
  max: number;
  required?: boolean;
  /** Returns the cleaned value, or null when the text is not acceptable. */
  clean?: (value: string) => string | null;
  hint?: string;
}

const FIELD_RULES: Record<EditableField, FieldRule> = {
  name: { label: 'Hospital name', max: 120, required: true },
  address: { label: 'Address', max: 200 },
  city: { label: 'City', max: 60 },
  state: { label: 'State', max: 60 },
  pincode: {
    label: 'PIN code',
    max: 6,
    clean: (value) => (/^[1-9][0-9]{5}$/.test(value) ? value : null),
    hint: 'six digits',
  },
  phone: {
    label: 'Phone',
    max: 60,
    clean: (value) => (/^[0-9+()\-\s,/]{6,}$/.test(value) ? value : null),
    hint: 'digits only; separate two numbers with a comma',
  },
  email: {
    label: 'Email',
    max: 120,
    clean: (value) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value.toLowerCase() : null),
    hint: 'for example info@hospital.in',
  },
  registrationNumber: { label: 'Hospital registration number', max: 60 },
  gstin: {
    label: 'GSTIN',
    max: 15,
    clean: (value) => {
      const gstin = value.toUpperCase().replace(/\s+/g, '');
      return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(gstin) ? gstin : null;
    },
    hint: '15 characters, for example 37ABCDE1234F1Z5',
  },
  drugLicenceNumber: { label: 'Drug licence number', max: 120 },
  receiptNote: { label: 'Note printed at the foot of receipts and bills', max: 200 },
};

const EDITABLE_FIELDS = Object.keys(FIELD_RULES) as EditableField[];

const MAX_OP_FEE = 100000;
const MAX_FOLLOW_UP_DAYS = 365;

export const getHospital = async (req: Request, res: Response) => {
  try {
    const hospital = await getHospitalProfile(req.user!.hospitalId);
    if (!hospital) {
      res.status(404).json({ error: 'No hospital is set up for this account.', code: 'HOSPITAL_NOT_FOUND' });
      return;
    }
    res.json(hospital);
  } catch (error) {
    console.error('[hospital.get] error', error);
    res.status(500).json({ error: 'Failed to load the hospital details' });
  }
};

export const updateHospital = async (req: Request, res: Response) => {
  try {
    const current = await getHospitalProfile(req.user!.hospitalId);
    if (!current) {
      res.status(404).json({ error: 'No hospital is set up for this account.', code: 'HOSPITAL_NOT_FOUND' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const changes: Partial<Record<EditableField, string | null>> = {};

    for (const field of EDITABLE_FIELDS) {
      if (!(field in body)) continue;
      const rule = FIELD_RULES[field];
      const raw = body[field];

      if (raw !== null && typeof raw !== 'string') {
        res.status(400).json({ error: `${rule.label} must be text.`, field });
        return;
      }
      const text = (raw ?? '').replace(/\s+/g, ' ').trim();

      if (!text) {
        if (rule.required) {
          res.status(400).json({ error: `${rule.label} is required.`, field });
          return;
        }
        changes[field] = null;
        continue;
      }
      if (text.length > rule.max && !rule.clean) {
        res.status(400).json({ error: `${rule.label} can be at most ${rule.max} characters.`, field });
        return;
      }
      const cleaned = rule.clean ? rule.clean(text) : text;
      if (cleaned === null || cleaned.length > rule.max) {
        res.status(400).json({ error: `${rule.label} is not valid${rule.hint ? ` (${rule.hint})` : ''}.`, field });
        return;
      }
      changes[field] = cleaned;
    }

    // The fee and the follow-up period are numbers, checked on their own.
    let newFee: number | undefined;
    let newDays: number | undefined;
    if ('opFee' in body) {
      const fee = body.opFee;
      if (typeof fee !== 'number' || !Number.isFinite(fee) || fee < 0 || fee > MAX_OP_FEE || roundMoney(fee) !== fee) {
        res.status(400).json({ error: `OP fee must be an amount in rupees from 0 to ${MAX_OP_FEE}, with at most two decimal places.`, field: 'opFee' });
        return;
      }
      newFee = fee;
    }
    if ('followUpDays' in body) {
      const days = body.followUpDays;
      if (typeof days !== 'number' || !Number.isInteger(days) || days < 0 || days > MAX_FOLLOW_UP_DAYS) {
        res.status(400).json({ error: `Free follow-up period must be a whole number of days from 0 to ${MAX_FOLLOW_UP_DAYS}.`, field: 'followUpDays' });
        return;
      }
      newDays = days;
    }

    // Keep only what is really different, so the audit log shows the change
    // and nothing else.
    const before: Record<string, string | number | null> = {};
    const after: Record<string, string | number | null> = {};
    if (newFee !== undefined && newFee !== num(current.opFee)) {
      before.opFee = num(current.opFee);
      after.opFee = newFee;
    }
    if (newDays !== undefined && newDays !== current.followUpDays) {
      before.followUpDays = current.followUpDays;
      after.followUpDays = newDays;
    }
    for (const field of EDITABLE_FIELDS) {
      if (!(field in changes)) continue;
      const next = changes[field] ?? null;
      if ((current[field] ?? null) === next) continue;
      before[field] = current[field] ?? null;
      after[field] = next;
    }

    if (Object.keys(after).length === 0) {
      res.json(current);
      return;
    }

    const updated = await prisma.hospital.update({
      where: { id: current.id },
      // `name` is never null here: the rule above refuses an empty name.
      data: after as Prisma.HospitalUpdateInput,
      select: HOSPITAL_PROFILE_SELECT,
    });

    // A change to what patients are charged is logged under its own name so
    // the owner can find it at once.
    const feeChanged = 'opFee' in after || 'followUpDays' in after;
    await logAudit(req.user!.userId, feeChanged ? 'UPDATE_OP_FEE_SETTINGS' : 'UPDATE_HOSPITAL_DETAILS', 'SETTINGS', before, after, req.ip, req.headers['user-agent']);

    res.json(updated);
  } catch (error) {
    console.error('[hospital.update] error', error);
    res.status(500).json({ error: 'Failed to save the hospital details' });
  }
};
