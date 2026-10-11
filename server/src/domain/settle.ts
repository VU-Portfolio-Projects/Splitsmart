/**
 * Balances and settling up.
 *
 * A group's history is a list of expenses (someone paid, several people owe a
 * share) and settlements (someone paid someone back). From those we get each
 * person's net balance: positive means the group owes them, negative means
 * they owe the group. Settling up means finding payments that bring every
 * balance to zero.
 *
 * Finding the absolute minimum number of payments is NP-hard (it contains
 * subset-sum). The greedy approach below — repeatedly match the person owed
 * the most with the person who owes the most — never needs more than n−1
 * payments for n people with non-zero balances, and in practice is usually
 * optimal. We also check for exact pairs first, which the greedy pass can miss.
 */

export interface Share {
  userId: string;
  amountPaise: number;
}

export interface ExpenseLike {
  paidBy: string;
  shares: Share[];
}

export interface SettlementLike {
  fromUser: string;
  toUser: string;
  amountPaise: number;
}

export interface Payment {
  from: string;
  to: string;
  amountPaise: number;
}

export function netBalances(members: string[], expenses: ExpenseLike[], settlements: SettlementLike[]): Map<string, number> {
  const net = new Map(members.map((m) => [m, 0]));
  const add = (u: string, v: number) => net.set(u, (net.get(u) ?? 0) + v);
  for (const e of expenses) {
    for (const s of e.shares) {
      if (s.userId === e.paidBy) continue;
      add(e.paidBy, s.amountPaise);
      add(s.userId, -s.amountPaise);
    }
  }
  for (const s of settlements) {
    add(s.fromUser, s.amountPaise);
    add(s.toUser, -s.amountPaise);
  }
  return net;
}

/** The payments people would make if everyone simply paid back whoever paid for them. */
export function directDebts(expenses: ExpenseLike[], settlements: SettlementLike[]): Payment[] {
  const owed = new Map<string, number>(); // "debtor→creditor" → paise
  const key = (a: string, b: string) => `${a}→${b}`;
  const bump = (from: string, to: string, v: number) => {
    // Net off the opposite direction first.
    const back = owed.get(key(to, from)) ?? 0;
    if (back > 0) {
      const used = Math.min(back, v);
      owed.set(key(to, from), back - used);
      v -= used;
    }
    if (v > 0) owed.set(key(from, to), (owed.get(key(from, to)) ?? 0) + v);
  };
  for (const e of expenses) for (const s of e.shares) if (s.userId !== e.paidBy) bump(s.userId, e.paidBy, s.amountPaise);
  for (const s of settlements) bump(s.toUser, s.fromUser, s.amountPaise);
  return [...owed.entries()]
    .filter(([, v]) => v > 0)
    .map(([k, v]) => {
      const [from, to] = k.split("→") as [string, string];
      return { from, to, amountPaise: v };
    });
}

export function simplify(net: Map<string, number>): Payment[] {
  const creditors = [...net].filter(([, v]) => v > 0).map(([u, v]) => ({ u, v }));
  const debtors = [...net].filter(([, v]) => v < 0).map(([u, v]) => ({ u, v: -v }));
  const payments: Payment[] = [];

  // Exact matches first: one payment clears two people at once.
  for (const d of debtors) {
    const c = creditors.find((c) => c.v === d.v && c.v > 0);
    if (c && d.v > 0) {
      payments.push({ from: d.u, to: c.u, amountPaise: d.v });
      c.v = 0;
      d.v = 0;
    }
  }

  const byAmountThenId = (a: { u: string; v: number }, b: { u: string; v: number }) => b.v - a.v || a.u.localeCompare(b.u);
  for (;;) {
    const c = creditors.filter((x) => x.v > 0).sort(byAmountThenId)[0];
    const d = debtors.filter((x) => x.v > 0).sort(byAmountThenId)[0];
    if (!c || !d) break;
    const amount = Math.min(c.v, d.v);
    payments.push({ from: d.u, to: c.u, amountPaise: amount });
    c.v -= amount;
    d.v -= amount;
  }
  return payments;
}
