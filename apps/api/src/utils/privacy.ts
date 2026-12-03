/**
 * Public pages show only enough of a name to confirm the document belongs to
 * the person holding it: "Ravi Kumar" becomes "R*** K****".
 */
export const maskName = (...parts: Array<string | null | undefined>) =>
  parts
    .filter((part): part is string => !!part && !!part.trim())
    .map((part) => part.trim())
    .map((part) => part[0].toUpperCase() + '*'.repeat(Math.max(part.length - 1, 1)))
    .join(' ');
