// MTD ITSA quarterly period derivation.
// All dates use local midnight (no time component) to avoid DST edge cases.
// Due dates per HMRC: Q1→7 Aug, Q2→7 Nov, Q3→7 Feb, Q4→7 May (both elections).

export type QuarterElection = "calendar" | "tax_year";

export type QuarterResult = {
  taxYear: string;             // e.g. '2026-27'
  quarter: 1 | 2 | 3 | 4;
  start: Date;
  end: Date;
  due: Date;
  requiresBsasGap: false;
};

export type DeriveQuarterResult = QuarterResult;

function d(year: number, month: number, day: number): Date {
  return new Date(year, month - 1, day);
}

function taxYearStr(startYear: number): string {
  return `${startYear}-${String(startYear + 1).slice(-2)}`;
}

/** Returns the start year of the UK tax year (6 Apr Y → 5 Apr Y+1) containing `date`. */
function taxYearStart(year: number, month: number, day: number): number {
  return month > 4 || (month === 4 && day >= 6) ? year : year - 1;
}

function taxYearQuarter(year: number, month: number, day: number): QuarterResult {
  const tys = taxYearStart(year, month, day);
  const taxYear = taxYearStr(tys);

  // Q1: 6 Apr – 5 Jul   due 7 Aug
  if ((month === 4 && day >= 6) || month === 5 || month === 6 || (month === 7 && day <= 5)) {
    return { taxYear, quarter: 1, start: d(tys, 4, 6), end: d(tys, 7, 5), due: d(tys, 8, 7), requiresBsasGap: false };
  }
  // Q2: 6 Jul – 5 Oct   due 7 Nov
  if ((month === 7 && day >= 6) || month === 8 || month === 9 || (month === 10 && day <= 5)) {
    return { taxYear, quarter: 2, start: d(tys, 7, 6), end: d(tys, 10, 5), due: d(tys, 11, 7), requiresBsasGap: false };
  }
  // Q3: 6 Oct – 5 Jan   due 7 Feb
  if ((month === 10 && day >= 6) || month === 11 || month === 12 || (month === 1 && day <= 5)) {
    return { taxYear, quarter: 3, start: d(tys, 10, 6), end: d(tys + 1, 1, 5), due: d(tys + 1, 2, 7), requiresBsasGap: false };
  }
  // Q4: 6 Jan – 5 Apr   due 7 May
  return { taxYear, quarter: 4, start: d(tys + 1, 1, 6), end: d(tys + 1, 4, 5), due: d(tys + 1, 5, 7), requiresBsasGap: false };
}

function calendarQuarter(year: number, month: number, day: number): DeriveQuarterResult {
  // Tax year for calendar quarters: Apr-Dec in year Y → Y-(Y+1); Jan-Mar in Y → (Y-1)-Y
  const tys = month >= 4 ? year : year - 1;
  const taxYear = taxYearStr(tys);

  // Q1: Apr – Jun   due 7 Aug
  // Calendar quarters start on 1 April, including 2026/27.
  if (month >= 4 && month <= 6) {
    const q1Start = 1;
    return { taxYear, quarter: 1, start: d(tys, 4, q1Start), end: d(tys, 6, 30), due: d(tys, 8, 7), requiresBsasGap: false };
  }
  // Q2: Jul – Sep   due 7 Nov
  if (month >= 7 && month <= 9) {
    return { taxYear, quarter: 2, start: d(tys, 7, 1), end: d(tys, 9, 30), due: d(tys, 11, 7), requiresBsasGap: false };
  }
  // Q3: Oct – Dec   due 7 Feb
  if (month >= 10) {
    return { taxYear, quarter: 3, start: d(tys, 10, 1), end: d(tys, 12, 31), due: d(tys + 1, 2, 7), requiresBsasGap: false };
  }
  // Q4: Jan – Mar   due 7 May
  return { taxYear, quarter: 4, start: d(tys + 1, 1, 1), end: d(tys + 1, 3, 31), due: d(tys + 1, 5, 7), requiresBsasGap: false };
}

/** Period windows for local preparation. HMRC updates are cumulative.
 * Calendar periods cover 1 April to 31 March (guidance verified 9 October 2026).
 */
export function deriveQuarter(dateStr: string, election: QuarterElection): DeriveQuarterResult {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || new Date(`${dateStr}T12:00:00Z`).toISOString().slice(0,10) !== dateStr) throw new Error("Invalid date");
  // Parse as local date (YYYY-MM-DD) without timezone conversion
  const [yearStr, monthStr, dayStr] = dateStr.split("-");
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  const day = parseInt(dayStr, 10);

  return election === "tax_year"
    ? taxYearQuarter(year, month, day)
    : calendarQuarter(year, month, day);
}
