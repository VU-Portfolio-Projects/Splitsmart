import { beforeEach, describe, expect, it } from "vitest";
import { login, register, runDaily, sessionUser, startDemo, switchDemoPerson } from "@/server/accounts";
import type { Db } from "@/server/db";
import { createDemoSandbox, DEMO_HOURS, DEMO_PASSWORD, type DemoKey } from "@/server/demo";
import { SplitService } from "@/server/service";
import { testDb } from "./pg";

let now: Date;
let db: Db;
let svc: SplitService;
let ids: Record<DemoKey, string>;

beforeEach(async () => {
  now = new Date("2026-10-08T06:00:00Z");
  db = await testDb();
  svc = new SplitService(db, () => now);
  ({ ids } = await createDemoSandbox(db, now));
});

const groupNamed = async (userId: string, prefix: string) => {
  const g = (await svc.listGroups(userId)).find((x) => x.name.startsWith(prefix))!;
  return svc.groupDetail(g.id, userId);
};

describe("groups and balances", () => {
  it("balances in every seeded group sum to zero", async () => {
    const groups = await svc.listGroups(ids.asha);
    expect(groups).toHaveLength(3);
    for (const g of groups) {
      const d = await svc.groupDetail(g.id, ids.asha);
      expect(d.members.reduce((a, m) => a + m.balancePaise, 0)).toBe(0);
    }
  });

  it("names seeded groups after the month they happened in", async () => {
    const names = (await svc.listGroups(ids.asha)).map((g) => g.name);
    expect(names).toContain("Goa, September");
    const flat = await groupNamed(ids.asha, "Flat");
    expect(flat.expenses.map((e) => e.description)).toEqual(expect.arrayContaining(["Rent, September", "Rent, October"]));
  });

  it("simplifies the Goa trip into fewer payments", async () => {
    const goa = await groupNamed(ids.asha, "Goa");
    expect(goa.settlePlan.length).toBeLessThan(goa.paymentsWithoutSimplifying);
    expect(goa.settlePlan.length).toBeLessThanOrEqual(4);
  });

  it("includes a UPI link when the person being paid has a UPI ID", async () => {
    const flat = await groupNamed(ids.asha, "Flat");
    const toAsha = flat.settlePlan.find((p) => p.to === ids.asha)!;
    expect(toAsha.upiLink).toMatch(/^upi:\/\/pay\?pa=asha\.rao%40okaxis/);
  });

  it("people outside a group can't see it", async () => {
    const flat = await groupNamed(ids.asha, "Flat");
    await expect(svc.groupDetail(flat.id, ids.kabir)).rejects.toMatchObject({ statusCode: 404 });
  });

  it("adds people by email, but only from the same demo copy", async () => {
    const other = await createDemoSandbox(db, now);
    const lunch = await groupNamed(ids.asha, "Team");
    await svc.addMemberByEmail(lunch.id, ids.asha, "rohan@splitsmart.app");
    const after = await svc.groupDetail(lunch.id, ids.asha);
    expect(after.members.map((m) => m.id)).toContain(ids.rohan);
    expect(after.members.map((m) => m.id)).not.toContain(other.ids.rohan);
    await expect(svc.addMemberByEmail(lunch.id, ids.asha, "nobody@example.com")).rejects.toMatchObject({ code: "user_not_found" });
  });
});

