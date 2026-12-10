import { randomBytes, randomUUID } from "node:crypto";
import { splitByWeights, splitEqually } from "@/lib/domain/money";
import { periodOf } from "@/lib/domain/recurring";
import type { Db } from "./db";
import { indiaDate, SplitService, type Category } from "./service";

/**
 * The public demo. Every visitor who presses "Try the demo" (or signs in with
 * one of the demo emails) gets a private copy of five people and three groups.
 * Nobody else can see or change it, and the daily schedule deletes copies
 * after DEMO_HOURS, so the demo never degrades however many people play with it.
 */

export const DEMO_PASSWORD = "splitsmart";
export const DEMO_HOURS = 48;
/** At most this many new demo copies per hour across all visitors; a cheap brake on abuse. */
export const DEMO_HOURLY_LIMIT = 300;

export const DEMO_PEOPLE = [
  { key: "asha", name: "Asha Rao", email: "asha@splitsmart.app", upi: "asha.rao@okaxis" },
  { key: "rohan", name: "Rohan Kulkarni", email: "rohan@splitsmart.app", upi: "rohank@oksbi" },
  { key: "priya", name: "Priya Nair", email: "priya@splitsmart.app", upi: "priyanair@okicici" },
  { key: "kabir", name: "Kabir Shah", email: "kabir@splitsmart.app", upi: "kabir.shah@ybl" },
  { key: "meera", name: "Meera Iyer", email: "meera@splitsmart.app", upi: null },
] as const;
export type DemoKey = (typeof DEMO_PEOPLE)[number]["key"];

export const demoPersonByEmail = (email: string) => DEMO_PEOPLE.find((p) => p.email === email.trim().toLowerCase());

export class DemoLimitError extends Error {}

const monthLabel = (isoDate: string) => new Intl.DateTimeFormat("en-IN", { month: "long", timeZone: "UTC" }).format(new Date(`${isoDate}T00:00:00Z`));

