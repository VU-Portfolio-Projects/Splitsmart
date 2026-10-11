import { randomUUID } from "node:crypto";
import { tx, type Db } from "./db.js";
import { formatRupees, splitByWeights, splitEqually, splitExact, SplitError } from "./domain/money.js";
import { duePeriods, dueDate, nextDue } from "./domain/recurring.js";
import { directDebts, netBalances, simplify, type ExpenseLike, type SettlementLike } from "./domain/settle.js";
import { isValidVpa, upiPayLink } from "./domain/upi.js";

export const CATEGORIES = ["food", "groceries", "rent", "utilities", "travel", "shopping", "entertainment", "other"] as const;
export type Category = (typeof CATEGORIES)[number];

export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

type Row = Record<string, unknown>;
const rows = <T>(r: unknown) => r as T[];
const row = <T>(r: unknown) => r as T | undefined;

export interface UserPublic {
  id: string;
  name: string;
  email: string;
  upiId: string | null;
}

export type SplitInput =
  | { type: "equal"; userIds: string[] }
  | { type: "exact"; amounts: Record<string, number> }
  | { type: "shares"; shares: Record<string, number> };

export interface ExpenseInput {
  description: string;
  amountPaise: number;
  category: Category;
  paidBy: string;
  spentOn: string;
  split: SplitInput;
}

export class SplitService {
  constructor(
    private readonly db: Db,
    private readonly now: () => Date = () => new Date(),
  ) {}

  // ---- users & groups -----------------------------------------------------

  user(id: string): UserPublic {
    const u = row<Row>(this.db.prepare("SELECT id, name, email, upi_id FROM users WHERE id = ?").get(id));
    if (!u) throw new HttpError(404, "not_found", "Account not found.");
    return { id: String(u.id), name: String(u.name), email: String(u.email), upiId: (u.upi_id as string) ?? null };
  }

  updateUpi(userId: string, upiId: string | null) {
    if (upiId && !isValidVpa(upiId)) throw new HttpError(400, "invalid_upi", "That doesn't look like a UPI ID (for example, name@okbank).");
    this.db.prepare("UPDATE users SET upi_id = ? WHERE id = ?").run(upiId, userId);
    return this.user(userId);
  }

  assertMember(groupId: string, userId: string) {
    const ok = this.db.prepare("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?").get(groupId, userId);
    if (!ok) throw new HttpError(404, "not_found", "Group not found.");
  }

  members(groupId: string): UserPublic[] {
    return rows<Row>(
      this.db.prepare("SELECT u.id, u.name, u.email, u.upi_id FROM group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ? ORDER BY m.joined_at, u.name").all(groupId),
    ).map((u) => ({ id: String(u.id), name: String(u.name), email: String(u.email), upiId: (u.upi_id as string) ?? null }));
  }

  createGroup(userId: string, name: string, emoji: string, memberEmails: string[]) {
    const id = randomUUID();
    tx(this.db, () => {
      this.db.prepare("INSERT INTO groups (id, name, emoji, created_by) VALUES (?, ?, ?, ?)").run(id, name, emoji, userId);
      this.db.prepare("INSERT INTO group_members (group_id, user_id) VALUES (?, ?)").run(id, userId);
      for (const email of memberEmails) this.addMemberByEmail(id, email);
    });
    return this.groupDetail(id, userId);
  }

  addMemberByEmail(groupId: string, email: string) {
    const u = row<Row>(this.db.prepare("SELECT id FROM users WHERE email = ?").get(email.trim()));
    if (!u) throw new HttpError(404, "user_not_found", `No SplitSmart account uses ${email.trim()}. Ask them to sign up first.`);
    this.db.prepare("INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)").run(groupId, String(u.id));
  }

