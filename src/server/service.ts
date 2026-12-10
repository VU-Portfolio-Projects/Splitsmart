import { randomUUID } from "node:crypto";
import type { Db, Queryable } from "./db";
import { formatRupees, splitByWeights, splitEqually, splitExact, SplitError } from "@/lib/domain/money";
import { dueDate, duePeriods, nextDue, nextPeriod, periodOf } from "@/lib/domain/recurring";
import { directDebts, netBalances, simplify, type ExpenseLike, type SettlementLike } from "@/lib/domain/settle";
import { isValidVpa, upiPayLink } from "@/lib/domain/upi";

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

/** India Standard Time is UTC+5:30 all year. Bills fall due on the Indian calendar day. */
const IST_OFFSET_MS = 330 * 60_000;
export const indiaDate = (d: Date) => new Date(d.getTime() + IST_OFFSET_MS);

const toUser = (u: Row): UserPublic => ({ id: String(u.id), name: String(u.name), email: String(u.email), upiId: (u.upi_id as string | null) ?? null });
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));

export class SplitService {
  constructor(
    private readonly db: Db,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /** Today's date in India, as a Date whose UTC fields are the Indian calendar date. */
  private today() {
    return indiaDate(this.now());
  }

  // ---- users & groups -----------------------------------------------------

  async user(id: string, q: Queryable = this.db): Promise<UserPublic> {
    const u = (await q.query("SELECT id, name, email, upi_id FROM users WHERE id = $1", [id])).rows[0];
    if (!u) throw new HttpError(404, "not_found", "Account not found.");
    return toUser(u);
  }

  async updateUpi(userId: string, upiId: string | null) {
    if (upiId && !isValidVpa(upiId)) throw new HttpError(400, "invalid_upi", "That doesn't look like a UPI ID (for example, name@okbank).");
    await this.db.query("UPDATE users SET upi_id = $1 WHERE id = $2", [upiId, userId]);
    return this.user(userId);
  }

  async assertMember(groupId: string, userId: string, q: Queryable = this.db) {
    const ok = await q.query("SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2", [groupId, userId]);
    if (!ok.rowCount) throw new HttpError(404, "not_found", "Group not found.");
  }

  async members(groupId: string, q: Queryable = this.db): Promise<UserPublic[]> {
    const r = await q.query(
      "SELECT u.id, u.name, u.email, u.upi_id FROM group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = $1 ORDER BY m.joined_at, u.name",
      [groupId],
    );
    return r.rows.map(toUser);
  }

  async createGroup(userId: string, name: string, emoji: string, memberEmails: string[]) {
    const id = randomUUID();
    await this.db.transaction(async (q) => {
      await q.query("INSERT INTO groups (id, name, emoji, created_by) VALUES ($1, $2, $3, $4)", [id, name, emoji, userId]);
      await q.query("INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)", [id, userId]);
      for (const email of memberEmails) await this.addMemberByEmail(id, userId, email, q);
    });
    return this.groupDetail(id, userId);
  }

  /**
   * Adds someone by email. People in a visitor's demo copy only ever find the
   * other people in that same copy, and real accounts never find demo people.
   */
  async addMemberByEmail(groupId: string, byUserId: string, email: string, q: Queryable = this.db) {
    const u = (
      await q.query(
        `SELECT u.id FROM users u, users me
          WHERE me.id = $2 AND lower(u.email) = lower($1) AND u.demo_sandbox IS NOT DISTINCT FROM me.demo_sandbox`,
        [email.trim(), byUserId],
      )
    ).rows[0];
    if (!u) throw new HttpError(404, "user_not_found", `No SplitSmart account uses ${email.trim()}. Ask them to sign up first.`);
    await q.query("INSERT INTO group_members (group_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [groupId, String(u.id)]);
  }

  async listGroups(userId: string) {
    const groups = (
      await this.db.query(
        `SELECT g.id, g.name, g.emoji, (SELECT max(spent_on) FROM expenses e WHERE e.group_id = g.id) AS last_activity
           FROM groups g JOIN group_members m ON m.group_id = g.id
          WHERE m.user_id = $1
          ORDER BY last_activity DESC NULLS LAST, g.created_at DESC`,
        [userId],
      )
    ).rows;
    const out = [];
    for (const g of groups) {
      const id = String(g.id);
      await this.materializeRecurring(id);
      const net = await this.net(id);
      out.push({
        id,
        name: String(g.name),
        emoji: String(g.emoji),
        memberCount: net.size,
        myBalancePaise: net.get(userId) ?? 0,
        lastActivity: (g.last_activity as string | null) ?? null,
      });
    }
    // Materialising a bill can change the latest activity; keep the order honest.
    return out.sort((a, b) => (b.lastActivity ?? "").localeCompare(a.lastActivity ?? ""));
  }

  // ---- balances -------------------------------------------------------------

  private async ledger(groupId: string, q: Queryable = this.db): Promise<{ expenses: ExpenseLike[]; settlements: SettlementLike[] }> {
    const shareRows = (
      await q.query(
        "SELECT e.id, e.paid_by, s.user_id, s.amount_paise FROM expenses e JOIN expense_shares s ON s.expense_id = e.id WHERE e.group_id = $1 ORDER BY e.created_at, s.user_id",
        [groupId],
      )
    ).rows;
    const byExpense = new Map<string, ExpenseLike>();
    for (const r of shareRows) {
      const e = byExpense.get(String(r.id)) ?? { paidBy: String(r.paid_by), shares: [] };
      e.shares.push({ userId: String(r.user_id), amountPaise: Number(r.amount_paise) });
      byExpense.set(String(r.id), e);
    }
    const settlements = (await q.query("SELECT from_user, to_user, amount_paise FROM settlements WHERE group_id = $1 ORDER BY created_at", [groupId])).rows.map((s) => ({
      fromUser: String(s.from_user),
      toUser: String(s.to_user),
      amountPaise: Number(s.amount_paise),
    }));
    return { expenses: [...byExpense.values()], settlements };
  }

  private async net(groupId: string, q: Queryable = this.db) {
    const { expenses, settlements } = await this.ledger(groupId, q);
    return netBalances((await this.members(groupId, q)).map((m) => m.id), expenses, settlements);
  }

  async groupDetail(groupId: string, viewerId: string) {
    await this.assertMember(groupId, viewerId);
    await this.materializeRecurring(groupId);
    const g = (await this.db.query("SELECT id, name, emoji FROM groups WHERE id = $1", [groupId])).rows[0]!;
    const members = await this.members(groupId);
    const byId = new Map(members.map((m) => [m.id, m]));
    const { expenses, settlements } = await this.ledger(groupId);
    const net = netBalances(members.map((m) => m.id), expenses, settlements);
    const plan = simplify(net);
    const direct = directDebts(expenses, settlements);

    const recent = (
      await this.db.query(
        `SELECT e.id, e.description, e.amount_paise, e.category, e.paid_by, e.spent_on, e.split_type, e.recurring_id,
                (SELECT amount_paise FROM expense_shares s WHERE s.expense_id = e.id AND s.user_id = $1) AS my_share
           FROM expenses e WHERE e.group_id = $2 ORDER BY e.spent_on DESC, e.created_at DESC LIMIT 50`,
        [viewerId, groupId],
      )
    ).rows.map((e) => ({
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

    const recentSettlements = (
      await this.db.query("SELECT id, from_user, to_user, amount_paise, method, created_at FROM settlements WHERE group_id = $1 ORDER BY created_at DESC LIMIT 20", [groupId])
    ).rows.map((s) => ({ id: String(s.id), from: String(s.from_user), to: String(s.to_user), amountPaise: Number(s.amount_paise), method: String(s.method), createdAt: iso(s.created_at) }));

    const total = (await this.db.query<{ t: number }>("SELECT COALESCE(sum(amount_paise), 0)::int8 AS t FROM expenses WHERE group_id = $1", [groupId])).rows[0]!.t;

    return {
      id: String(g.id),
      name: String(g.name),
      emoji: String(g.emoji),
      members: members.map((m) => ({ ...m, balancePaise: net.get(m.id) ?? 0 })),
      myBalancePaise: net.get(viewerId) ?? 0,
      settlePlan: plan.map((p) => {
        const to = byId.get(p.to);
        return { ...p, upiLink: to?.upiId ? upiPayLink({ vpa: to.upiId, name: to.name, amountPaise: p.amountPaise, note: `SplitSmart: ${String(g.name)}` }) : null };
      }),
      // The "before" picture: what settling up would take without simplification.
      paymentsWithoutSimplifying: direct.length,
      directPayments: direct,
      expenses: recent,
      settlements: recentSettlements,
      recurring: await this.listRecurring(groupId),
      totalSpentPaise: Number(total),
    };
  }

  // ---- expenses ---------------------------------------------------------------

  /** Turns a split request into exact per-person paise, validating membership. */
  async computeShares(groupId: string, total: number, split: SplitInput, q: Queryable = this.db): Promise<Array<{ userId: string; amountPaise: number }>> {
    const memberIds = new Set((await this.members(groupId, q)).map((m) => m.id));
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

  async addExpense(groupId: string, userId: string, input: ExpenseInput, idempotencyKey: string | null) {
    await this.assertMember(groupId, userId);
    await this.assertMember(groupId, input.paidBy);
    if (idempotencyKey) {
      const prior = (await this.db.query("SELECT id FROM expenses WHERE created_by = $1 AND idempotency_key = $2", [userId, idempotencyKey])).rows[0];
      if (prior) return { id: String(prior.id), replayed: true };
    }
    const shares = await this.computeShares(groupId, input.amountPaise, input.split);
    const id = randomUUID();
    return this.db.transaction(async (q) => {
      // A retry racing the first attempt hits the unique key and becomes a replay.
      const ins = await q.query(
        `INSERT INTO expenses (id, group_id, paid_by, description, amount_paise, category, split_type, spent_on, created_by, idempotency_key)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT ON CONSTRAINT expenses_idempotent DO NOTHING RETURNING id`,
        [id, groupId, input.paidBy, input.description, input.amountPaise, input.category, input.split.type, input.spentOn, userId, idempotencyKey],
      );
      if (!ins.rowCount) {
        const prior = (await q.query("SELECT id FROM expenses WHERE created_by = $1 AND idempotency_key = $2", [userId, idempotencyKey])).rows[0]!;
        return { id: String(prior.id), replayed: true };
      }
      for (const s of shares) await q.query("INSERT INTO expense_shares (expense_id, user_id, amount_paise) VALUES ($1,$2,$3)", [id, s.userId, s.amountPaise]);
      return { id, replayed: false };
    });
  }

  async deleteExpense(groupId: string, userId: string, expenseId: string) {
    await this.assertMember(groupId, userId);
    const r = await this.db.query("DELETE FROM expenses WHERE id = $1 AND group_id = $2", [expenseId, groupId]);
    if (r.rowCount === 0) throw new HttpError(404, "not_found", "Expense not found.");
  }

  // ---- settlements --------------------------------------------------------------

  async recordSettlement(groupId: string, userId: string, s: { from: string; to: string; amountPaise: number; method: "upi" | "cash" }, idempotencyKey: string | null) {
    await this.assertMember(groupId, userId);
    await this.assertMember(groupId, s.from);
    await this.assertMember(groupId, s.to);
    if (s.from === s.to) throw new HttpError(400, "invalid_settlement", "Choose two different people.");
    if (userId !== s.from && userId !== s.to) throw new HttpError(403, "forbidden", "Only the payer or the person paid can record a settlement.");
    return this.db.transaction(async (q) => {
      // Lock the group so two "I've paid" taps can't both pass the overpayment check.
      await q.query("SELECT 1 FROM groups WHERE id = $1 FOR UPDATE", [groupId]);
      if (idempotencyKey) {
        const prior = (await q.query("SELECT id FROM settlements WHERE created_by = $1 AND idempotency_key = $2", [userId, idempotencyKey])).rows[0];
        if (prior) return { id: String(prior.id), replayed: true };
      }
      const owed = -((await this.net(groupId, q)).get(s.from) ?? 0);
      if (s.amountPaise > Math.max(owed, 0)) {
        const first = (await this.user(s.from, q)).name.split(" ")[0];
        throw new HttpError(422, "overpayment", owed > 0 ? `That's more than ${first} owes the group (${formatRupees(owed)}).` : `${first} doesn't owe anything in this group.`);
      }
      const id = randomUUID();
      await q.query(
        "INSERT INTO settlements (id, group_id, from_user, to_user, amount_paise, method, created_by, idempotency_key) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
        [id, groupId, s.from, s.to, s.amountPaise, s.method, userId, idempotencyKey],
      );
      return { id, replayed: false };
    });
  }

  // ---- recurring bills --------------------------------------------------------------

  async addRecurring(groupId: string, userId: string, b: { description: string; amountPaise: number; category: Category; paidBy: string; userIds: string[]; dayOfMonth: number }) {
    await this.assertMember(groupId, userId);
    await this.assertMember(groupId, b.paidBy);
    await this.computeShares(groupId, b.amountPaise, { type: "equal", userIds: b.userIds }); // validates
    const today = this.today();
    // Start this month if the day hasn't passed yet, otherwise next month.
    let start = periodOf(today);
    if (dueDate(start, b.dayOfMonth) < today.toISOString().slice(0, 10)) start = nextPeriod(start);
    const id = randomUUID();
    await this.db.query(
      "INSERT INTO recurring_bills (id, group_id, description, amount_paise, category, paid_by, split_user_ids, day_of_month, start_period) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
      [id, groupId, b.description, b.amountPaise, b.category, b.paidBy, b.userIds, b.dayOfMonth, start],
    );
    await this.materializeRecurring(groupId);
    return id;
  }

  async stopRecurring(groupId: string, userId: string, id: string) {
    await this.assertMember(groupId, userId);
    const r = await this.db.query("UPDATE recurring_bills SET active = false WHERE id = $1 AND group_id = $2", [id, groupId]);
    if (r.rowCount === 0) throw new HttpError(404, "not_found", "Monthly bill not found.");
  }

  async listRecurring(groupId: string) {
    const today = this.today();
    return (await this.db.query("SELECT * FROM recurring_bills WHERE group_id = $1 AND active ORDER BY day_of_month, created_at", [groupId])).rows.map((b) => ({
      id: String(b.id),
      description: String(b.description),
      amountPaise: Number(b.amount_paise),
      category: String(b.category),
      paidBy: String(b.paid_by),
      dayOfMonth: Number(b.day_of_month),
      splitWith: (b.split_user_ids as string[]).length,
      nextDue: nextDue({ dayOfMonth: Number(b.day_of_month), startPeriod: String(b.start_period) }, today),
    }));
  }

  /**
   * Adds any monthly-bill occurrences that have come due, including months
   * nobody opened the app. Called on every read of a group and by the daily
   * schedule. Safe to run any number of times, concurrently: each occurrence has
   * a (bill, month) key the database refuses to repeat.
   */
  async materializeRecurring(groupId: string): Promise<number> {
    const bills = (await this.db.query("SELECT * FROM recurring_bills WHERE group_id = $1 AND active", [groupId])).rows;
    if (bills.length === 0) return 0;
    const today = this.today();
    const memberIds = new Set((await this.members(groupId)).map((m) => m.id));
    let added = 0;
    for (const b of bills) {
      const periods = duePeriods({ dayOfMonth: Number(b.day_of_month), startPeriod: String(b.start_period) }, today);
      if (periods.length === 0) continue;
      const existing = new Set(
        (await this.db.query<{ p: string }>("SELECT recurring_period AS p FROM expenses WHERE recurring_id = $1", [String(b.id)])).rows.map((r) => r.p),
      );
      const splitWith = (b.split_user_ids as string[]).filter((u) => memberIds.has(u));
      if (splitWith.length === 0) continue;
      const amounts = splitEqually(Number(b.amount_paise), splitWith.length);
      for (const p of periods) {
        if (existing.has(p)) continue;
        const id = randomUUID();
        const inserted = await this.db.transaction(async (q) => {
          const ins = await q.query(
            `INSERT INTO expenses (id, group_id, paid_by, description, amount_paise, category, split_type, spent_on, created_by, recurring_id, recurring_period)
             VALUES ($1,$2,$3,$4,$5,$6,'equal',$7,$8,$9,$10) ON CONFLICT ON CONSTRAINT expenses_recurring_once DO NOTHING RETURNING id`,
            [id, groupId, String(b.paid_by), String(b.description), Number(b.amount_paise), String(b.category), dueDate(p, Number(b.day_of_month)), String(b.paid_by), String(b.id), p],
          );
          if (!ins.rowCount) return false;
          for (const [i, u] of splitWith.entries()) await q.query("INSERT INTO expense_shares (expense_id, user_id, amount_paise) VALUES ($1,$2,$3)", [id, u, amounts[i]!]);
          return true;
        });
        if (inserted) added++;
      }
    }
    return added;
  }

  /** The daily schedule's catch-up: every group with an active monthly bill. */
  async materializeAllRecurring(): Promise<number> {
    const groups = (await this.db.query<{ group_id: string }>("SELECT DISTINCT group_id FROM recurring_bills WHERE active")).rows;
    let added = 0;
    for (const g of groups) added += await this.materializeRecurring(g.group_id);
    return added;
  }

  // ---- monthly summary ----------------------------------------------------------------

  /** Your share of spending across all groups for a month, by category, compared with the month before. */
  async summary(userId: string, month: string) {
    // Bring every group's monthly bills up to date first, so the summary never misses one.
    const mine = (await this.db.query<{ group_id: string }>("SELECT group_id FROM group_members WHERE user_id = $1", [userId])).rows;
    for (const g of mine) await this.materializeRecurring(g.group_id);

    const [y, m] = month.split("-").map(Number) as [number, number];
    const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
    const byCat = async (mo: string) =>
      (
        await this.db.query(
          `SELECT e.category, sum(s.amount_paise)::int8 AS amt FROM expenses e
             JOIN expense_shares s ON s.expense_id = e.id AND s.user_id = $1
             JOIN group_members gm ON gm.group_id = e.group_id AND gm.user_id = $1
            WHERE to_char(e.spent_on, 'YYYY-MM') = $2 GROUP BY e.category ORDER BY amt DESC, e.category`,
          [userId, mo],
        )
      ).rows.map((r) => ({ category: String(r.category), amountPaise: Number(r.amt) }));
    const current = await byCat(month);
    const before = await byCat(prev);
    const total = current.reduce((a, c) => a + c.amountPaise, 0);
    const prevTotal = before.reduce((a, c) => a + c.amountPaise, 0);
    const paid = (
      await this.db.query<{ t: number }>(
        `SELECT COALESCE(sum(e.amount_paise), 0)::int8 AS t FROM expenses e
           JOIN group_members gm ON gm.group_id = e.group_id AND gm.user_id = $1
          WHERE e.paid_by = $1 AND to_char(e.spent_on, 'YYYY-MM') = $2`,
        [userId, month],
      )
    ).rows[0]!.t;
    const daily = (
      await this.db.query(
        `SELECT e.spent_on AS d, sum(s.amount_paise)::int8 AS amt FROM expenses e
           JOIN expense_shares s ON s.expense_id = e.id AND s.user_id = $1
          WHERE to_char(e.spent_on, 'YYYY-MM') = $2 GROUP BY e.spent_on ORDER BY e.spent_on`,
        [userId, month],
      )
    ).rows.map((r) => ({ date: String(r.d), amountPaise: Number(r.amt) }));
    return {
      month,
      yourSharePaise: total,
      youPaidPaise: Number(paid),
      previousMonthSharePaise: prevTotal,
      changeRatio: prevTotal > 0 ? (total - prevTotal) / prevTotal : null,
      byCategory: current.map((c) => ({ ...c, share: total ? c.amountPaise / total : 0 })),
      daily,
    };
  }

  /** The current month in India, "YYYY-MM". */
  currentMonth() {
    return periodOf(this.today());
  }
}
