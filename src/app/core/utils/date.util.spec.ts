import { toLocalCalendarString, parseLocalCalendarString, isValidLocalCalendarString } from './date.util';

describe('toLocalCalendarString', () => {
  it('DATE-01: returns local calendar date without UTC shift', () => {
    // Simulate a date in Riyadh (UTC+3) at local midnight
    const date = new Date(2026, 7, 31, 0, 0, 0); // 2026-08-31 00:00 local
    const result = toLocalCalendarString(date);
    expect(result).toBe('2026-08-31');
  });

  it('DATE-02: returns correct date for various months', () => {
    expect(toLocalCalendarString(new Date(2026, 0, 1))).toBe('2026-01-01');
    expect(toLocalCalendarString(new Date(2026, 11, 31))).toBe('2026-12-31');
    expect(toLocalCalendarString(new Date(2026, 1, 28))).toBe('2026-02-28');
    expect(toLocalCalendarString(new Date(2024, 1, 29))).toBe('2024-02-29'); // leap year
  });

  it('DATE-03: matches Materials component implementation', () => {
    // This is the exact implementation from materials.component.ts
    const d = new Date(2026, 7, 31);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const expected = `${y}-${m}-${day}`;
    expect(toLocalCalendarString(d)).toBe(expected);
  });

  it('DATE-04: does NOT match toISOString().split(T)[0] for positive UTC offsets', () => {
    // In UTC+3, local 2026-08-31 00:00 = 2026-08-30T21:00:00.000Z
    const date = new Date(Date.UTC(2026, 7, 30, 21, 0, 0)); // represents 2026-08-31 00:00 in UTC+3
    const isoSplit = date.toISOString().split('T')[0];
    const localCal = toLocalCalendarString(date);
    expect(isoSplit).toBe('2026-08-30');
    expect(localCal).toBe('2026-08-31');
    expect(localCal).not.toBe(isoSplit);
  });
});

describe('parseLocalCalendarString', () => {
  it('parses valid YYYY-MM-DD', () => {
    const d = parseLocalCalendarString('2026-08-31');
    expect(d).toEqual(new Date(2026, 7, 31));
  });

  it('returns null for invalid format', () => {
    expect(parseLocalCalendarString('2026/08/31')).toBeNull();
    expect(parseLocalCalendarString('31-08-2026')).toBeNull();
    expect(parseLocalCalendarString('2026-13-01')).toBeNull();
    expect(parseLocalCalendarString('2026-00-01')).toBeNull();
    expect(parseLocalCalendarString('2026-01-32')).toBeNull();
    expect(parseLocalCalendarString('')).toBeNull();
    expect(parseLocalCalendarString('2026-08')).toBeNull();
  });
});

describe('isValidLocalCalendarString', () => {
  it('returns true for valid dates', () => {
    expect(isValidLocalCalendarString('2026-08-31')).toBeTrue();
    expect(isValidLocalCalendarString('2024-02-29')).toBeTrue(); // leap year
  });

  it('returns false for invalid dates', () => {
    expect(isValidLocalCalendarString('2026-13-01')).toBeFalse();
    expect(isValidLocalCalendarString('2026-02-30')).toBeFalse();
    expect(isValidLocalCalendarString('not-a-date')).toBeFalse();
  });
});