  listGroups(userId: string) {
    const groups = rows<Row>(
      this.db
        .prepare(
          `SELECT g.id, g.name, g.emoji, (SELECT max(spent_on) FROM expenses e WHERE e.group_id = g.id) AS last_activity
             FROM groups g JOIN group_members m ON m.group_id = g.id WHERE m.user_id = ? ORDER BY last_activity DESC, g.created_at DESC`,
        )
        .all(userId),
    );
    return groups.map((g) => {
      const id = String(g.id);
      this.materializeRecurring(id);
      const net = this.net(id);
      return {
        id,
        name: String(g.name),
        emoji: String(g.emoji),
        memberCount: net.size,
        myBalancePaise: net.get(userId) ?? 0,
        lastActivity: (g.last_activity as string) ?? null,
      };
    });
  }

  // ---- balances -------------------------------------------------------------

  private ledger(groupId: string): { expenses: ExpenseLike[]; settlements: SettlementLike[] } {
    const shareRows = rows<Row>(
      this.db.prepare("SELECT e.id, e.paid_by, s.user_id, s.amount_paise FROM expenses e JOIN expense_shares s ON s.expense_id = e.id WHERE e.group_id = ?").all(groupId),
    );
    const byExpense = new Map<string, ExpenseLike>();
    for (const r of shareRows) {
      const e = byExpense.get(String(r.id)) ?? { paidBy: String(r.paid_by), shares: [] };
      e.shares.push({ userId: String(r.user_id), amountPaise: Number(r.amount_paise) });
      byExpense.set(String(r.id), e);
    }
    const settlements = rows<Row>(this.db.prepare("SELECT from_user, to_user, amount_paise FROM settlements WHERE group_id = ?").all(groupId)).map((s) => ({
      fromUser: String(s.from_user),
      toUser: String(s.to_user),
      amountPaise: Number(s.amount_paise),
    }));
    return { expenses: [...byExpense.values()], settlements };
  }

  private net(groupId: string) {
    const { expenses, settlements } = this.ledger(groupId);
    return netBalances(this.members(groupId).map((m) => m.id), expenses, settlements);
  }

  groupDetail(groupId: string, viewerId: string) {
    this.assertMember(groupId, viewerId);
    this.materializeRecurring(groupId);
    const g = row<Row>(this.db.prepare("SELECT id, name, emoji FROM groups WHERE id = ?").get(groupId))!;
    const members = this.members(groupId);
    const byId = new Map(members.map((m) => [m.id, m]));
    const { expenses, settlements } = this.ledger(groupId);
    const net = netBalances(members.map((m) => m.id), expenses, settlements);
    const plan = simplify(net);
    const direct = directDebts(expenses, settlements);

    const recent = rows<Row>(
      this.db
        .prepare(
          `SELECT e.id, e.description, e.amount_paise, e.category, e.paid_by, e.spent_on, e.split_type, e.recurring_id,
                  (SELECT amount_paise FROM expense_shares s WHERE s.expense_id = e.id AND s.user_id = ?) AS my_share
             FROM expenses e WHERE e.group_id = ? ORDER BY e.spent_on DESC, e.created_at DESC LIMIT 50`,
        )
        .all(viewerId, groupId),
    ).map((e) => ({
      id: String(e.id),
      description: String(e.description),
      amountPaise: Number(e.amount_paise),
      category: String(e.category),
      paidBy: String(e.paid_by),
      spentOn: String(e.spent_on),
      splitType: String(e.split_type),
      recurring: e.recurring_id != null,
      mySharePaise: e.my_share == null ? 0 : Number(e.my_share),
    }));

    const recentSettlements = rows<Row>(
      this.db.prepare("SELECT id, from_user, to_user, amount_paise, method, created_at FROM settlements WHERE group_id = ? ORDER BY created_at DESC LIMIT 20").all(groupId),
    ).map((s) => ({ id: String(s.id), from: String(s.from_user), to: String(s.to_user), amountPaise: Number(s.amount_paise), method: String(s.method), createdAt: String(s.created_at) }));

    return {
      id: String(g.id),
      name: String(g.name),
      emoji: String(g.emoji),
      members: members.map((m) => ({ ...m, balancePaise: net.get(m.id) ?? 0 })),
      myBalancePaise: net.get(viewerId) ?? 0,
      settlePlan: plan.map((p) => ({
        ...p,
        upiLink: byId.get(p.to)?.upiId ? upiPayLink({ vpa: byId.get(p.to)!.upiId!, name: byId.get(p.to)!.name, amountPaise: p.amountPaise, note: `SplitSmart: ${String(g.name)}` }) : null,
      })),
      // The "before" picture: what settling up would take without simplification.
      paymentsWithoutSimplifying: direct.length,
      directPayments: direct,
      expenses: recent,
      settlements: recentSettlements,
      recurring: this.listRecurring(groupId),
      totalSpentPaise: Number(row<Row>(this.db.prepare("SELECT COALESCE(sum(amount_paise),0) AS t FROM expenses WHERE group_id = ?").get(groupId))!.t),
    };
  }

