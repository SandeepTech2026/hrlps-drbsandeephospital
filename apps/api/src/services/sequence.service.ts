import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

/**
 * Document numbers (patient codes, OP numbers, bill numbers).
 * -----------------------------------------------------------------------------
 * Each hospital has one counter per kind of document and period, kept in the
 * DocumentSequence table. A number is taken inside the same transaction that
 * creates the document:
 *
 *  - two desks working at the same moment can never get the same number,
 *    because the counter row is locked until the first transaction finishes;
 *  - a failed transaction gives its number back, so numbers have no gaps. A
 *    missing number in a day's bills therefore means a bill really is
 *    missing, which is what the owner's checks rely on.
 *
 * The first time a counter is used it starts after the highest number already
 * present in the table, so a database with older documents carries on from
 * where it was.
 */

export type SequenceKey = 'PATIENT' | 'OP_VISIT' | 'PHARMACY_BILL' | 'LAB_BILL' | 'APPOINTMENT' | 'PURCHASE';

interface Existing {
  /** Table and column that hold the numbers already issued. */
  table: 'Patient' | 'OpVisit' | 'MedicineBill' | 'LabBill' | 'Appointment' | 'Purchase';
  column: 'patientCode' | 'opNumber' | 'billNumber' | 'appointmentNumber' | 'purchaseNumber';
  /** Text in front of the running number, e.g. "OP-20261130-". */
  prefix: string;
  /** False for the few tables that do not carry a hospital column yet. */
  perHospital?: boolean;
}

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Highest running number already used with this prefix, or 0. */
async function highestIssued(tx: Tx, hospitalId: string, existing: Existing): Promise<number> {
  const column = Prisma.raw(`"${existing.column}"`);
  const table = Prisma.raw(`"${existing.table}"`);
  const pattern = `^${escapeRegex(existing.prefix)}[0-9]{1,9}$`;
  const hospitalFilter = existing.perHospital === false ? Prisma.empty : Prisma.sql`AND "hospitalId" = ${hospitalId}`;
  // The start position is written into the query as a number: sent as a
  // parameter it would be read as text, and SUBSTRING(text FROM text) is a
  // pattern match, not a position.
  const start = Prisma.raw(String(existing.prefix.length + 1));
  const rows = await tx.$queryRaw<Array<{ max: number | null }>>(Prisma.sql`
    SELECT MAX(CAST(SUBSTRING(${column} FROM ${start}) AS INTEGER)) AS max
    FROM ${table}
    WHERE ${column} ~ ${pattern} ${hospitalFilter}
  `);
  return Number(rows[0]?.max ?? 0);
}

/**
 * The next running number for a hospital's document series. Must be called
 * with the transaction client that also creates the document.
 *
 * `period` separates series that restart: the day for OP visits and bills
 * ("20261130"), the year for appointments ("2026"), empty for patient codes.
 */
export async function nextNumber(tx: Tx, hospitalId: string, key: SequenceKey, period: string, existing: Existing): Promise<number> {
  const bumped = await tx.$queryRaw<Array<{ lastValue: number }>>(Prisma.sql`
    UPDATE "DocumentSequence" SET "lastValue" = "lastValue" + 1, "updatedAt" = NOW()
    WHERE "hospitalId" = ${hospitalId} AND "key" = ${key} AND "period" = ${period}
    RETURNING "lastValue"
  `);
  if (bumped.length > 0) return Number(bumped[0].lastValue);

  // First use of this series: start after whatever was issued before the
  // counter existed. If another desk creates the counter at the same moment,
  // the conflict branch simply takes the number after theirs.
  const start = (await highestIssued(tx, hospitalId, existing)) + 1;
  const created = await tx.$queryRaw<Array<{ lastValue: number }>>(Prisma.sql`
    INSERT INTO "DocumentSequence" ("id", "hospitalId", "key", "period", "lastValue", "updatedAt")
    VALUES (${randomUUID()}, ${hospitalId}, ${key}, ${period}, ${start}, NOW())
    ON CONFLICT ("hospitalId", "key", "period")
    DO UPDATE SET "lastValue" = "DocumentSequence"."lastValue" + 1, "updatedAt" = NOW()
    RETURNING "lastValue"
  `);
  return Number(created[0].lastValue);
}

const pad = (value: number, width: number) => String(value).padStart(width, '0');

/** PAT-000123. One series per hospital that never restarts. */
export async function nextPatientCode(tx: Tx, hospitalId: string): Promise<string> {
  const prefix = 'PAT-';
  const n = await nextNumber(tx, hospitalId, 'PATIENT', '', { table: 'Patient', column: 'patientCode', prefix });
  return `${prefix}${pad(n, 6)}`;
}

/**
 * The day's running number for an OP visit. The OP number, the receipt number
 * and the token all use it, so the token on the printed receipt is always
 * the token on the queue display. `day` is the India calendar day, YYYYMMDD.
 */
export async function nextOpVisitNumbers(tx: Tx, hospitalId: string, day: string) {
  const prefix = `OP-${day}-`;
  const n = await nextNumber(tx, hospitalId, 'OP_VISIT', day, { table: 'OpVisit', column: 'opNumber', prefix });
  const seq = pad(n, 3);
  return { sequence: n, opNumber: `${prefix}${seq}`, receiptNumber: `RCPT-${day}-${seq}`, tokenNumber: `T-${seq}` };
}

/** PHRM-20261130-001. Restarts each India calendar day. */
export async function nextPharmacyBillNumber(tx: Tx, hospitalId: string, day: string): Promise<string> {
  const prefix = `PHRM-${day}-`;
  const n = await nextNumber(tx, hospitalId, 'PHARMACY_BILL', day, { table: 'MedicineBill', column: 'billNumber', prefix });
  return `${prefix}${pad(n, 3)}`;
}

/** LAB-20261130-001. Restarts each India calendar day. */
export async function nextLabBillNumber(tx: Tx, hospitalId: string, day: string): Promise<string> {
  const prefix = `LAB-${day}-`;
  const n = await nextNumber(tx, hospitalId, 'LAB_BILL', day, { table: 'LabBill', column: 'billNumber', prefix });
  return `${prefix}${pad(n, 3)}`;
}

/** APT-202600012. Restarts each year. */
export async function nextAppointmentNumber(tx: Tx, hospitalId: string, year: string): Promise<string> {
  const prefix = `APT-${year}`;
  const n = await nextNumber(tx, hospitalId, 'APPOINTMENT', year, { table: 'Appointment', column: 'appointmentNumber', prefix });
  return `${prefix}${pad(n, 5)}`;
}

/** PUR-202600012. Restarts each year. */
export async function nextPurchaseNumber(tx: Tx, hospitalId: string, year: string): Promise<string> {
  const prefix = `PUR-${year}`;
  const n = await nextNumber(tx, hospitalId, 'PURCHASE', year, { table: 'Purchase', column: 'purchaseNumber', prefix, perHospital: false });
  return `${prefix}${pad(n, 5)}`;
}