describe("expenses", () => {
  it("adds an expense with an exact split and is idempotent, even when retries race", async () => {
    const lunch = await groupNamed(ids.asha, "Team");
    const members = lunch.members.map((m) => m.id);
    expect((await svc.computeShares(lunch.id, 1000_00, { type: "equal", userIds: members })).map((s) => s.amountPaise)).toEqual([33334, 33333, 33333]);
    const body = { description: "Pizza", amountPaise: 1000_00, category: "food" as const, paidBy: ids.asha, spentOn: "2026-10-08", split: { type: "equal" as const, userIds: members } };
    const [r1, r2] = await Promise.all([svc.addExpense(lunch.id, ids.asha, body, "abcdefgh-1"), svc.addExpense(lunch.id, ids.asha, body, "abcdefgh-1")]);
    expect(r1.id).toBe(r2.id);
    expect([r1.replayed, r2.replayed].sort()).toEqual([false, true]);
    const after = await svc.groupDetail(lunch.id, ids.asha);
    expect(after.myBalancePaise - lunch.myBalancePaise).toBe(1000_00 - 33334);
    expect(after.expenses.filter((e) => e.description === "Pizza")).toHaveLength(1);
  });

  it("explains splits that don't add up", async () => {
    const lunch = await groupNamed(ids.asha, "Team");
    const [a, b] = lunch.members.map((m) => m.id) as [string, string];
    await expect(
      svc.addExpense(lunch.id, ids.asha, { description: "x", amountPaise: 500_00, category: "food", paidBy: a, spentOn: "2026-10-08", split: { type: "exact", amounts: { [a]: 100_00, [b]: 100_00 } } }, null),
    ).rejects.toThrow("short of the total");
  });

  it("deletes an expense and the balances follow", async () => {
    const lunch = await groupNamed(ids.asha, "Team");
    const coffee = lunch.expenses.find((e) => e.description === "Third Wave Coffee")!;
    await svc.deleteExpense(lunch.id, ids.asha, coffee.id);
    const after = await svc.groupDetail(lunch.id, ids.asha);
    expect(after.expenses.find((e) => e.id === coffee.id)).toBeUndefined();
    expect(after.myBalancePaise).toBe(lunch.myBalancePaise - (864_00 - 288_00));
  });
});