  // ---- expenses ---------------------------------------------------------------

  /** Turns a split request into exact per-person paise, validating membership. */
  computeShares(groupId: string, total: number, split: SplitInput): Array<{ userId: string; amountPaise: number }> {
    const memberIds = new Set(this.members(groupId).map((m) => m.id));
    const check = (ids: string[]) => {
      if (ids.length === 0) throw new HttpError(400, "invalid_split", "Choose at least one person to split with.");
      for (const id of ids) if (!memberIds.has(id)) throw new HttpError(400, "invalid_split", "Everyone in the split must be in the group.");
      if (new Set(ids).size !== ids.length) throw new HttpError(400, "invalid_split", "Someone is listed twice.");
    };
    try {
      if (split.type === "equal") {
        check(split.userIds);
        const amounts = splitEqually(total, split.userIds.length);
        return split.userIds.map((userId, i) => ({ userId, amountPaise: amounts[i]! }));
      }
      if (split.type === "exact") {
        const ids = Object.keys(split.amounts);
        check(ids);
        const amounts = splitExact(total, ids.map((id) => split.amounts[id]!));
        return ids.map((userId, i) => ({ userId, amountPaise: amounts[i]! })).filter((s) => s.amountPaise > 0);
      }
      const ids = Object.keys(split.shares);
      check(ids);
      const amounts = splitByWeights(total, ids.map((id) => split.shares[id]!));
      return ids.map((userId, i) => ({ userId, amountPaise: amounts[i]! })).filter((s) => s.amountPaise > 0);
    } catch (e) {
      if (e instanceof SplitError) throw new HttpError(400, "invalid_split", e.message);
      throw e;
    }
  }

  addExpense(groupId: string, userId: string, input: ExpenseInput, idempotencyKey: string | null) {
    this.assertMember(groupId, userId);
    this.assertMember(groupId, input.paidBy);
    if (idempotencyKey) {
      const prior = row<Row>(this.db.prepare("SELECT id FROM expenses WHERE created_by = ? AND idempotency_key = ?").get(userId, idempotencyKey));
      if (prior) return { id: String(prior.id), replayed: true };
    }
    const shares = this.computeShares(groupId, input.amountPaise, input.split);
    const id = randomUUID();
    tx(this.db, () => {
      this.db
        .prepare("INSERT INTO expenses (id, group_id, paid_by, description, amount_paise, category, split_type, spent_on, created_by, idempotency_key) VALUES (?,?,?,?,?,?,?,?,?,?)")
        .run(id, groupId, input.paidBy, input.description, input.amountPaise, input.category, input.split.type, input.spentOn, userId, idempotencyKey);
      const ins = this.db.prepare("INSERT INTO expense_shares (expense_id, user_id, amount_paise) VALUES (?,?,?)");
      for (const s of shares) ins.run(id, s.userId, s.amountPaise);
    });
    return { id, replayed: false };
  }

