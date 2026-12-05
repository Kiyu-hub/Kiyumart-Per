import assert from "node:assert/strict";
import { isTruthyFlag, readOrderIdList, readPaystackMetadata, processPaystackChargeSuccess } from "../payments";

async function main() {
  assert.equal(isTruthyFlag("false"), false);
  assert.equal(isTruthyFlag(false), false);
  assert.equal(isTruthyFlag("true"), true);
  assert.deepEqual(readOrderIdList('["a","b"]'), ["a", "b"]);
  assert.deepEqual(readOrderIdList("a, b"), ["a", "b"]);
  assert.deepEqual(readOrderIdList(undefined), []);
  assert.deepEqual(readPaystackMetadata('{"orderId":"o1"}'), { orderId: "o1" });
  assert.deepEqual(readPaystackMetadata("not json"), {});

  // Single-shop payment whose metadata came back with isMultiVendor as text "false"
  const updated: any[] = [];
  const created: any[] = [];
  const order = { id: "o1", buyerId: "b1", status: "pending", paymentStatus: "pending", total: "100.00", currency: "GHS" };
  const storage: any = {
    getTransactionByReference: async () => null,
    getOrder: async (id: string) => (id === "o1" ? { ...order } : null),
    createTransaction: async (t: any) => created.push(t),
    updateOrder: async (id: string, patch: any) => updated.push({ id, patch }),
    clearCart: async () => {},
    createCommissionWithEarning: async () => ({ commission: { id: "c1", orderId: "o1", sellerId: "s1" } }),
    ensureAutomaticSellerPayoutForCommission: async () => null,
    getUsersByRole: async () => [],
    getStoreByPrimarySeller: async () => null,
  };
  await processPaystackChargeSuccess(
    { reference: "ref1", amount: 10000, currency: "GHS", status: "success", metadata: { orderId: "o1", isMultiVendor: "false" } },
    storage,
    null,
  ).catch(() => {});
  assert.ok(created.length === 1, "transaction recorded for the single order");
  assert.equal(created[0].orderId, "o1");
  assert.ok(updated.some((u) => u.id === "o1" && u.patch.paymentStatus === "completed"), "order marked paid");
  console.log("paystack-metadata.test passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
