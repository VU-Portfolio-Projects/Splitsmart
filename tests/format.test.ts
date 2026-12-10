import { describe, expect, it } from "vitest";
import { balanceWords, initials, parseRupees, rupees, rupeesShort } from "@/lib/format";

describe("formatting", () => {
  it("formats paise with Indian grouping", () => {
    expect(rupees(12345678)).toBe("₹1,23,456.78");
    expect(rupees(-50)).toBe("−₹0.50");
    expect(rupeesShort(4776411)).toBe("₹47,764");
  });

  it("parses what people type into amount fields", () => {
    expect(parseRupees("1,250.5")).toBe(125050);
    expect(parseRupees("₹ 300")).toBe(30000);
    expect(parseRupees("0.01")).toBe(1);
    expect(parseRupees("12.345")).toBeNull();
    expect(parseRupees("0")).toBeNull();
    expect(parseRupees("abc")).toBeNull();
    expect(parseRupees("")).toBeNull();
  });

  it("describes balances in words, not just colour", () => {
    expect(balanceWords(100)).toEqual({ label: "you're owed", tone: "owed" });
    expect(balanceWords(-1)).toEqual({ label: "you owe", tone: "owe" });
    expect(balanceWords(0).label).toBe("all settled");
    expect(initials("Asha Rao")).toBe("AR");
  });
});

describe("dates", () => {
  it("never shifts a calendar day, whatever the time zone", async () => {
    const { shortDate, monthName, todayInIndia, shiftMonth } = await import("@/lib/format");
    expect(shortDate("2026-10-05")).toBe("5 Oct");
    expect(monthName("2026-12")).toBe("December 2026");
    expect(todayInIndia(new Date("2026-11-04T19:00:00Z"))).toBe("2026-11-05");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
});
