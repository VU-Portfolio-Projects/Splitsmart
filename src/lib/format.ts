const inr = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inrWhole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** ₹1,23,456.78: Indian digit grouping, always two decimals. */
export function rupees(paise: number): string {
  return `${paise < 0 ? "−" : ""}₹${inr.format(Math.abs(paise) / 100)}`;
}

/** ₹1,23,457: for headline numbers where paise are noise. */
export function rupeesShort(paise: number): string {
  return `${paise < 0 ? "−" : ""}₹${inrWhole.format(Math.round(Math.abs(paise) / 100))}`;
}

/** Paise as the plain number a person would type ("1250.50"), for prefilling inputs. */
export const paiseToInput = (paise: number) => (paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2));

/**
 * Parses what someone typed into an amount field ("1,250.5", "₹ 300") into
 * paise. Returns null for anything that isn't a positive amount with at most
 * two decimals.
 */
export function parseRupees(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  const [whole = "0", frac = ""] = cleaned.split(".");
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return paise > 0 && Number.isSafeInteger(paise) ? paise : null;
}

export function balanceWords(paise: number): { label: string; tone: "owed" | "owe" | "even" } {
  if (paise > 0) return { label: "you're owed", tone: "owed" };
  if (paise < 0) return { label: "you owe", tone: "owe" };
  return { label: "all settled", tone: "even" };
}

export const firstName = (name: string) => name.split(" ")[0] ?? name;

export const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

// Dates are calendar days ("2026-10-05"); format them in UTC so no time zone shifts them.
const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const longDateFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });
const monthFmt = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
export const shortDate = (iso: string) => dateFmt.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
export const longDate = (iso: string) => longDateFmt.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
export const monthName = (yyyyMm: string) => monthFmt.format(new Date(`${yyyyMm}-01T00:00:00Z`));

/** Today's calendar date in India ("YYYY-MM-DD"), whatever the server's time zone. */
export const todayInIndia = (now = new Date()) => new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);

export function shiftMonth(m: string, by: number) {
  const [y, mo] = m.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, mo - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export const CATEGORY_LABEL: Record<string, string> = {
  food: "Food",
  groceries: "Groceries",
  rent: "Rent",
  utilities: "Bills",
  travel: "Travel",
  shopping: "Shopping",
  entertainment: "Going out",
  other: "Other",
};
export const CATEGORY_ICON: Record<string, string> = {
  food: "🍛",
  groceries: "🛒",
  rent: "🔑",
  utilities: "💡",
  travel: "🛺",
  shopping: "🛍️",
  entertainment: "🎟️",
  other: "🧾",
};

/** Stable avatar tints, picked from the name so a person always has the same colour. */
const AVATAR = ["#0F6E5A", "#5B4BB7", "#B4572E", "#1F6FA8", "#8A3F7E", "#4F7A28"];
export function avatarColor(name: string): string {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR[h % AVATAR.length]!;
}