/** Creates a fresh demo copy and returns the id of each person in it. */
export async function createDemoSandbox(db: Db, now = new Date()): Promise<{ sandboxId: string; ids: Record<DemoKey, string> }> {
  const recent = await db.query<{ n: number }>("SELECT count(*)::int8 AS n FROM demo_sandboxes WHERE created_at > $1", [new Date(now.getTime() - 3_600_000)]);
  if ((recent.rows[0]?.n ?? 0) >= DEMO_HOURLY_LIMIT) throw new DemoLimitError("The demo is very busy right now. Try again in a few minutes.");

  const sandboxId = randomBytes(9).toString("base64url");
  const ids = Object.fromEntries(DEMO_PEOPLE.map((p) => [p.key, randomUUID()])) as Record<DemoKey, string>;
  const today = indiaDate(now);
  const day = (ago: number) => new Date(today.getTime() - ago * 86_400_000).toISOString().slice(0, 10);
  const plusDays = (isoDate: string, n: number) => new Date(Date.parse(`${isoDate}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const firstOfMonth = (monthsAgo: number) => `${periodOf(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - monthsAgo, 1)))}-01`;

  let wifiGroup = "";
  await db.transaction(async (q) => {
    await q.query("INSERT INTO demo_sandboxes (id, created_at, expires_at) VALUES ($1, $2, $3)", [sandboxId, now, new Date(now.getTime() + DEMO_HOURS * 3_600_000)]);
    for (const p of DEMO_PEOPLE) {
      // Demo people have no usable password ("!" never matches a scrypt hash); you reach them through the demo.
      await q.query("INSERT INTO users (id, name, email, upi_id, password_hash, demo_sandbox) VALUES ($1,$2,$3,$4,'!',$5)", [ids[p.key], p.name, p.email, p.upi, sandboxId]);
    }
    const { asha, rohan, priya, kabir, meera } = ids;
    let seq = 0;

    const group = async (by: string, name: string, emoji: string, members: string[]) => {
      const id = randomUUID();
      await q.query("INSERT INTO groups (id, name, emoji, created_by) VALUES ($1,$2,$3,$4)", [id, name, emoji, by]);
      for (const m of members) await q.query("INSERT INTO group_members (group_id, user_id) VALUES ($1,$2)", [id, m]);
      return id;
    };
    const add = async (g: string, by: string, description: string, rupees: number, category: Category, spentOn: string, split: { type: "equal" | "exact" | "shares"; people: string[]; weights?: number[] }) => {
      const total = Math.round(rupees * 100);
      const amounts = split.type === "equal" ? splitEqually(total, split.people.length) : split.type === "shares" ? splitByWeights(total, split.weights!) : split.weights!;
      const id = randomUUID();
      await q.query(
        "INSERT INTO expenses (id, group_id, paid_by, description, amount_paise, category, split_type, spent_on, created_by, idempotency_key) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        [id, g, by, description, total, category, split.type, spentOn, by, `seed-${seq++}`],
      );
      for (const [i, u] of split.people.entries()) if (amounts[i]! > 0) await q.query("INSERT INTO expense_shares (expense_id, user_id, amount_paise) VALUES ($1,$2,$3)", [id, u, amounts[i]]);
    };
    const settle = (g: string, from: string, to: string, rupees: number, method: "upi" | "cash", at: string) =>
      q.query("INSERT INTO settlements (id, group_id, from_user, to_user, amount_paise, method, created_by, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)", [
        randomUUID(), g, from, to, Math.round(rupees * 100), method, from, new Date(`${at}T12:00:00+05:30`),
      ]);

    // A shared flat in Bengaluru: groceries, bills, and rent that Asha pays the landlord.
    const flat = await group(asha, "Flat 302, Indiranagar", "🏠", [asha, rohan, priya]);
    const flatAll = { type: "equal" as const, people: [asha, rohan, priya] };
    await add(flat, priya, "BigBasket order", 2_346.5, "groceries", day(52), flatAll);
    await add(flat, rohan, "Electricity (BESCOM)", 1_870, "utilities", day(45), flatAll);
    await add(flat, asha, "Cooking gas refill", 905, "utilities", day(38), flatAll);
    await add(flat, priya, "Zepto: cleaning supplies", 612, "groceries", day(30), flatAll);
    await add(flat, rohan, "BigBasket order", 2_918, "groceries", day(21), flatAll);
    await add(flat, asha, "Plumber", 750, "other", day(16), flatAll);
    await add(flat, priya, "Electricity (BESCOM)", 2_104, "utilities", day(12), flatAll);
    await add(flat, rohan, "Weekend biryani", 1_240, "food", day(4), flatAll);
    // Rent: ₹54,000 on the 1st, split 22k / 16k / 16k for the bigger room.
    const rentSplit = { type: "exact" as const, people: [asha, rohan, priya], weights: [22_000_00, 16_000_00, 16_000_00] };
    const lastRent = firstOfMonth(1);
    await add(flat, asha, `Rent, ${monthLabel(lastRent)}`, 54_000, "rent", lastRent, rentSplit);
    await add(flat, asha, `Rent, ${monthLabel(firstOfMonth(0))}`, 54_000, "rent", firstOfMonth(0), rentSplit);
    // Rohan and Priya paid Asha their share of last month's rent a few days after the 1st.
    await settle(flat, rohan, asha, 16_000, "upi", plusDays(lastRent, 2));
    await settle(flat, priya, asha, 16_000, "upi", plusDays(lastRent, 3));
    // Wi-Fi is a monthly bill that started two months ago, so it has already been added automatically.
    await q.query(
      "INSERT INTO recurring_bills (id, group_id, description, amount_paise, category, paid_by, split_user_ids, day_of_month, start_period) VALUES ($1,$2,'Airtel Wi-Fi',117882,'utilities',$3,$4,5,$5)",
      [randomUUID(), flat, asha, [asha, rohan, priya], periodOf(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 2, 1)))],
    );
    wifiGroup = flat;

    // A long weekend in Goa about a month ago: lots of payers, lots of small debts.
    const tripStart = day(34);
    const goa = await group(kabir, `Goa, ${monthLabel(tripStart)}`, "🏖️", [kabir, asha, rohan, meera, priya]);
    const five = { type: "equal" as const, people: [asha, rohan, priya, kabir, meera] };
    await add(goa, kabir, "Villa in Assagao, 3 nights", 27_600, "travel", day(33), five);
    await add(goa, asha, "Flights BLR–GOI (Asha, Meera)", 9_840, "travel", day(34), { type: "equal", people: [asha, meera] });
    await add(goa, rohan, "Scooter rentals", 2_400, "travel", day(32), { type: "shares", people: [rohan, priya, kabir], weights: [1, 1, 1] });
    await add(goa, meera, "Dinner at Gunpowder", 6_180, "food", day(32), five);
    await add(goa, priya, "Fish thali lunch", 2_350, "food", day(31), five);
    await add(goa, kabir, "Sunset cruise", 4_500, "entertainment", day(31), { type: "equal", people: [asha, priya, kabir] });
    await add(goa, asha, "Groceries and drinks for the villa", 3_720, "groceries", day(33), five);
    await add(goa, rohan, "Cab to airport", 1_650, "travel", day(30), five);
    await settle(goa, meera, kabir, 2_000, "cash", day(29));

    // Office lunches: small and frequent.
    const office = await group(asha, "Team lunches", "🍱", [asha, kabir, meera]);
    const lunch = { type: "equal" as const, people: [asha, kabir, meera] };
    await add(office, meera, "Meghana Foods", 1_386, "food", day(9), lunch);
    await add(office, asha, "Third Wave Coffee", 864, "food", day(6), lunch);
    await add(office, kabir, "Truffles", 1_120, "food", day(2), lunch);
  });
  await new SplitService(db, () => now).materializeRecurring(wifiGroup);
  return { sandboxId, ids };
}

/** Deletes demo copies past their expiry (cascades to their people, groups and money). */
export async function deleteExpiredSandboxes(db: Db, now = new Date()): Promise<number> {
  const r = await db.query("DELETE FROM demo_sandboxes WHERE expires_at < $1", [now]);
  return r.rowCount;
}
