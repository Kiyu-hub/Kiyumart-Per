import assert from "node:assert/strict";
import { storage } from "../storage";

const check = (payout: any, setup: any) => (storage as any).hasVerifiedSellerPayoutEvidence(payout, setup);
const momoVerified = { hasVerifiedBankSetup: false, hasVerifiedMobileSetup: true, hasVerifiedSetup: true };

// Mobile Money seller paid by Paystack split: no transfer receipt, must still count as paid
assert.equal(check({ status: "completed", bankDetails: { settlementMode: "split" } }, momoVerified), true);
assert.equal(check({ status: "completed", bankDetails: { paidBySplit: true } }, { ...momoVerified, hasVerifiedMobileSetup: false, hasVerifiedSetup: false }), true);
// Older row whose marker was overwritten to "transfer" but kept the split note
assert.equal(
  check({ status: "completed", bankDetails: { settlementMode: "transfer" }, notes: "Seller share for order #1 paid by Paystack split to Mobile Money" }, momoVerified),
  true,
);
// A real transfer payout with no receipt is still not evidence
assert.equal(check({ status: "completed", bankDetails: { settlementMode: "transfer" }, notes: "queued for Paystack mobile money transfer" }, momoVerified), false);
// Transfer receipt counts
assert.equal(check({ status: "completed", bankDetails: { transferReference: "TRF_x" } }, momoVerified), true);

console.log("split-payout-evidence.test passed");
process.exit(0);
