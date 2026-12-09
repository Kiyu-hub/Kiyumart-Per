export type ReceiptFollowUpKind = "third_party_delivery" | "regional_bus" | "pickup";

export interface ReceiptFollowUp {
  kind: ReceiptFollowUpKind;
  label: string;
  startedAt: string;
  dueAt: string;
  thresholdHours: number;
  overdueByMs: number;
}

interface FollowUpOrder {
  status?: string | null;
  paymentStatus?: string | null;
  deliveryMethod?: string | null;
  externalDeliveryType?: string | null;
  externalDeliveryByBus?: boolean | null;
  deliveredAt?: string | Date | null;
  updatedAt?: string | Date | null;
}

interface OrderHistoryEntry {
  toStatus?: string | null;
  reason?: string | null;
  createdAt?: string | Date | null;
  metadata?: unknown;
}

const HOUR_MS = 60 * 60 * 1000;
const PAID_STATUSES = new Set(["paid", "completed", "success", "successful"]);
const CLOSED_STATUSES = new Set(["completed", "cancelled", "refunded", "disputed"]);

function normalize(value?: string | null): string {
  return String(value || "").trim().toLowerCase();
}

function timestamp(value?: string | Date | null): number | null {
  if (!value) return null;
  const parsed = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

function latestHistoryTimestamp(
  history: OrderHistoryEntry[],
  matches: (entry: OrderHistoryEntry) => boolean,
): number | null {
  return history.reduce<number | null>((latest, entry) => {
    if (!matches(entry)) return latest;
    const at = timestamp(entry.createdAt);
    return at !== null && (latest === null || at > latest) ? at : latest;
  }, null);
}

export function getReceiptFollowUp(
  order: FollowUpOrder,
  history: OrderHistoryEntry[],
  now: Date = new Date(),
): ReceiptFollowUp | null {
  const status = normalize(order.status);
  if (!PAID_STATUSES.has(normalize(order.paymentStatus)) || CLOSED_STATUSES.has(status)) return null;

  const method = normalize(order.deliveryMethod);
  const deliveryType = normalize(order.externalDeliveryType);
  const isPickup = ["pickup", "store_pickup", "store pickup"].includes(method);
  const isBus =
    method === "bus" ||
    order.externalDeliveryByBus === true ||
    ["bus", "vip bus", "vip_bus"].includes(deliveryType);

  let kind: ReceiptFollowUpKind;
  let label: string;
  let thresholdHours: number;
  let startedAt: number | null;

  if (isPickup) {
    if (!["ready", "ready_for_pickup"].includes(status)) return null;
    kind = "pickup";
    label = "Pickup confirmation";
    thresholdHours = 48;
    startedAt = latestHistoryTimestamp(history, (entry) =>
      ["ready", "ready_for_pickup"].includes(normalize(entry.toStatus)),
    );
  } else if (isBus) {
    if (!["assigned", "rider_arrived", "picked_up", "in_transit", "en_route", "delivered"].includes(status)) {
      return null;
    }
    kind = "regional_bus";
    label = "Regional bus receipt";
    thresholdHours = 48;
    startedAt =
      latestHistoryTimestamp(history, (entry) =>
        normalize(entry.reason) === "bus_stage:in_transit_bus" ||
        ["in_transit", "en_route"].includes(normalize(entry.toStatus)),
      ) ??
      latestHistoryTimestamp(history, (entry) => normalize(entry.reason) === "bus_transport_proof_submitted");
  } else if (deliveryType === "third_party") {
    if (!["external_dispatch_arranged", "assigned", "rider_arrived", "picked_up", "in_transit", "en_route", "delivered"].includes(status)) {
      return null;
    }
    kind = "third_party_delivery";
    label = "Third-party delivery receipt";
    thresholdHours = 3;
    startedAt = latestHistoryTimestamp(
      history,
      (entry) =>
        normalize(entry.reason) === "external_delivery_arranged" ||
        normalize(entry.toStatus) === "external_dispatch_arranged",
    );
  } else {
    return null;
  }

  startedAt ??=
    timestamp(order.deliveredAt) ??
    timestamp(order.updatedAt);
  if (startedAt === null) return null;

  const nowMs = now.getTime();
  const dueAt = startedAt + thresholdHours * HOUR_MS;
  if (!Number.isFinite(nowMs) || nowMs < dueAt) return null;

  return {
    kind,
    label,
    startedAt: new Date(startedAt).toISOString(),
    dueAt: new Date(dueAt).toISOString(),
    thresholdHours,
    overdueByMs: nowMs - dueAt,
  };
}
