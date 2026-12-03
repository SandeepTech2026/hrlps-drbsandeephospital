/**
 * How dates, times and people's names are written on printed documents.
 * One place, so a receipt, a prescription and a bill always agree.
 */

const TIME_ZONE = 'Asia/Kolkata';

const datePartsIN = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const timePartsIN = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

/** 30/11/2026, in India time. */
export function formatDateIN(date: Date): string {
  return datePartsIN.format(date);
}

/** 4:18 PM, in India time. */
export function formatTimeIN(date: Date): string {
  return timePartsIN.format(date);
}

/** 30/11/2026, 4:18 PM, in India time. */
export function formatDateTimeIN(date: Date): string {
  return `${formatDateIN(date)}, ${formatTimeIN(date)}`;
}

interface Named {
  fullName?: string | null;
  username?: string | null;
}

/** The person's full name, or the sign-in name when no full name is recorded. */
export function personName(user?: Named | null): string {
  return user?.fullName?.trim() || user?.username?.trim() || '';
}

/**
 * A doctor's name with exactly one "Dr." in front: "Dr. Aisha Mehta" whether
 * the stored name is "Aisha Mehta" or "Dr. Aisha Mehta". When only the
 * sign-in name is known it is returned as it is, because "Dr. dr.mehta" is
 * not a name.
 */
export function doctorName(user?: Named | null): string {
  const fullName = user?.fullName?.trim();
  if (!fullName) return user?.username?.trim() || '';
  return `Dr. ${fullName.replace(/^dr\.?\s+/i, '')}`;
}
