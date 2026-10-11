import assert from "node:assert/strict";
import { test } from "node:test";
import { balanceWords, initials, parseRupees, rupees, rupeesShort } from "./format.ts";

test("formats paise with Indian grouping", () => {
  assert.equal(rupees(12345678), "₹1,23,456.78");
  assert.equal(rupees(-50), "−₹0.50");
  assert.equal(rupeesShort(4776411), "₹47,764");
});

test("parses what people type into amount fields", () => {
  assert.equal(parseRupees("1,250.5"), 125050);
  assert.equal(parseRupees("₹ 300"), 30000);
  assert.equal(parseRupees("0.01"), 1);
  assert.equal(parseRupees("12.345"), null);
  assert.equal(parseRupees("0"), null);
  assert.equal(parseRupees("abc"), null);
  assert.equal(parseRupees(""), null);
});

test("describes balances in words, not just colour", () => {
  assert.deepEqual(balanceWords(100), { label: "you're owed", tone: "owed" });
  assert.deepEqual(balanceWords(-1), { label: "you owe", tone: "owe" });
  assert.equal(balanceWords(0).label, "all settled");
  assert.equal(initials("Asha Rao"), "AR");
});