  deleteExpense(groupId: string, userId: string, expenseId: string) {
    this.assertMember(groupId, userId);
    const r = this.db.prepare("DELETE FROM expenses WHERE id = ? AND group_id = ?").run(expenseId, groupId);
    if (r.changes === 0) throw new HttpError(404, "not_found", "Expense not found.");
  }

  // ---- settlements --------------------------------------------------------------

  recordSettlement(groupId: string, userId: string, s: { from: string; to: string; amountPaise: number; method: "upi" | "cash" }, idempotencyKey: string | null) {
    this.assertMember(groupId, userId);
    this.assertMember(groupId, s.from);
    this.assertMember(groupId, s.to);
    if (s.from === s.to) throw new HttpError(400, "invalid_settlement", "Choose two different people.");
    if (userId !== s.from && userId !== s.to) throw new HttpError(403, "forbidden", "Only the payer or the person paid can record a settlement.");
    if (idempotencyKey) {
      const prior = row<Row>(this.db.prepare("SELECT id FROM settlements WHERE created_by = ? AND idempotency_key = ?").get(userId, idempotencyKey));
      if (prior) return { id: String(prior.id), replayed: true };
    }
    const owed = -(this.net(groupId).get(s.from) ?? 0);
    if (s.amountPaise > Math.max(owed, 0)) {
      throw new HttpError(
        422,
        "overpayment",
        owed > 0 ? `That's more than ${this.user(s.from).name.split(" ")[0]} owes the group (${formatRupees(owed)}).` : `${this.user(s.from).name.split(" ")[0]} doesn't owe anything in this group.`,
      );
    }
    const id = randomUUID();
    this.db
      .prepare("INSERT INTO settlements (id, group_id, from_user, to_user, amount_paise, method, created_by, idempotency_key) VALUES (?,?,?,?,?,?,?,?)")
      .run(id, groupId, s.from, s.to, s.amountPaise, s.method, userId, idempotencyKey);
    return { id, replayed: false };
  }

  // ---- recurring bills --------------------------------------------------------------

