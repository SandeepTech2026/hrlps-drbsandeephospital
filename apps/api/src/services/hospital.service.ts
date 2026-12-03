import { Prisma } from '@prisma/client';
import prisma from '../config/db';

/** The hospital details that appear on printed documents. */
export interface HospitalProfile {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  phone: string | null;
  email: string | null;
  registrationNumber: string | null;
  gstin: string | null;
  drugLicenceNumber: string | null;
  receiptNote: string | null;
  /** Fee for a new OP visit, in rupees. */
  opFee: Prisma.Decimal;
  /** Days after a paid visit during which a follow-up is free. */
  followUpDays: number;
}

export const HOSPITAL_PROFILE_SELECT = {
  id: true,
  name: true,
  address: true,
  city: true,
  state: true,
  pincode: true,
  phone: true,
  email: true,
  registrationNumber: true,
  gstin: true,
  drugLicenceNumber: true,
  receiptNote: true,
  opFee: true,
  followUpDays: true,
} as const;

/**
 * The hospital a document belongs to.
 *
 * `hospitalIds` are tried in order (for example: the visit's hospital, then
 * the signed-in user's hospital). Records created before every row carried a
 * hospital may have none; in that case, and only when the database holds
 * exactly one hospital, that hospital is used. With several hospitals and no
 * link the answer is null and the document prints without a letterhead
 * rather than with another hospital's name.
 */
export async function getHospitalProfile(...hospitalIds: Array<string | null | undefined>): Promise<HospitalProfile | null> {
  for (const id of hospitalIds) {
    if (!id) continue;
    const hospital = await prisma.hospital.findFirst({ where: { id, isDeleted: false }, select: HOSPITAL_PROFILE_SELECT });
    if (hospital) return hospital;
  }
  const hospitals = await prisma.hospital.findMany({ where: { isDeleted: false }, select: HOSPITAL_PROFILE_SELECT, take: 2 });
  return hospitals.length === 1 ? hospitals[0] : null;
}

/** "12 Main Road, Eluru, Andhra Pradesh - 534001", leaving out what is not filled in. */
export function hospitalAddressLine(hospital: Pick<HospitalProfile, 'address' | 'city' | 'state' | 'pincode'>): string {
  const place = [hospital.city, hospital.state].map((part) => part?.trim()).filter(Boolean).join(', ');
  const placeWithPin = [place, hospital.pincode?.trim()].filter(Boolean).join(' - ');
  return [hospital.address?.trim(), placeWithPin].filter(Boolean).join(', ');
}
