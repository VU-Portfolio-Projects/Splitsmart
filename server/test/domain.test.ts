import { describe, expect, it } from "vitest";
import { splitByWeights, splitEqually, splitExact, SplitError } from "../src/domain/money.js";
import { duePeriods, nextDue } from "../src/domain/recurring.js";
import { directDebts, netBalances, simplify, type ExpenseLike } from "../src/domain/settle.js";
import { upiPayLink } from "../src/domain/upi.js";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("splitting money", () => {
  it("₹100 three ways adds up to exactly ₹100", () => {
    expect(splitEqually(100_00, 3)).toEqual([3334, 3333, 3333]);
  });

  it("never loses or invents a paisa, whatever the inputs", () => {
    for (let i = 0; i < 2000; i++) {
      const total = Math.floor(Math.random() * 10_000_000);
      const weights = Array.from({ length: 1 + Math.floor(Math.random() * 12) }, () => Math.floor(Math.random() * 5));
      if (sum(weights) === 0) weights[0] = 1;
      const shares = splitByWeights(total, weights);
      expect(sum(shares)).toBe(total);
      shares.forEach((s, j) => {
        expect(Number.isInteger(s)).toBe(true);
        expect(Math.abs(s - (total * weights[j]!) / sum(weights))).toBeLessThan(1);
      });
    }
  });

  it("splits by shares (2:1:1)", () => {
    expect(splitByWeights(1000_00, [2, 1, 1])).toEqual([500_00, 250_00, 250_00]);
  });

  it("explains exact amounts that don't add up", () => {
    expect(() => splitExact(1000_00, [400_00, 500_00])).toThrow("₹900.00, ₹100.00 short of the total");
    expect(() => splitExact(1000_00, [600_00, 500_00])).toThrow("₹100.00 more than the total");
  });

  it("rejects nonsense", () => {
    expect(() => splitByWeights(100, [])).toThrow(SplitError);
    expect(() => splitByWeights(100, [0, 0])).toThrow(SplitError);
    expect(() => splitByWeights(100, [-1, 2])).toThrow(SplitError);
  });
});

describe("settling up", () => {
  const people = ["a", "b", "c", "d", "e"];

  function randomGroup(n: number): ExpenseLike[] {
    return Array.from({ length: n }, () => {
      const paidBy = people[Math.floor(Math.random() * people.length)]!;
      const among = people.filter(() => Math.random() < 0.7);
      if (among.length === 0) among.push(paidBy);
      const amounts = splitEqually(Math.floor(Math.random() * 500_000) + 100, among.length);
      return { paidBy, shares: among.map((userId, i) => ({ userId, amountPaise: amounts[i]! })) };
    });
  }

  it("balances always sum to zero", () => {
    for (let i = 0; i < 300; i++) expect(sum([...netBalances(people, randomGroup(20), []).values()])).toBe(0);
  });

  it("the simplified plan settles everyone exactly, in at most n−1 payments", () => {
    for (let i = 0; i < 500; i++) {
      const net = netBalances(people, randomGroup(1 + Math.floor(Math.random() * 30)), []);
      const plan = simplify(net);
      const after = netBalances(people, [], plan.map((p) => ({ fromUser: p.from, toUser: p.to, amountPaise: p.amountPaise })));
      for (const p of people) expect((net.get(p) ?? 0) + (after.get(p) ?? 0)).toBe(0);
      const nonZero = [...net.values()].filter((v) => v !== 0).length;
      expect(plan.length).toBeLessThanOrEqual(Math.max(nonZero - 1, 0));
      expect(plan.every((p) => p.amountPaise > 0 && p.from !== p.to)).toBe(true);
    }
  });

  it("is never worse than everyone paying back whoever paid for them", () => {
    for (let i = 0; i < 300; i++) {
      const ex = randomGroup(15);
      expect(simplify(netBalances(people, ex, [])).length).toBeLessThanOrEqual(Math.max(directDebts(ex, []).length, 0) || 0);
    }
  });

  it("collapses a chain: A owes B, B owes C → A pays C", () => {
    const ex: ExpenseLike[] = [
      { paidBy: "b", shares: [{ userId: "a", amountPaise: 500 }] },
      { paidBy: "c", shares: [{ userId: "b", amountPaise: 500 }] },
    ];
    expect(directDebts(ex, [])).toHaveLength(2);
    expect(simplify(netBalances(["a", "b", "c"], ex, []))).toEqual([{ from: "a", to: "c", amountPaise: 500 }]);
  });

  it("settlements reduce what's owed", () => {
    const ex: ExpenseLike[] = [{ paidBy: "a", shares: [{ userId: "b", amountPaise: 1000 }] }];
    const net = netBalances(["a", "b"], ex, [{ fromUser: "b", toUser: "a", amountPaise: 400 }]);
    expect(net.get("a")).toBe(600);
    expect(net.get("b")).toBe(-600);
  });
});

describe("UPI links", () => {
  it("builds a link UPI apps can read", () => {
    const link = upiPayLink({ vpa: "asha.rao@okaxis", name: "Asha Rao", amountPaise: 123456, note: "SplitSmart: Flat 302" });
    expect(link).toBe("upi://pay?pa=asha.rao%40okaxis&pn=Asha%20Rao&am=1234.56&cu=INR&tn=SplitSmart%3A%20Flat%20302");
  });
  it("refuses bad UPI IDs and amounts", () => {
    expect(() => upiPayLink({ vpa: "not an id", name: "x", amountPaise: 100, note: "" })).toThrow("UPI ID");
    expect(() => upiPayLink({ vpa: "a@ok", name: "x", amountPaise: 0, note: "" })).toThrow();
  });
});

describe("recurring bills", () => {
  const bill = { dayOfMonth: 5, startPeriod: "2026-07" };
  it("adds every month that has come due, including ones nobody opened the app for", () => {
    expect(duePeriods(bill, new Date("2026-10-04T12:00:00Z"))).toEqual(["2026-07", "2026-08", "2026-09"]);
    expect(duePeriods(bill, new Date("2026-10-05T12:00:00Z"))).toEqual(["2026-07", "2026-08", "2026-09", "2026-10"]);
  });
  it("rolls over the year", () => {
    expect(duePeriods({ dayOfMonth: 1, startPeriod: "2026-11" }, new Date("2027-01-02T00:00:00Z"))).toEqual(["2026-11", "2026-12", "2027-01"]);
    expect(nextDue({ dayOfMonth: 1, startPeriod: "2026-11" }, new Date("2026-12-15T00:00:00Z"))).toBe("2027-01-01");
  });
});
