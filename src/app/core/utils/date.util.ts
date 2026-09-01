/**
 * Local calendar date utilities.
 *
 * All operational dates in TPMS are local plant calendar dates (YYYY-MM-DD).
 * They MUST NOT be converted through UTC because a local midnight in positive
 * UTC offsets (e.g. Cairo UTC+2, Riyadh UTC+3) serializes as the previous UTC
 * calendar day when using `toISOString()`.
 *
 * Use `toLocalCalendarString()` for all transaction date serialization.
 * Use `ISO timestamps (toISOString())` only for CreatedAt/UpdatedAt audit fields.
 */
export function toLocalCalendarString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalCalendarString(value: string): Date | null {
  if (!value || value.length !== 10) return null;
  // Must use dash separator
  if (value[4] !== '-' || value[7] !== '-') return null;
  const y = Number(value.substring(0, 4));
  const m = Number(value.substring(5, 7));
  const d = Number(value.substring(8, 10));
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  
  // Validate that the date is actually valid (not auto-corrected by JS Date)
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) {
    return null; // Date was auto-corrected (e.g., Feb 30 -> Mar 2)
  }
  return date;
}

export function isValidLocalCalendarString(value: string): boolean {
  return parseLocalCalendarString(value) !== null;
}