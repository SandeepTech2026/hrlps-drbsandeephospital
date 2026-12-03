/**
 * How dates, times, names and money are written on every screen and printed
 * bill. One place, so every desk shows 30/11/2026 and never 11/30/2026,
 * whatever the computer's own language setting is.
 */

const TIME_ZONE = "Asia/Kolkata";

type DateInput = string | number | Date | null | undefined;

const toDate = (value: DateInput): Date | null => {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const dateFormat = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, day: "2-digit", month: "2-digit", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit", hour12: true });

/** 30/11/2026. An empty or unreadable value gives "—". */
export function formatDate(value: DateInput): string {
  const date = toDate(value);
  return date ? dateFormat.format(date) : "—";
}

/** 4:18 PM. */
export function formatTime(value: DateInput): string {
  const date = toDate(value);
  return date ? timeFormat.format(date) : "—";
}

/** 30/11/2026, 4:18 PM. */
export function formatDateTime(value: DateInput): string {
  const date = toDate(value);
  return date ? `${dateFormat.format(date)}, ${timeFormat.format(date)}` : "—";
}

const rupeeFormat = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹1,25,000.00, with Indian digit grouping. */
export function formatRupees(amount: number | null | undefined): string {
  return `₹${rupeeFormat.format(Number.isFinite(amount as number) ? (amount as number) : 0)}`;
}

interface Named {
  fullName?: string | null;
  username?: string | null;
}

/** The person's full name, or the sign-in name when no full name is recorded. */
export function personName(user?: Named | null): string {
  return user?.fullName?.trim() || user?.username?.trim() || "";
}

/**
 * A doctor's name with exactly one "Dr." in front: "Dr. Aisha Mehta" whether
 * the stored name is "Aisha Mehta" or "Dr. Aisha Mehta". When only the
 * sign-in name is known it is returned as it is.
 */
export function doctorName(user?: Named | null): string {
  const fullName = user?.fullName?.trim();
  if (!fullName) return user?.username?.trim() || "";
  return `Dr. ${fullName.replace(/^dr\.?\s+/i, "")}`;
}

/** Two letters for the round badge in the header: "AM" for Dr. Aisha Mehta. */
export function initialsOf(user?: Named | null): string {
  const fullName = user?.fullName?.trim().replace(/^dr\.?\s+/i, "");
  if (fullName) {
    const words = fullName.split(/\s+/).filter(Boolean);
    const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0].slice(0, 2);
    return letters.toUpperCase();
  }
  return (user?.username ?? "?").slice(0, 2).toUpperCase();
}

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: "Owner",
  DOCTOR: "Doctor",
  RECEPTIONIST: "Receptionist",
  PHARMACIST: "Pharmacist",
  LAB_TECHNICIAN: "Lab Technician",
};

/** "Lab Technician" for LAB_TECHNICIAN. */
export function roleLabel(role?: string | null): string {
  if (!role) return "";
  return ROLE_LABELS[role] ?? role.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/** The hospital details printed at the top of bills. Mirrors GET /api/hospital. */
export interface HospitalDetails {
  id?: string;
  name: string;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  phone?: string | null;
  email?: string | null;
  registrationNumber?: string | null;
  gstin?: string | null;
  drugLicenceNumber?: string | null;
  receiptNote?: string | null;
  /** Fee for a new OP visit, in rupees. */
  opFee?: number;
  /** Days after a paid visit during which a follow-up is free. */
  followUpDays?: number;
}

/** "12 Main Road, Eluru, Andhra Pradesh - 534001", leaving out what is not filled in. */
export function hospitalAddressLine(hospital: HospitalDetails): string {
  const place = [hospital.city, hospital.state].map((part) => part?.trim()).filter(Boolean).join(", ");
  const placeWithPin = [place, hospital.pincode?.trim()].filter(Boolean).join(" - ");
  return [hospital.address?.trim(), placeWithPin].filter(Boolean).join(", ");
}
