import assert from "node:assert/strict";
import { startMobileMoneyCharge, splitGroupBody, chargeBody, checkMobileMoneyCharge, getMomoStatusDuringOtpGrace } from "../momoCharge";
import { isInsufficientFundsReason } from "../../shared/paymentFailure";

type Call = { url: string; body: any };
function fakeFetch(responses: Array<(c: Call) => { status?: number; json: any }>) {
  const calls: Call[] = [];
  const impl = (async (url: any, init: any) => {
    const call = { url: String(url), body: init?.body ? JSON.parse(init.body) : null };
    calls.push(call);
    const r = responses[calls.length - 1](call);
    return { ok: (r.status ?? 200) < 400, status: r.status ?? 200, json: async () => r.json } as any;
  }) as typeof fetch;
  return { impl, calls };
}
const payload = {
  email: "b@x.test", amount: 252932, currency: "GHS",
  metadata: { orderIds: ["o1", "o2"], splitOrderIds: ["o1"], splitEnabled: true },
  split: { type: "flat", bearer_type: "account", currency: "GHS", subaccounts: [{ subaccount: "ACCT_a", share: 76440 }] },
};

async function main() {
  // split group body + charge body shapes
  const g = splitGroupBody(payload.split, "ref1");
  assert.equal(g.name, "KiyuMart checkout ref1");
  assert.equal(g.type, "flat"); assert.equal(g.bearer_type, "account"); assert.deepEqual(g.subaccounts, [{ subaccount: "ACCT_a", share: 76440 }]);
  const cb = chargeBody(payload, "ref1", "mtn", "0551234987", "SPL_x");
  assert.deepEqual(cb.mobile_money, { phone: "0551234987", provider: "mtn" }); assert.equal(cb.split_code, "SPL_x"); assert.equal(cb.amount, "252932");

  // happy path: split group created, charge sent with split_code
  {
    const f = fakeFetch([
      () => ({ json: { status: true, data: { split_code: "SPL_123" } } }),
      () => ({ json: { status: true, data: { reference: "km_ref", status: "pay_offline", display_text: "Approve on your phone" } } }),
    ]);
    const r = await startMobileMoneyCharge({ secretKey: "sk_test", payload: structuredClone(payload), provider: "mtn", phone: "0551234987", fetchImpl: f.impl });
    assert.equal(f.calls[0].url.endsWith("/split"), true);
    assert.equal(f.calls[1].url.endsWith("/charge"), true);
    assert.equal(f.calls[1].body.split_code, "SPL_123");
    assert.deepEqual(f.calls[1].body.metadata.splitOrderIds, ["o1"]);
    assert.equal(r.ok, true); assert.equal(r.status, "pay_offline"); assert.equal(r.splitUsed, true);
  }
  // split group fails -> charge without split, metadata marks no split-paid orders (held, never double paid)
  {
    const f = fakeFetch([
      () => ({ status: 400, json: { status: false, message: "Invalid subaccount" } }),
      () => ({ json: { status: true, data: { reference: "km_ref2", status: "pay_offline" } } }),
    ]);
    const r = await startMobileMoneyCharge({ secretKey: "sk_test", payload: structuredClone(payload), provider: "mtn", phone: "0551234987", fetchImpl: f.impl });
    assert.equal(f.calls[1].body.split_code, undefined);
    assert.deepEqual(f.calls[1].body.metadata.splitOrderIds, []);
    assert.equal(r.splitUsed, false); assert.equal(r.ok, true);
  }
  // charge refused with split -> retried once without split
  {
    const f = fakeFetch([
      () => ({ json: { status: true, data: { split_code: "SPL_9" } } }),
      () => ({ status: 400, json: { status: false, message: "Split error" } }),
      () => ({ json: { status: true, data: { reference: "km_ref3", status: "send_otp" } } }),
    ]);
    const r = await startMobileMoneyCharge({ secretKey: "sk_test", payload: structuredClone(payload), provider: "vod", phone: "0201234567", fetchImpl: f.impl });
    assert.equal(f.calls.length, 3); assert.equal(f.calls[2].body.split_code, undefined);
    assert.deepEqual(f.calls[2].body.metadata.splitOrderIds, []); assert.equal(r.status, "send_otp"); assert.equal(r.splitUsed, false);
  }
  // status check reads string metadata for the owner check
  {
    const f = fakeFetch([() => ({ json: { status: true, data: { status: "success", metadata: JSON.stringify({
      buyerId: "u1",
      orderId: "o1",
      orderIds: ["o1", "o2"],
      upgradeType: "seller_promotion",
      applicationId: "promo-1",
      sellerId: "u1",
    }), amount: 12500, currency: "GHS" } } })]);
    const c = await checkMobileMoneyCharge("sk_test", "km_ref", f.impl);
    assert.equal(c.status, "success"); assert.equal(c.buyerId, "u1"); assert.deepEqual(c.orderIds, ["o1", "o2"]);
    assert.equal(c.upgradeType, "seller_promotion");
    assert.equal(c.applicationId, "promo-1");
    assert.equal(c.sellerId, "u1");
    assert.equal(c.amount, 12500);
    assert.equal(c.currency, "GHS");
  }
  {
    const f = fakeFetch([
      () => ({
        json: {
          status: true,
          data: {
            status: "failed",
            gateway_response: "Insufficient balance",
            metadata: { orderIds: '["o1","o2"]' },
          },
        },
      }),
    ]);
    const c = await checkMobileMoneyCharge("sk_test", "km_ref", f.impl);
    assert.deepEqual(c.orderIds, ["o1", "o2"]);
    assert.match(c.displayText, /Insufficient balance/i);
  }
  assert.equal(isInsufficientFundsReason("Insufficient balance"), true);
  assert.equal(isInsufficientFundsReason("Your balance is too low"), true);
  assert.equal(isInsufficientFundsReason("Insufficient account balance"), true);
  assert.equal(isInsufficientFundsReason("Wallet balance is not enough for this transaction"), true);
  assert.equal(isInsufficientFundsReason("Available balance is below the required amount"), true);
  assert.equal(isInsufficientFundsReason("Insufficient stock"), false);
  assert.equal(isInsufficientFundsReason("Network timeout"), false);
  assert.equal(getMomoStatusDuringOtpGrace("failed", "Transaction declined", { expiresAt: 200, awaitingConfirmation: false }, 100), "send_otp");
  assert.equal(getMomoStatusDuringOtpGrace("failed", "Transaction declined", { expiresAt: 200, awaitingConfirmation: true }, 100), "pending");
  assert.equal(getMomoStatusDuringOtpGrace("failed", "Insufficient balance", { expiresAt: 200, awaitingConfirmation: true }, 100), "failed");
  assert.equal(getMomoStatusDuringOtpGrace("failed", "Transaction declined", { expiresAt: 100, awaitingConfirmation: true }, 100), "failed");
  console.log("momo-charge.test passed");
}
main().catch((e) => { console.error(e); process.exit(1); });
