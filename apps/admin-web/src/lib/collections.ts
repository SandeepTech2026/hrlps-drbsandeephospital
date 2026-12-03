import { api } from "./api";

/** One money bucket of the daily collection report: a count of bills, their total, and that total split by payment mode. */
export interface CollectionBucket {
  count: number;
  amount: number;
  byMode: Record<string, number>;
}

export interface DailyCollectionReport {
  /** The India calendar day the report covers, YYYY-MM-DD. */
  date: string;
  from: string;
  to: string;
  totals: CollectionBucket;
  bySource: Array<CollectionBucket & { source: "OP" | "PHARMACY" | "LAB"; label: string }>;
  byStaff: Array<CollectionBucket & { userId: string | null; name: string; role: string | null }>;
  opVisits: { paid: number; freeFollowUps: number };
  /** Charges raised by the system whose payment is not recorded yet. Not part of the totals. */
  billedWithoutPaymentRecord: { procedures: { count: number; amount: number } };
  paymentModes: Array<{ key: string; label: string }>;
}

export async function fetchDailyCollection(date: string): Promise<DailyCollectionReport> {
  const res = await api.get<DailyCollectionReport>("/reports/daily-collection", { params: { date } });
  return res.data;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Today's date in India, YYYY-MM-DD, whatever time zone the browser is in. */
export function todayInIndia(): string {
  return new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** The day `days` before or after a YYYY-MM-DD date. */
export function shiftDay(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Collections between two India calendar days (both included). */
export interface CollectionsRangeReport {
  fromDay: string;
  toDay: string;
  dayCount: number;
  totals: CollectionBucket;
  bySource: Array<CollectionBucket & { source: "OP" | "PHARMACY" | "LAB"; label: string }>;
  byStaff: Array<CollectionBucket & { userId: string | null; name: string; role: string | null }>;
  byDay: Array<{
    day: string;
    count: number;
    amount: number;
    op: number;
    pharmacy: number;
    lab: number;
    paidVisits: number;
    freeFollowUps: number;
  }>;
  opVisits: { paid: number; freeFollowUps: number };
  paymentModes: Array<{ key: string; label: string }>;
}

export async function fetchCollectionsRange(from: string, to: string): Promise<CollectionsRangeReport> {
  const res = await api.get<CollectionsRangeReport>("/reports/collections", { params: { from, to } });
  return res.data;
}

/** First day of the month a YYYY-MM-DD date falls in. */
export function startOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** A YYYY-MM-DD date written the Indian way, DD/MM/YYYY. */
export function formatDay(date: string): string {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}
