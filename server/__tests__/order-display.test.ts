import { strict as assert } from "node:assert";
import { groupOrdersByCheckoutSession } from "../../shared/orderCheckoutGrouping";
import { orderFlow, stepIndex, stepLabel } from "../../shared/orderSteps";

function run() {
  const unpaidOrder = { id: "unpaid", status: "processing", paymentStatus: "pending", deliveryMethod: "rider" };
  const flow = orderFlow(unpaidOrder, false);

  assert.equal(stepIndex(unpaidOrder, flow), -2);
  assert.equal(stepLabel(unpaidOrder, false), "Payment required");
  assert.equal(stepIndex({ ...unpaidOrder, status: "cancelled" }, flow), -1);
  assert.equal(stepIndex({ ...unpaidOrder, paymentStatus: "completed" }, flow), 1);
  assert.equal(stepLabel({ ...unpaidOrder, status: "cancelled" }, false), "Cancelled");
  assert.equal(stepLabel({ id: "legacy", status: "pending", deliveryMethod: "rider" }, false), "Payment required");

  const groups = groupOrdersByCheckoutSession([
    { id: "parcel-1", checkoutSessionId: "checkout-1" },
    { id: "parcel-2", checkoutSessionId: "checkout-1" },
    { id: "parcel-1", checkoutSessionId: "checkout-1" },
    { id: "legacy-1" },
    { id: "legacy-2" },
  ]);

  assert.equal(groups.length, 3);
  assert.deepEqual(groups[0].orders.map((order) => order.id), ["parcel-1", "parcel-2"]);
  assert.deepEqual(groups.slice(1).map((group) => group.orders[0].id), ["legacy-1", "legacy-2"]);
  console.log("order-display.test passed");
}

run();
