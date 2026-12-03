/**
 * Shared input checks for billing and stock endpoints.
 */

/** A whole number greater than zero. Rejects strings, fractions, NaN and negatives. */
export function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

/** A finite number that is zero or more. */
export function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/** Round a rupee amount to two decimals (paise). */
export function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export const PAYMENT_MODES = ['CASH', 'UPI', 'DEBIT_CARD', 'CREDIT_CARD', 'BANK_TRANSFER'] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

/**
 * Normalise a payment mode sent by a client ("cash", "Bank Transfer",
 * "credit-card") to one of the supported values, or null when it is not a
 * supported mode. Bills must never be stored with a free-text payment mode,
 * because cash reconciliation groups by this value.
 */
export function normalizePaymentMode(value: unknown): PaymentMode | null {
  if (typeof value !== 'string') return null;
  const key = value.trim().toUpperCase().replace(/[\s-]+/g, '_');
  return (PAYMENT_MODES as readonly string[]).includes(key) ? (key as PaymentMode) : null;
}

export const PAYMENT_MODE_LABELS: Record<PaymentMode, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  DEBIT_CARD: 'Debit card',
  CREDIT_CARD: 'Credit card',
  BANK_TRANSFER: 'Bank transfer',
};

const MAX_REFERENCE_LENGTH = 64;

/**
 * The reference for a non-cash payment (UPI transaction ID, last four card
 * digits, bank reference). Optional. Cash payments never carry one. Returns
 * undefined when the value is present but not acceptable.
 */
export function parsePaymentReference(value: unknown, mode: PaymentMode): string | null | undefined {
  if (mode === 'CASH') return null;
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const reference = value.trim();
  if (!reference) return null;
  if (reference.length > MAX_REFERENCE_LENGTH) return undefined;
  return reference;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * The India calendar day `YYYY-MM-DD` as a half-open range of UTC instants:
 * from midnight IST at its start to midnight IST at its end. Null when the
 * text is not a real date.
 */
export function istDayRange(day: string): { from: Date; to: Date } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  const [year, month, date] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const utcMidnight = Date.UTC(year, month - 1, date);
  const check = new Date(utcMidnight);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== date) return null;
  const from = new Date(utcMidnight - IST_OFFSET_MS);
  return { from, to: new Date(from.getTime() + 24 * 60 * 60 * 1000) };
}

/** Today's India calendar day as `YYYY-MM-DD`. */
export function todayIST(now: Date = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Midnight at the start of today in India Standard Time, as a UTC instant. */
export function startOfTodayIST(now: Date = new Date()): Date {
  const istNow = new Date(now.getTime() + IST_OFFSET_MS);
  const istMidnightUtcMs = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate());
  return new Date(istMidnightUtcMs - IST_OFFSET_MS);
}

/** Today's date in India Standard Time as YYYYMMDD, for document numbers. */
export function todayStampIST(now: Date = new Date()): string {
  return todayIST(now).replace(/-/g, '');
}