  addRecurring(groupId: string, userId: string, b: { description: string; amountPaise: number; category: Category; paidBy: string; userIds: string[]; dayOfMonth: number }) {
    this.assertMember(groupId, userId);
    this.computeShares(groupId, b.amountPaise, { type: "equal", userIds: b.userIds }); // validates
    const today = this.now();
    // Start this month if the day hasn't passed yet, otherwise next month.
    let start = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}`;
    if (dueDate(start, b.dayOfMonth) < today.toISOString().slice(0, 10)) {
      const m = today.getUTCMonth() + 2;
      start = m === 13 ? `${today.getUTCFullYear() + 1}-01` : `${today.getUTCFullYear()}-${String(m).padStart(2, "0")}`;
    }
    const id = randomUUID();
    this.db
      .prepare("INSERT INTO recurring_bills (id, group_id, description, amount_paise, category, paid_by, split_user_ids, day_of_month, start_period) VALUES (?,?,?,?,?,?,?,?,?)")
      .run(id, groupId, b.description, b.amountPaise, b.category, b.paidBy, JSON.stringify(b.userIds), b.dayOfMonth, start);
    this.materializeRecurring(groupId);
    return id;
  }

  stopRecurring(groupId: string, userId: string, id: string) {
    this.assertMember(groupId, userId);
    this.db.prepare("UPDATE recurring_bills SET active = 0 WHERE id = ? AND group_id = ?").run(id, groupId);
  }

  listRecurring(groupId: string) {
    return rows<Row>(this.db.prepare("SELECT * FROM recurring_bills WHERE group_id = ? AND active = 1 ORDER BY day_of_month").all(groupId)).map((b) => ({
      id: String(b.id),
      description: String(b.description),
      amountPaise: Number(b.amount_paise),
      category: String(b.category),
      paidBy: String(b.paid_by),
      dayOfMonth: Number(b.day_of_month),
      nextDue: nextDue({ dayOfMonth: Number(b.day_of_month), startPeriod: String(b.start_period) }, this.now()),
    }));
  }

  /** Adds any recurring-bill occurrences that have come due. Safe to call repeatedly. */
  materializeRecurring(groupId: string): number {
    const bills = rows<Row>(this.db.prepare("SELECT * FROM recurring_bills WHERE group_id = ? AND active = 1").all(groupId));
    let added = 0;
    for (const b of bills) {
      const periods = duePeriods({ dayOfMonth: Number(b.day_of_month), startPeriod: String(b.start_period) }, this.now());
      const userIds = JSON.parse(String(b.split_user_ids)) as string[];
      const memberIds = new Set(this.members(groupId).map((m) => m.id));
      const splitWith = userIds.filter((u) => memberIds.has(u));
      if (splitWith.length === 0) continue;
      for (const p of periods) {
        const exists = this.db.prepare("SELECT 1 FROM expenses WHERE recurring_id = ? AND recurring_period = ?").get(String(b.id), p);
        if (exists) continue;
        const id = randomUUID();
        const amounts = splitEqually(Number(b.amount_paise), splitWith.length);
        tx(this.db, () => {
          this.db
            .prepare(
              "INSERT INTO expenses (id, group_id, paid_by, description, amount_paise, category, split_type, spent_on, created_by, recurring_id, recurring_period) VALUES (?,?,?,?,?,?,'equal',?,?,?,?)",
            )
            .run(id, groupId, String(b.paid_by), String(b.description), Number(b.amount_paise), String(b.category), dueDate(p, Number(b.day_of_month)), String(b.paid_by), String(b.id), p);
          const ins = this.db.prepare("INSERT INTO expense_shares (expense_id, user_id, amount_paise) VALUES (?,?,?)");
          splitWith.forEach((u, i) => ins.run(id, u, amounts[i]!));
        });
        added++;
      }
    }
    return added;
  }

  // ---- monthly summary ----------------------------------------------------------------

  /** Your share of spending across all groups for a month, by category, compared with the month before. */
  summary(userId: string, month: string) {
    const [y, m] = month.split("-").map(Number) as [number, number];
    const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
    const byCat = (mo: string) =>
      rows<Row>(
        this.db
          .prepare(
            `SELECT e.category, sum(s.amount_paise) AS amt FROM expenses e
               JOIN expense_shares s ON s.expense_id = e.id AND s.user_id = ?
               JOIN group_members gm ON gm.group_id = e.group_id AND gm.user_id = ?
              WHERE substr(e.spent_on, 1, 7) = ? GROUP BY e.category ORDER BY amt DESC`,
          )
          .all(userId, userId, mo),
      ).map((r) => ({ category: String(r.category), amountPaise: Number(r.amt) }));
    const current = byCat(month);
    const before = byCat(prev);
    const total = current.reduce((a, c) => a + c.amountPaise, 0);
    const prevTotal = before.reduce((a, c) => a + c.amountPaise, 0);
    const paid = Number(
      row<Row>(this.db.prepare("SELECT COALESCE(sum(amount_paise),0) AS t FROM expenses WHERE paid_by = ? AND substr(spent_on,1,7) = ?").get(userId, month))!.t,
    );
    const daily = rows<Row>(
      this.db
        .prepare(
          `SELECT e.spent_on AS d, sum(s.amount_paise) AS amt FROM expenses e JOIN expense_shares s ON s.expense_id = e.id AND s.user_id = ?
            WHERE substr(e.spent_on, 1, 7) = ? GROUP BY e.spent_on ORDER BY e.spent_on`,
        )
        .all(userId, month),
    ).map((r) => ({ date: String(r.d), amountPaise: Number(r.amt) }));
    return {
      month,
      yourSharePaise: total,
      youPaidPaise: paid,
      previousMonthSharePaise: prevTotal,
      changeRatio: prevTotal > 0 ? (total - prevTotal) / prevTotal : null,
      byCategory: current.map((c) => ({ ...c, share: total ? c.amountPaise / total : 0 })),
      daily,
    };
  }
}
