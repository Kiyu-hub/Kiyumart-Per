import assert from "node:assert/strict";
import { getReceiptFollowUp } from "../../shared/orderReceiptFollowUp";

const now = new Date("2026-12-09T12:00:00.000Z");
const history = (toStatus: string, createdAt: string, reason?: string) => [
  { toStatus, createdAt, reason },
];

const thirdParty = {
  status: "external_dispatch_arranged",
  paymentStatus: "paid",
  deliveryMethod: "rider",
  externalDeliveryType: "third_party",
};

assert.equal(
  getReceiptFollowUp(thirdParty, history("external_dispatch_arranged", "2026-12-09T09:01:00.000Z"), now),
  null,
  "third-party delivery does not enter the queue before three hours",
);
assert.deepEqual(
  getReceiptFollowUp(thirdParty, history("external_dispatch_arranged", "2026-12-09T09:00:00.000Z"), now),
  {
    kind: "third_party_delivery",
    label: "Third-party delivery receipt",
    startedAt: "2026-12-09T09:00:00.000Z",
    dueAt: "2026-12-09T12:00:00.000Z",
    thresholdHours: 3,
    overdueByMs: 0,
  },
);

assert.equal(
  getReceiptFollowUp(
    { status: "in_transit", paymentStatus: "paid", deliveryMethod: "bus" },
    history("in_transit", "2026-12-07T12:01:00.000Z", "bus_stage:IN_TRANSIT_BUS"),
    now,
  ),
  null,
  "bus delivery does not enter the queue before 48 hours",
);
assert.equal(
  getReceiptFollowUp(
    { status: "in_transit", paymentStatus: "paid", deliveryMethod: "bus" },
    history("in_transit", "2026-12-07T12:00:00.000Z", "bus_stage:IN_TRANSIT_BUS"),
    now,
  )?.thresholdHours,
  48,
);
assert.equal(
  getReceiptFollowUp(
    { status: "ready", paymentStatus: "paid", deliveryMethod: "pickup" },
    history("ready", "2026-12-07T12:00:00.000Z"),
    now,
  )?.kind,
  "pickup",
);
assert.equal(
  getReceiptFollowUp(
    { ...thirdParty, paymentStatus: "pending" },
    history("external_dispatch_arranged", "2026-12-09T08:00:00.000Z"),
    now,
  ),
  null,
);
assert.equal(
  getReceiptFollowUp(
    { ...thirdParty, status: "completed" },
    history("external_dispatch_arranged", "2026-12-09T08:00:00.000Z"),
    now,
  ),
  null,
);

console.log("order-receipt-follow-up.test passed");
