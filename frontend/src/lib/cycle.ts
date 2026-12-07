/** Client-side mirror of backend/services/calculation.py's cycle math -- kept in sync manually
 * since both need the same closing-day-based cycle definition (day closing_day+1 of month M-1
 * through closing_day of month M). Generalizes a common hardcoded 26/25. */

export function cycleRange(closingDay: number, year: number, month: number): { start: Date; end: Date } {
  const end = new Date(Date.UTC(year, month - 1, closingDay));
  const prevMonthDate =
    month === 1 ? new Date(Date.UTC(year - 1, 11, closingDay)) : new Date(Date.UTC(year, month - 2, closingDay));
  const start = new Date(prevMonthDate);
  start.setUTCDate(start.getUTCDate() + 1);
  return { start, end };
}

export function cycleForDate(closingDay: number, ref: Date): { year: number; month: number } {
  const day = ref.getUTCDate();
  let year = ref.getUTCFullYear();
  let month = ref.getUTCMonth() + 1;
  if (day > closingDay) {
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return { year, month };
}

/** offset 0 = current/open cycle, 1 = previous closed cycle, 2 = two cycles ago, etc. */
export function cycleByOffset(closingDay: number, offset: number): { year: number; month: number } {
  const today = new Date();
  const { year, month } = cycleForDate(closingDay, today);
  let y = year;
  let m = month - offset;
  while (m < 1) {
    m += 12;
    y -= 1;
  }
  return { year: y, month: m };
}

export function formatDateRangeLabel(start: Date, end: Date): string {
  const fmt = (d: Date) =>
    d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "UTC" }).replace(".", "");
  return `${fmt(start)} a ${fmt(end)}`;
}
