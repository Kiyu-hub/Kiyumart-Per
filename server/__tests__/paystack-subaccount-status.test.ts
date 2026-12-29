import assert from "node:assert/strict";
import { normalizePaystackSubaccountCode, readPaystackBoolean } from "../paystackSubaccountStatus";

assert.equal(normalizePaystackSubaccountCode(" acct_123abc "), "ACCT_123ABC");
assert.equal(readPaystackBoolean(true), true);
assert.equal(readPaystackBoolean("true"), true);
assert.equal(readPaystackBoolean(1), true);
assert.equal(readPaystackBoolean(false), false);
assert.equal(readPaystackBoolean("0"), false);
assert.equal(readPaystackBoolean(undefined), null);

console.log("paystack-subaccount-status.test passed");
