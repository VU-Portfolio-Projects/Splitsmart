import { beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { openDb } from "../src/db.js";
import { DEMO_PASSWORD, seed } from "../src/seed.js";

let now = new Date("2026-10-08T06:00:00Z");
let app: ReturnType<typeof buildApp>["app"];

beforeEach(() => {
  now = new Date("2026-10-08T06:00:00Z");
  const db = openDb(":memory:");
  seed(db, now);
  app = buildApp({ db, jwtSecret: "test", now: () => now }).app;
});

async function login(email: string) {
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: DEMO_PASSWORD } });
  const { token, user } = r.json();
  return { headers: { authorization: `Bearer ${token}` }, user };
}

const groupNamed = async (h: Record<string, string>, name: string) => {
  const { groups } = (await app.inject({ url: "/groups", headers: h })).json();
  const g = groups.find((x: { name: string }) => x.name.startsWith(name));
  return (await app.inject({ url: `/groups/${g.id}`, headers: h })).json();
};

describe("SplitSmart API", () => {
  it("balances in every seeded group sum to zero", async () => {
    const asha = await login("asha@splitsmart.app");
    const { groups } = (await app.inject({ url: "/groups", headers: asha.headers })).json();
    expect(groups.length).toBe(3);
    for (const g of groups) {
      const d = (await app.inject({ url: `/groups/${g.id}`, headers: asha.headers })).json();
      expect(d.members.reduce((a: number, m: { balancePaise: number }) => a + m.balancePaise, 0)).toBe(0);
    }
  });

  it("simplifies the Goa trip into fewer payments", async () => {
    const asha = await login("asha@splitsmart.app");
    const goa = await groupNamed(asha.headers, "Goa");
    expect(goa.settlePlan.length).toBeLessThan(goa.paymentsWithoutSimplifying);
    expect(goa.settlePlan.length).toBeLessThanOrEqual(4);
  });

  it("includes a UPI link when the person being paid has a UPI ID", async () => {
    const asha = await login("asha@splitsmart.app");
    const flat = await groupNamed(asha.headers, "Flat");
    const toAsha = flat.settlePlan.find((p: { to: string }) => p.to === asha.user.id);
    expect(toAsha.upiLink).toMatch(/^upi:\/\/pay\?pa=asha\.rao%40okaxis/);
  });

  it("adds an expense, previews the exact split, and is idempotent", async () => {
    const asha = await login("asha@splitsmart.app");
    const lunch = await groupNamed(asha.headers, "Team");
    const ids = lunch.members.map((m: { id: string }) => m.id);
    const preview = await app.inject({ method: "POST", url: `/groups/${lunch.id}/split-preview`, headers: asha.headers, payload: { amountPaise: 1000_00, split: { type: "equal", userIds: ids } } });
    expect(preview.json().shares.map((s: { amountPaise: number }) => s.amountPaise)).toEqual([33334, 33333, 33333]);
    const body = { description: "Pizza", amountPaise: 1000_00, category: "food", paidBy: asha.user.id, spentOn: "2026-10-08", split: { type: "equal", userIds: ids } };
    const h = { ...asha.headers, "idempotency-key": "abcdefgh-1" };
    const r1 = await app.inject({ method: "POST", url: `/groups/${lunch.id}/expenses`, headers: h, payload: body });
    const r2 = await app.inject({ method: "POST", url: `/groups/${lunch.id}/expenses`, headers: h, payload: body });
    expect([r1.statusCode, r2.statusCode]).toEqual([201, 200]);
    expect(r1.json().id).toBe(r2.json().id);
    expect(r1.json().group.myBalancePaise - lunch.myBalancePaise).toBe(1000_00 - 33334);
  });

  it("explains splits that don't add up", async () => {
    const asha = await login("asha@splitsmart.app");
    const lunch = await groupNamed(asha.headers, "Team");
    const [a, b] = lunch.members.map((m: { id: string }) => m.id);
    const r = await app.inject({
      method: "POST",
      url: `/groups/${lunch.id}/expenses`,
      headers: asha.headers,
      payload: { description: "x", amountPaise: 500_00, category: "food", paidBy: a, spentOn: "2026-10-08", split: { type: "exact", amounts: { [a]: 100_00, [b]: 100_00 } } },
    });
    expect(r.statusCode).toBe(400);
    expect(r.json().error.message).toContain("short of the total");
  });

  it("settling up the whole plan brings everyone to zero", async () => {
    const asha = await login("asha@splitsmart.app");
    let goa = await groupNamed(asha.headers, "Goa");
    for (const p of goa.settlePlan) {
      const payer = goa.members.find((m: { id: string }) => m.id === p.from);
      const who = await login(payer.email);
      const r = await app.inject({ method: "POST", url: `/groups/${goa.id}/settlements`, headers: who.headers, payload: { from: p.from, to: p.to, amountPaise: p.amountPaise, method: "upi" } });
      expect(r.statusCode).toBe(201);
    }
    goa = await groupNamed(asha.headers, "Goa");
    expect(goa.members.every((m: { balancePaise: number }) => m.balancePaise === 0)).toBe(true);
    expect(goa.settlePlan).toEqual([]);
  });

  it("refuses to record someone paying more than they owe", async () => {
    const asha = await login("asha@splitsmart.app");
    const goa = await groupNamed(asha.headers, "Goa");
    const p = goa.settlePlan[0];
    const payer = await login(goa.members.find((m: { id: string }) => m.id === p.from).email);
    const r = await app.inject({ method: "POST", url: `/groups/${goa.id}/settlements`, headers: payer.headers, payload: { from: p.from, to: p.to, amountPaise: p.amountPaise * 10, method: "cash" } });
    expect(r.statusCode).toBe(422);
    expect(r.json().error.code).toBe("overpayment");
  });

  it("people outside a group can't see it", async () => {
    const asha = await login("asha@splitsmart.app");
    const flat = await groupNamed(asha.headers, "Flat");
    const kabir = await login("kabir@splitsmart.app");
    expect((await app.inject({ url: `/groups/${flat.id}`, headers: kabir.headers })).statusCode).toBe(404);
  });

  it("adds recurring bills when they come due, once", async () => {
    const asha = await login("asha@splitsmart.app");
    const flat = await groupNamed(asha.headers, "Flat");
    const wifi = () => flat.expenses.filter((e: { recurring: boolean }) => e.recurring).length;
    expect(wifi()).toBe(3); // August, September and October (due on the 5th)
    now = new Date("2026-11-06T06:00:00Z");
    const later = await groupNamed(asha.headers, "Flat");
    await groupNamed(asha.headers, "Flat");
    expect(later.expenses.filter((e: { recurring: boolean }) => e.recurring).length).toBe(4);
    expect((await groupNamed(asha.headers, "Flat")).expenses.filter((e: { recurring: boolean }) => e.recurring).length).toBe(4);
  });

  it("summarises your share of spending for a month", async () => {
    const asha = await login("asha@splitsmart.app");
    const s = (await app.inject({ url: "/summary?month=2026-10", headers: asha.headers })).json();
    expect(s.yourSharePaise).toBe(s.byCategory.reduce((a: number, c: { amountPaise: number }) => a + c.amountPaise, 0));
    expect(s.byCategory[0].category).toBe("rent");
  });
});
