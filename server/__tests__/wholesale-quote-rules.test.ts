import test from "node:test";
import assert from "node:assert/strict";
import { effectiveWholesaleQuoteStatus, isValidWholesaleQuantity, parseWholesaleMoney } from "../wholesaleQuoteRules";

test("wholesale quantity respects seller minimum and integer limit", () => {
  assert.equal(isValidWholesaleQuantity("10", 10), true);
  assert.equal(isValidWholesaleQuantity(10000, 10), true);
  assert.equal(isValidWholesaleQuantity(9, 10), false);
  assert.equal(isValidWholesaleQuantity("10.5", 10), false);
  assert.equal(isValidWholesaleQuantity(10001, 10), false);
});

test("wholesale quote money accepts GHS amounts with at most two decimals", () => {
  assert.equal(parseWholesaleMoney("150"), 150);
  assert.equal(parseWholesaleMoney("150.25"), 150.25);
  assert.equal(parseWholesaleMoney("-1"), null);
  assert.equal(parseWholesaleMoney("1.234"), null);
  assert.equal(parseWholesaleMoney(""), null);
});

test("only unaccepted quotes expire; paid and checked-out requests keep their status", () => {
  const now = Date.parse("2026-12-28T00:00:00Z");
  assert.equal(effectiveWholesaleQuoteStatus({ status: "quoted", quoteExpiresAt: new Date(now - 1) }, false, now), "expired");
  assert.equal(effectiveWholesaleQuoteStatus({ status: "quoted", orderId: "order-1", quoteExpiresAt: new Date(now - 1) }, false, now, true), "quoted");
  assert.equal(effectiveWholesaleQuoteStatus({ status: "quoted", orderId: "order-1", quoteExpiresAt: new Date(now - 1) }, false, now, false), "expired");
  assert.equal(effectiveWholesaleQuoteStatus({ status: "sent" }, true, now), "paid");
});
