/**
 * Recurring bills (rent, Wi-Fi, a cook's salary) are added on their day each
 * month. If nobody opened the app for a while, every missed month is added,
 * once: each occurrence has a period key ("2026-09") and the database refuses
 * duplicates, so running this twice is harmless.
 */

export interface RecurringBill {
  dayOfMonth: number; // 1–28, so every month has the day
  startPeriod: string; // "YYYY-MM", the first month it applies
}

export const periodOf = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

export function nextPeriod(p: string): string {
  const [y, m] = p.split("-").map(Number) as [number, number];
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

export function dueDate(period: string, dayOfMonth: number): string {
  return `${period}-${String(dayOfMonth).padStart(2, "0")}`;
}

/** Every period from the bill's start up to `today` whose due day has arrived. */
export function duePeriods(bill: RecurringBill, today: Date, limit = 24): string[] {
  const todayIso = today.toISOString().slice(0, 10);
  const out: string[] = [];
  for (let p = bill.startPeriod; out.length < limit; p = nextPeriod(p)) {
    if (dueDate(p, bill.dayOfMonth) > todayIso) break;
    out.push(p);
  }
  return out;
}

export function nextDue(bill: RecurringBill, today: Date): string {
  const todayIso = today.toISOString().slice(0, 10);
  let p = bill.startPeriod;
  while (dueDate(p, bill.dayOfMonth) <= todayIso) p = nextPeriod(p);
  return dueDate(p, bill.dayOfMonth);
}