describe("settling up", () => {
  it("settling up the whole plan brings everyone to zero", async () => {
    let goa = await groupNamed(ids.asha, "Goa");
    for (const p of goa.settlePlan) {
      const r = await svc.recordSettlement(goa.id, p.from, { from: p.from, to: p.to, amountPaise: p.amountPaise, method: "upi" }, null);
      expect(r.replayed).toBe(false);
    }
    goa = await groupNamed(ids.asha, "Goa");
    expect(goa.members.every((m) => m.balancePaise === 0)).toBe(true);
    expect(goa.settlePlan).toEqual([]);
  });

  it("refuses to record someone paying more than they owe", async () => {
    const goa = await groupNamed(ids.asha, "Goa");
    const p = goa.settlePlan[0]!;
    await expect(svc.recordSettlement(goa.id, p.from, { from: p.from, to: p.to, amountPaise: p.amountPaise * 10, method: "cash" }, null)).rejects.toMatchObject({ code: "overpayment" });
  });

  it("two taps on \"I've paid\" at once can't pay twice", async () => {
    const goa = await groupNamed(ids.asha, "Goa");
    const p = goa.settlePlan.find((x) => x.from === ids.asha)!;
    const pay = () => svc.recordSettlement(goa.id, ids.asha, { from: p.from, to: p.to, amountPaise: p.amountPaise, method: "upi" }, null);
    const results = await Promise.allSettled([pay(), pay()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("only the payer or the person paid can record a payment", async () => {
    const goa = await groupNamed(ids.asha, "Goa");
    const p = goa.settlePlan.find((x) => x.from !== ids.asha && x.to !== ids.asha)!;
    await expect(svc.recordSettlement(goa.id, ids.asha, { from: p.from, to: p.to, amountPaise: p.amountPaise, method: "cash" }, null)).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe("monthly bills", () => {
  it("adds bills when they come due, once, including months nobody opened the app", async () => {
    const recurring = async () => (await groupNamed(ids.asha, "Flat")).expenses.filter((e) => e.recurring).length;
    expect(await recurring()).toBe(3); // August, September and October (due on the 5th)
    now = new Date("2026-12-06T06:00:00Z"); // nobody opened it in November
    expect(await recurring()).toBe(5);
    expect(await recurring()).toBe(5);
  });

  it("falls due on the Indian calendar day", async () => {
    const flat = await groupNamed(ids.asha, "Flat");
    now = new Date("2026-11-04T19:00:00Z"); // 00:30 on 5 November in India
    expect(await svc.materializeRecurring(flat.id)).toBe(1);
  });

  it("can be set up and stopped from the group", async () => {
    const lunch = await groupNamed(ids.asha, "Team");
    await svc.addRecurring(lunch.id, ids.asha, { description: "Cook", amountPaise: 6000_00, category: "food", paidBy: ids.asha, userIds: lunch.members.map((m) => m.id), dayOfMonth: 20 });
    let g = await groupNamed(ids.asha, "Team");
    expect(g.recurring).toHaveLength(1);
    expect(g.recurring[0]!.nextDue).toBe("2026-10-20");
    now = new Date("2026-10-21T06:00:00Z");
    g = await groupNamed(ids.asha, "Team");
    expect(g.expenses.filter((e) => e.description === "Cook")).toHaveLength(1);
    await svc.stopRecurring(g.id, ids.asha, g.recurring[0]!.id);
    now = new Date("2026-12-21T06:00:00Z");
    g = await groupNamed(ids.asha, "Team");
    expect(g.recurring).toHaveLength(0);
    expect(g.expenses.filter((e) => e.description === "Cook")).toHaveLength(1);
  });

  it("the daily schedule catches up groups nobody opened, and is idempotent", async () => {
    now = new Date("2026-11-06T06:00:00Z");
    expect((await runDaily(db, now)).billsAdded).toBe(1);
    expect((await runDaily(db, now)).billsAdded).toBe(0);
  });
});

describe("summary", () => {
  it("summarises your share of spending for a month", async () => {
    const s = await svc.summary(ids.asha, "2026-10");
    expect(s.yourSharePaise).toBe(s.byCategory.reduce((a, c) => a + c.amountPaise, 0));
    expect(s.byCategory[0]!.category).toBe("rent");
    expect(s.daily.every((d) => d.date.startsWith("2026-10"))).toBe(true);
  });
});

describe("accounts and the demo", () => {
  it("registers and signs in a real account", async () => {
    const id = await register(db, { name: "Dev Patel", email: "Dev@Example.com", password: "correct horse" });
    expect(await login(db, "dev@example.com", "correct horse")).toBe(id);
    await expect(login(db, "dev@example.com", "wrong password")).rejects.toMatchObject({ statusCode: 401 });
    await expect(register(db, { name: "Dev", email: "dev@example.com", password: "another one" })).rejects.toMatchObject({ code: "email_taken" });
    expect((await sessionUser(db, id))!.demo).toBeNull();
  });

  it("the demo logins open a fresh private copy every time", async () => {
    const a = await login(db, "rohan@splitsmart.app", DEMO_PASSWORD, now);
    const b = await login(db, "rohan@splitsmart.app", DEMO_PASSWORD, now);
    expect(a).not.toBe(b);
    const me = (await sessionUser(db, a, now))!;
    expect(me.name).toBe("Rohan Kulkarni");
    expect(me.demo!.people).toHaveLength(5);
    await expect(register(db, { name: "x", email: "asha@splitsmart.app", password: "12345678" })).rejects.toMatchObject({ code: "email_taken" });
  });

  it("switches person only inside your own demo copy", async () => {
    const mine = await startDemo(db, "asha", now);
    const me = (await sessionUser(db, mine, now))!;
    const kabir = me.demo!.people.find((p) => p.name.startsWith("Kabir"))!;
    expect(await switchDemoPerson(db, mine, kabir.id)).toBe(kabir.id);
    await expect(switchDemoPerson(db, mine, ids.kabir)).rejects.toMatchObject({ statusCode: 403 });
  });

  it("expired demo copies end the session and are deleted by the daily schedule", async () => {
    const later = new Date(now.getTime() + (DEMO_HOURS + 1) * 3_600_000);
    expect(await sessionUser(db, ids.asha, later)).toBeNull();
    expect((await runDaily(db, later)).demosDeleted).toBe(1);
    expect((await db.query("SELECT 1 FROM expenses")).rowCount).toBe(0);
  });
});
