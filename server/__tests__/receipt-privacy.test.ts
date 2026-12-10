import test from "node:test";
import assert from "node:assert/strict";
import {
  canAccessOrderReceipt,
  isPaidOrderReceipt,
  receiptListScopeFor,
  receiptPayloadFor,
} from "../receiptPrivacy";

const order = { buyerId: "b1", sellerId: "s1", riderId: "r1", paymentStatus: "paid" };
const payload = {
  order: { id: "o1" },
  financial: { subtotal: 100, total: 112, sellerPaidAmount: 90, platformCommissionAmount: 10, platformAmount: 22, commissionRate: 10, commissionStatus: "paid" },
  parties: {
    buyer: { id: "b1", name: "Abena", email: "abena@example.test", phone: "0240000001" },
    seller: { id: "s1", name: "Ama", email: "ama@example.test", phone: "0240000002", storeName: "Amira" },
    rider: { id: "r1", name: "Kofi", email: "kofi@example.test", phone: "0240000003" },
  },
  statusTimeline: [{ toStatus: "packaged", changedBy: "s1", changedByRole: "seller", at: "2026-12-06" }],
};

test("buyer sees what they paid, but no commission, no seller or rider contact details, no staff ids", () => {
  const out: any = receiptPayloadFor(payload, order, { id: "b1", role: "buyer" });
  assert.equal(out.financial.total, 112);
  assert.equal(out.financial.sellerPaidAmount, undefined);
  assert.equal(out.financial.platformCommissionAmount, undefined);
  assert.equal(out.financial.commissionRate, undefined);
  assert.deepEqual(out.parties.seller, { id: "s1", name: "Ama", storeName: "Amira" });
  assert.deepEqual(out.parties.rider, { id: "r1", name: "Kofi" });
  assert.equal(out.parties.buyer.email, "abena@example.test");
  assert.equal(out.statusTimeline[0].changedBy, undefined);
  assert.equal(out.statusTimeline[0].changedByRole, "seller");
});

test("seller of the order sees their payout and the buyer's name and phone, not the buyer's email", () => {
  const out: any = receiptPayloadFor(payload, order, { id: "s1", role: "seller" });
  assert.equal(out.financial.sellerPaidAmount, 90);
  assert.deepEqual(out.parties.buyer, { id: "b1", name: "Abena", phone: "0240000001" });
  assert.equal(out.parties.rider.email, undefined);
});

test("rider sees no commission and no emails", () => {
  const out: any = receiptPayloadFor(payload, order, { id: "r1", role: "rider" });
  assert.equal(out.financial.platformAmount, undefined);
  assert.equal(out.parties.buyer.email, undefined);
  assert.equal(out.parties.seller.email, undefined);
});

test("admins see the full receipt", () => {
  assert.deepEqual(receiptPayloadFor(payload, order, { id: "a1", role: "super_admin" }), payload);
});

test("only people on the order (or staff) can open the receipt; sellers who buy can open their own", () => {
  assert.equal(canAccessOrderReceipt(order, { id: "b1", role: "buyer" }), true);
  assert.equal(canAccessOrderReceipt(order, { id: "x9", role: "buyer" }), false);
  assert.equal(canAccessOrderReceipt(order, { id: "x9", role: "seller" }), false);
  assert.equal(canAccessOrderReceipt({ ...order, buyerId: "s2" }, { id: "s2", role: "seller" }), true);
  assert.equal(canAccessOrderReceipt(order, { id: "x9", role: "agent" }), false);
  assert.equal(canAccessOrderReceipt(order, { id: "a1", role: "admin" }), true);
});

test("personal receipt lists use buyer orders for every role while work dashboards retain their role scope", () => {
  for (const role of ["admin", "super_admin", "agent", "seller"]) {
    assert.equal(receiptListScopeFor(role, true), "buyer");
  }
  assert.equal(receiptListScopeFor("seller"), "seller_or_buyer");
  assert.equal(receiptListScopeFor("rider"), "rider");
  assert.equal(receiptListScopeFor("agent"), "buyer");
});

test("receipt payment status recognizes only successful payments", () => {
  assert.equal(isPaidOrderReceipt("paid"), true);
  assert.equal(isPaidOrderReceipt("successful"), true);
  assert.equal(isPaidOrderReceipt("pending"), false);
  assert.equal(isPaidOrderReceipt("failed"), false);
});
