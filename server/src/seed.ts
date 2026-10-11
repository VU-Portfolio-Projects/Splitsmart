import { randomUUID } from "node:crypto";
import { hashPassword } from "./app.js";
import type { Db } from "./db.js";
import { SplitService } from "./service.js";

export const DEMO_PASSWORD = "splitsmart";

const PEOPLE = [
  { name: "Asha Rao", email: "asha@splitsmart.app", upi: "asha.rao@okaxis" },
  { name: "Rohan Kulkarni", email: "rohan@splitsmart.app", upi: "rohank@oksbi" },
  { name: "Priya Nair", email: "priya@splitsmart.app", upi: "priyanair@okicici" },
  { name: "Kabir Shah", email: "kabir@splitsmart.app", upi: "kabir.shah@ybl" },
  { name: "Meera Iyer", email: "meera@splitsmart.app", upi: null },
];

/** Two months of believable group life: a shared flat, a Goa trip, office lunches. */
export function seed(db: Db, now = new Date()) {
  if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(PEOPLE[0]!.email)) return false;
  const pw = hashPassword(DEMO_PASSWORD);
  const ids = PEOPLE.map((p) => {
    const id = randomUUID();
    db.prepare("INSERT INTO users (id, name, email, upi_id, password_hash) VALUES (?,?,?,?,?)").run(id, p.name, p.email, p.upi, pw);
    return id;
  });
  const [asha, rohan, priya, kabir, meera] = ids as [string, string, string, string, string];
  const svc = new SplitService(db, () => now);
  const day = (ago: number) => new Date(now.getTime() - ago * 86_400_000).toISOString().slice(0, 10);
  let seq = 0;
  const add = (g: string, by: string, description: string, rupees: number, category: Parameters<SplitService["addExpense"]>[2]["category"], ago: number, split: Parameters<SplitService["addExpense"]>[2]["split"]) =>
    svc.addExpense(g, by, { description, amountPaise: Math.round(rupees * 100), category, paidBy: by, spentOn: day(ago), split }, `seed-${seq++}`);

  const flat = svc.createGroup(asha, "Flat 302, Indiranagar", "🏠", []).id;
  for (const u of [rohan, priya]) db.prepare("INSERT INTO group_members (group_id, user_id) VALUES (?,?)").run(flat, u);
  const flatAll = { type: "equal" as const, userIds: [asha, rohan, priya] };
  add(flat, priya, "BigBasket order", 2_346.5, "groceries", 52, flatAll);
  add(flat, rohan, "Electricity (BESCOM)", 1_870, "utilities", 45, flatAll);
  add(flat, asha, "Cooking gas refill", 905, "utilities", 38, flatAll);
  add(flat, priya, "Zepto: cleaning supplies", 612, "groceries", 30, flatAll);
  add(flat, rohan, "BigBasket order", 2_918, "groceries", 21, flatAll);
  add(flat, asha, "Plumber", 750, "other", 16, flatAll);
  add(flat, priya, "Electricity (BESCOM)", 2_104, "utilities", 12, flatAll);
  add(flat, rohan, "Weekend biryani", 1_240, "food", 4, flatAll);
  // Rent: Asha pays the landlord ₹54,000; split 22k / 16k / 16k for the bigger room.
  add(flat, asha, "September rent", 54_000, "rent", 37, { type: "exact", amounts: { [asha]: 22_000_00, [rohan]: 16_000_00, [priya]: 16_000_00 } });
  add(flat, asha, "October rent", 54_000, "rent", 7, { type: "exact", amounts: { [asha]: 22_000_00, [rohan]: 16_000_00, [priya]: 16_000_00 } });
  svc.recordSettlement(flat, rohan, { from: rohan, to: asha, amountPaise: 16_000_00, method: "upi" }, "seed-s1");
  svc.recordSettlement(flat, priya, { from: priya, to: asha, amountPaise: 16_000_00, method: "upi" }, "seed-s1b");
  svc.addRecurring(flat, asha, { description: "Airtel Wi-Fi", amountPaise: 1_178_82, category: "utilities", paidBy: asha, userIds: [asha, rohan, priya], dayOfMonth: 5 });
  // Backdate the Wi-Fi bill so the last two months have already been added automatically.
  const start = new Date(now.getTime() - 62 * 86_400_000).toISOString().slice(0, 7);
  db.prepare("UPDATE recurring_bills SET start_period = ?").run(start);
  svc.materializeRecurring(flat);

  const goa = svc.createGroup(kabir, "Goa, September", "🏖️", []).id;
  for (const u of [asha, rohan, meera, priya]) db.prepare("INSERT INTO group_members (group_id, user_id) VALUES (?,?)").run(goa, u);
  const five = { type: "equal" as const, userIds: [asha, rohan, priya, kabir, meera] };
  add(goa, kabir, "Villa in Assagao, 3 nights", 27_600, "travel", 33, five);
  add(goa, asha, "Flights BLR–GOI (Asha, Meera)", 9_840, "travel", 34, { type: "equal", userIds: [asha, meera] });
  add(goa, rohan, "Scooter rentals", 2_400, "travel", 32, { type: "shares", shares: { [rohan]: 1, [priya]: 1, [kabir]: 1 } });
  add(goa, meera, "Dinner at Gunpowder", 6_180, "food", 32, five);
  add(goa, priya, "Fish thali lunch", 2_350, "food", 31, five);
  add(goa, kabir, "Sunset cruise", 4_500, "entertainment", 31, { type: "equal", userIds: [asha, priya, kabir] });
  add(goa, asha, "Groceries and drinks for the villa", 3_720, "groceries", 33, five);
  add(goa, rohan, "Cab to airport", 1_650, "travel", 30, five);
  svc.recordSettlement(goa, meera, { from: meera, to: kabir, amountPaise: 2_000_00, method: "cash" }, "seed-s2");

  const office = svc.createGroup(asha, "Team lunches", "🍱", []).id;
  for (const u of [kabir, meera]) db.prepare("INSERT INTO group_members (group_id, user_id) VALUES (?,?)").run(office, u);
  const lunch = { type: "equal" as const, userIds: [asha, kabir, meera] };
  add(office, meera, "Meghana Foods", 1_386, "food", 9, lunch);
  add(office, asha, "Third Wave Coffee", 864, "food", 6, lunch);
  add(office, kabir, "Truffles", 1_120, "food", 2, lunch);
  return true;
}
