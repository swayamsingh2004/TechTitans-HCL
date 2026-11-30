/**
 * Pure date helpers for the rules engine.
 *
 * Dates are ISO strings "YYYY-MM-DD" (the format in contracts.ts).
 * For valid ISO dates, plain string comparison gives chronological order,
 * so we never need Date objects or time zones for comparisons.
 * No function here reads the clock: the submission date is always passed in.
 */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Number of days in a month (month is 1-12). Handles leap years. */
function daysInMonth(year: number, month: number): number {
  // Day 0 of the next month = last day of this month. UTC avoids time-zone shifts.
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** True only for a real calendar date in "YYYY-MM-DD" form (rejects "2026-02-30"). */
export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/**
 * The date `months` calendar months before `date`.
 * If that day does not exist (31 May - 3 months = "31 Feb"), use the last day of that month.
 */
export function subtractMonths(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number);
  // Count months from year 0 so the year rolls back correctly (e.g. Jan - 3 months).
  const total = year * 12 + (month - 1) - months;
  const newYear = Math.floor(total / 12);
  const newMonth = (total % 12) + 1;
  const newDay = Math.min(day, daysInMonth(newYear, newMonth));
  return `${String(newYear).padStart(4, "0")}-${String(newMonth).padStart(2, "0")}-${String(newDay).padStart(2, "0")}`;
}

/**
 * R2: was the document issued within the last `months` months of the submission date?
 * Inclusive boundary (decision 26): issued exactly `months` months before counts as within.
 */
export function isIssuedWithinMonths(issueDate: string, submissionDate: string, months: number): boolean {
  return issueDate >= subtractMonths(submissionDate, months);
}

/**
 * R3: is the document expired on the submission date?
 * A document expiring ON the submission date is still valid that day.
 */
export function isExpiredOn(expiryDate: string, submissionDate: string): boolean {
  return expiryDate < submissionDate;
}
