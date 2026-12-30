import assert from "node:assert/strict";
import {
  calculateSellerPayoutTransferAmounts,
  normalizeSellerPayoutType,
} from "@shared/payoutTransfer";

assert.equal(normalizeSellerPayoutType("Mobile Money"), "mobile_money");
assert.equal(normalizeSellerPayoutType("bank_transfer"), "bank_account");
assert.equal(normalizeSellerPayoutType("unknown"), null);

assert.deepEqual(
  calculateSellerPayoutTransferAmounts("100.00", "mobile_money"),
  {
    shareKobo: 10000,
    feeKobo: 100,
    amountKobo: 9900,
    shareGhs: "100.00",
    feeGhs: "1.00",
    amountSentGhs: "99.00",
  },
);
assert.equal(
  calculateSellerPayoutTransferAmounts("100", "mobile_money", "0").amountSentGhs,
  "99.00",
);
assert.equal(
  calculateSellerPayoutTransferAmounts("100", "bank_account").amountSentGhs,
  "92.00",
);
assert.equal(
  calculateSellerPayoutTransferAmounts("100", "mobile_money", "2.50").amountSentGhs,
  "97.50",
);
assert.throws(
  () => calculateSellerPayoutTransferAmounts("1", "mobile_money"),
  /too small to cover/,
);

console.log("payout-transfer.test passed");
