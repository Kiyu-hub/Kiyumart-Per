import assert from "node:assert/strict";
import {
  formatPaystackSplitShare,
  getPaystackMainAccountShare,
} from "../../shared/paystackSplitDisplay";

assert.equal(formatPaystackSplitShare("flat", 1234, "GHS").includes("12.34"), true);
assert.equal(formatPaystackSplitShare("percentage", 25, "GHS"), "25%");
assert.equal(formatPaystackSplitShare("flat", null, "GHS"), "Share unavailable");
assert.equal(getPaystackMainAccountShare("flat", [1234]), "Transaction remainder");
assert.equal(getPaystackMainAccountShare("percentage", [25, 30]), "45%");
assert.equal(getPaystackMainAccountShare("percentage", [null]), "Unavailable");
assert.equal(getPaystackMainAccountShare("percentage", [110]), "Invalid split");

console.log("paystack-split-display.test passed");
