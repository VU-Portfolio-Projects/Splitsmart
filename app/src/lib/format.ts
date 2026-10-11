const inr = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inrWhole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** ₹1,23,456.78 — Indian digit grouping, always two decimals. */
export function rupees(paise: number): string {
  return `${paise < 0 ? "−" : ""}₹${inr.format(Math.abs(paise) / 100)}`;
}

/** ₹1,23,457 — for headline numbers where paise are noise. */
export function rupeesShort(paise: number): string {
  return `${paise < 0 ? "−" : ""}₹${inrWhole.format(Math.round(Math.abs(paise) / 100))}`;
}

/**
 * Parses what someone typed into an amount field ("1,250.5", "₹ 300") into
 * paise. Returns null for anything that isn't a positive amount with at most
 * two decimals.
 */
export function parseRupees(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  const [whole, frac = ""] = cleaned.split(".");
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return paise > 0 ? paise : null;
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

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
export const shortDate = (iso: string) => dateFmt.format(new Date(`${iso.slice(0, 10)}T00:00:00`));

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export const monthName = (yyyyMm: string) =>
  new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(new Date(`${yyyyMm}-01T00:00:00`));
