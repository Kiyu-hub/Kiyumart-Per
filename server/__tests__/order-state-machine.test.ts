import { assertCanTransition, getAllowedTransitions } from "../services/orderStateMachine";

async function run() {
  const baseOrder: any = {
    id: "o-1",
    status: "delivering",
    paymentStatus: "completed",
    riderId: "r-1",
  };

  // Canonicalization: legacy "delivering" should behave as "en_route".
  const allowedForRider = getAllowedTransitions(baseOrder, "rider");
  if (!allowedForRider.includes("delivered")) {
    throw new Error("Expected rider to be allowed to move delivering/en_route -> delivered");
  }

  // Guard: invalid transition should fail.
  const invalid = assertCanTransition({
    order: { ...baseOrder, status: "pending", paymentStatus: "pending" },
    targetStatus: "delivered",
    actorId: "r-1",
    actorRole: "rider",
  });
  if (invalid.valid) {
    throw new Error("Expected pending -> delivered to be rejected");
  }

  const sellerReady = assertCanTransition({
    order: { ...baseOrder, status: "processing", paymentStatus: "completed", riderId: null },
    targetStatus: "ready",
    actorId: "s-1",
    actorRole: "seller",
  });
  if (!sellerReady.valid) {
    throw new Error("Expected processing -> ready to be allowed for seller");
  }

  // The shop books the Yango/Bolt rider for its own delivery orders.
  const ext = { ...baseOrder, status: "ready", deliveryMethod: "rider", sellerId: "s-1", riderId: null };
  const ctxExtra: any = { isExternalRiderSystemEnabled: true };
  const ownBook = assertCanTransition({ order: ext, targetStatus: "external_dispatch_arranged", actorId: "s-1", actorRole: "seller", ...ctxExtra });
  if (!ownBook.valid) throw new Error("Expected seller to arrange delivery for own order: " + ownBook.error);
  const otherBook = assertCanTransition({ order: ext, targetStatus: "external_dispatch_arranged", actorId: "s-2", actorRole: "seller", ...ctxExtra });
  if (otherBook.valid) throw new Error("Expected another seller to be blocked");
  const busBook = assertCanTransition({ order: { ...ext, externalDeliveryType: "bus", externalDeliveryByBus: true }, targetStatus: "external_dispatch_arranged", actorId: "s-1", actorRole: "seller", ...ctxExtra });
  if (!busBook.valid) throw new Error("Expected seller to book the VIP bus for own order: " + busBook.error);
  const onWay = assertCanTransition({ order: { ...ext, status: "external_dispatch_arranged" }, targetStatus: "en_route", actorId: "s-1", actorRole: "seller", ...ctxExtra });
  if (!onWay.valid) throw new Error("Expected seller to mark own arranged delivery on the way: " + onWay.error);

  console.log("✅ order-state-machine.test passed");
}

run().catch((err) => {
  console.error("❌ order-state-machine.test failed", err);
  throw err;
});
