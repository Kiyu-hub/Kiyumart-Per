import type { Order } from "@shared/schema";

export type CanonicalOrderStatus =
  | "created"
  | "searching_rider"
  | "confirmed"
  | "packaged"
  | "ready"
  | "external_dispatch_arranged"
  | "processing"
  | "assigned"
  | "rider_arrived"
  | "picked_up"
  | "in_transit"
  | "en_route"
  | "delivered"
  | "completed"
  | "cancelled"
  | "disputed";
// Legacy aliases accepted as input for backward compatibility.
export type OrderStatus = CanonicalOrderStatus | "delivering" | "pending";
export type PaymentStatus = "pending" | "processing" | "completed" | "failed" | "refunded";
export type UserRole = "super_admin" | "admin" | "seller" | "buyer" | "rider" | "agent" | "pickup_agent";

export interface TransitionContext {
  order: Order;
  targetStatus: OrderStatus;
  actorId: string;
  actorRole: UserRole;
  reason?: string;
  isExternalRiderSystemEnabled?: boolean;
}

export interface TransitionRule {
  allowedRoles: UserRole[];
  preconditions: Array<(ctx: TransitionContext) => { valid: boolean; error?: string }>;
  sideEffects?: Array<(order: Order) => Partial<Order>>;
}

export interface TransitionError {
  code: "invalid_transition" | "role_violation" | "precondition_failed" | "payment_required";
  message: string;
  details?: Record<string, any>;
}

export function canonicalizeOrderStatus(status?: string | null): CanonicalOrderStatus {
  const s = (status || "").toLowerCase().trim();
  if (s === "pending") return "created";
  if (s === "created") return "created";
  if (s === "ready_for_pickup") return "ready";
  if (s === "assigned_to_rider") return "assigned";
  if (s === "out_for_delivery") return "en_route";
  if (s === "delivering") return "en_route";
  if (s === "in_transit") return "in_transit";
  if (!s) return "created";
  return s as CanonicalOrderStatus;
}

export function toStorageOrderStatus(status: OrderStatus): string {
  const normalized = canonicalizeOrderStatus(status);
  if (normalized === "created") return "pending";
  return normalized;
}

const isExternallyDispatchedDelivery = (ctx: TransitionContext) =>
  ctx.isExternalRiderSystemEnabled === true &&
  String(ctx.order.deliveryMethod || "").toLowerCase().trim() !== "pickup";

const TRANSITION_RULES: Record<CanonicalOrderStatus, Partial<Record<CanonicalOrderStatus, TransitionRule>>> = {
  created: {
    searching_rider: {
      allowedRoles: ["admin", "super_admin", "seller"],
      preconditions: [
        (ctx) => ({
          valid: !isExternallyDispatchedDelivery(ctx),
          error: "Rider matching is disabled while the External Rider System is enabled",
        }),
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before rider matching starts",
        }),
      ],
      sideEffects: [],
    },
    confirmed: {
      allowedRoles: ["seller", "admin", "super_admin"],
      preconditions: [],
      sideEffects: [],
    },
    processing: {
      allowedRoles: ["seller", "admin", "super_admin"],
      preconditions: [
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before processing order",
        }),
      ],
      sideEffects: [],
    },
    cancelled: {
      allowedRoles: ["buyer", "seller", "admin", "super_admin"],
      preconditions: [],
      sideEffects: [],
    },
  },

  confirmed: {
    searching_rider: {
      allowedRoles: ["seller", "admin", "super_admin"],
      preconditions: [
        (ctx) => ({
          valid: !isExternallyDispatchedDelivery(ctx),
          error: "Rider matching is disabled while the External Rider System is enabled",
        }),
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before rider matching starts",
        }),
      ],
      sideEffects: [],
    },
    packaged: {
      allowedRoles: ["seller"],
      preconditions: [
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before packaging is marked complete",
        }),
        (ctx) => ({
          valid:
            String(ctx.order.deliveryMethod || "").toLowerCase().trim() === "pickup" ||
            isExternallyDispatchedDelivery(ctx),
          error: "Packaged status is only available for pickup or external delivery orders",
        }),
        (ctx) => ({
          valid: ctx.actorRole === "seller",
          error: "Only the seller can mark an order as packaged",
        }),
      ],
      sideEffects: [],
    },
    ready: {
      allowedRoles: ["seller", "admin", "super_admin"],
      preconditions: [
        // Keep parity with processing→ready and packaged→ready: an order must
        // never reach the "ready" fulfilment milestone before payment clears.
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before marking order ready",
        }),
        (ctx) => ({
          valid: String(ctx.order.deliveryMethod || "").toLowerCase().trim() !== "pickup",
          error: "Pickup orders must be packaged first and then assigned to a pickup station before they become ready",
        }),
      ],
      sideEffects: [],
    },
    processing: {
      allowedRoles: ["seller", "admin", "super_admin"],
      preconditions: [],
      sideEffects: [],
    },
    cancelled: {
      allowedRoles: ["buyer", "seller", "admin", "super_admin"],
      preconditions: [],
      sideEffects: [],
    },
  },

  packaged: {
    // Shop pickup: the seller hands the parcel over once packed, after checking
    // the buyer's QR or pickup code.
    completed: {
      allowedRoles: ["seller", "admin", "super_admin"],
      preconditions: [
        (ctx) => ({
          valid: ctx.order.deliveryMethod === "pickup" && !String(ctx.order.deliveryZoneId || "").trim(),
          error: "Only shop-pickup orders can be handed over straight from packaged",
        }),
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before pickup completion",
        }),
        (ctx) => ({
          valid: ctx.actorRole !== "seller" || String(ctx.order.sellerId || "") === String(ctx.actorId),
          error: "Only the shop can hand over its own orders",
        }),
      ],
      sideEffects: [(order) => ({ deliveredAt: order.deliveredAt || new Date() })],
    },
    ready: {
      allowedRoles: ["seller", "admin", "super_admin"],
      preconditions: [
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before marking order ready",
        }),
        (ctx) => {
          const method = String(ctx.order.deliveryMethod || "").toLowerCase().trim();
          const isPickup = method === "pickup";
          const isExternal = isExternallyDispatchedDelivery(ctx);
          return {
            valid: isPickup || isExternal,
            error: "Only pickup or external delivery orders can move from packaged to ready",
          };
        },
        (ctx) => {
          // Pickup needs a zone assigned; external delivery does not
          const method = String(ctx.order.deliveryMethod || "").toLowerCase().trim();
          if (method === "pickup") {
            return {
              valid: Boolean(String(ctx.order.deliveryZoneId || "").trim()),
              error: "A pickup station must be assigned before the order can be marked ready for pickup",
            };
          }
          return { valid: true };
        },
        (ctx) => {
          // Sellers cannot advance pickup orders past packaged — only admin/super_admin can
          const method = String(ctx.order.deliveryMethod || "").toLowerCase().trim();
          if (method === "pickup" && ctx.actorRole === "seller") {
            return { valid: false, error: "Only admin can mark a pickup order ready after packaging" };
          }
          return { valid: true };
        },
      ],
      sideEffects: [],
    },
    cancelled: {
      allowedRoles: ["seller", "admin", "super_admin"],
      preconditions: [],
      sideEffects: [],
    },
  },

  ready: {
    searching_rider: {
      allowedRoles: ["seller", "admin", "super_admin"],
      preconditions: [
        (ctx) => ({
          valid: !isExternallyDispatchedDelivery(ctx),
          error: "Rider matching is disabled while the External Rider System is enabled",
        }),
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before rider matching starts",
        }),
      ],
      sideEffects: [],
    },
    external_dispatch_arranged: {
      allowedRoles: ["seller", "admin", "super_admin"],
      preconditions: [
        // Sellers book the Yango/Bolt rider or the VIP bus for their own delivery orders (owner, 6 Dec 2026).
        (ctx) => ({
          valid: ctx.actorRole !== "seller" || String(ctx.order.sellerId || "") === String(ctx.actorId),
          error: "Only the shop can arrange delivery for its own orders",
        }),
        (ctx) => ({
          valid: String(ctx.order.deliveryMethod || "").toLowerCase().trim() !== "pickup",
          error: "Pickup orders cannot be moved into the external delivery flow",
        }),
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before external delivery can be arranged",
        }),
      ],
      sideEffects: [(order) => ({ riderId: null })],
    },
    processing: {
      allowedRoles: ["seller", "admin", "super_admin"],
      preconditions: [
        (ctx) => ({
          valid: !isExternallyDispatchedDelivery(ctx),
          error: "Ready delivery orders must wait for external dispatch arrangement while the External Rider System is enabled",
        }),
      ],
      sideEffects: [],
    },
    completed: {
      // Sellers complete only their own "Pick up at the shop" orders, after
      // checking the buyer's QR or pickup code (verify-customer-pickup).
      allowedRoles: ["admin", "super_admin", "pickup_agent", "seller"],
      preconditions: [
        (ctx) => ({
          valid: ctx.order.deliveryMethod === "pickup",
          error: "Only pickup orders can complete directly from ready status",
        }),
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before pickup completion",
        }),
        (ctx) => ({
          valid: ctx.actorRole !== "seller" || (String(ctx.order.sellerId || "") === String(ctx.actorId) && !String(ctx.order.deliveryZoneId || "").trim()),
          error: "Only the shop can hand over its own shop-pickup orders",
        }),
      ],
      sideEffects: [(order) => ({ deliveredAt: order.deliveredAt || new Date() })],
    },
    cancelled: {
      allowedRoles: ["buyer", "seller", "admin", "super_admin"],
      preconditions: [],
      sideEffects: [],
    },
  },

  external_dispatch_arranged: {
    en_route: {
      allowedRoles: ["seller", "admin", "super_admin"],
      preconditions: [
        // Sellers book the Yango/Bolt rider or the VIP bus for their own delivery orders (owner, 6 Dec 2026).
        (ctx) => ({
          valid: ctx.actorRole !== "seller" || String(ctx.order.sellerId || "") === String(ctx.actorId),
          error: "Only the shop can arrange delivery for its own orders",
        }),
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before external delivery can move in transit",
        }),
      ],
      sideEffects: [(order) => ({ riderId: null })],
    },
    completed: {
      allowedRoles: ["super_admin"],
      preconditions: [
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before external delivery can be marked complete",
        }),
      ],
      sideEffects: [
        (order) => ({
          riderId: null,
          deliveredAt: new Date(),
        }),
      ],
    },
    delivered: {
      allowedRoles: ["super_admin"],
      preconditions: [
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before external delivery can be marked delivered",
        }),
      ],
      sideEffects: [
        (order) => ({
          riderId: null,
          deliveredAt: new Date(),
        }),
      ],
    },
    cancelled: {
      allowedRoles: ["admin", "super_admin"],
      preconditions: [],
      sideEffects: [(order) => ({ riderId: null })],
    },
  },

  processing: {
    ready: {
      allowedRoles: ["seller", "admin", "super_admin"],
      preconditions: [
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before marking order ready",
        }),
        (ctx) => ({
          valid: String(ctx.order.deliveryMethod || "").toLowerCase().trim() !== "pickup",
          error: "Pickup orders must be packaged first and then assigned to a pickup station before they become ready",
        }),
      ],
      sideEffects: [],
    },
    packaged: {
      allowedRoles: ["seller"],
      preconditions: [
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before packaging is marked complete",
        }),
        (ctx) => ({
          valid:
            String(ctx.order.deliveryMethod || "").toLowerCase().trim() === "pickup" ||
            isExternallyDispatchedDelivery(ctx),
          error: "Packaged status is only available for pickup or external delivery orders",
        }),
        (ctx) => ({
          valid: ctx.actorRole === "seller",
          error: "Only the seller can mark an order as packaged",
        }),
      ],
      sideEffects: [],
    },
    searching_rider: {
      allowedRoles: ["seller", "admin", "super_admin"],
      preconditions: [
        (ctx) => ({
          valid: !isExternallyDispatchedDelivery(ctx),
          error: "Rider matching is disabled while the External Rider System is enabled",
        }),
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before rider matching starts",
        }),
      ],
      sideEffects: [],
    },
    assigned: {
      allowedRoles: ["seller", "admin", "super_admin"],
      preconditions: [
        (ctx) => ({
          valid: !!ctx.order.riderId,
          error: "Rider must be assigned before moving order to assigned status",
        }),
      ],
      sideEffects: [],
    },
    en_route: {
      allowedRoles: ["admin", "super_admin"],
      preconditions: [
        (ctx) => ({
          valid: !!ctx.order.riderId,
          error: "Rider must be assigned before delivery can begin",
        }),
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before delivery",
        }),
      ],
      sideEffects: [],
    },
    cancelled: {
      allowedRoles: ["seller", "admin", "super_admin"],
      preconditions: [],
      sideEffects: [(order) => ({ riderId: null })],
    },
    disputed: {
      allowedRoles: ["buyer", "admin", "super_admin"],
      preconditions: [],
      sideEffects: [],
    },
  },

  assigned: {
    rider_arrived: {
      allowedRoles: ["rider", "admin", "super_admin"],
      preconditions: [
        (ctx) => {
          if (ctx.actorRole === "rider") {
            return {
              valid: ctx.order.riderId === ctx.actorId,
              error: "Only the assigned rider can mark as arrived",
            };
          }
          return { valid: true };
        },
      ],
      sideEffects: [],
    },
    picked_up: {
      allowedRoles: ["rider", "admin", "super_admin"],
      preconditions: [
        (ctx) => {
          if (ctx.actorRole === "rider") {
            return {
              valid: ctx.order.riderId === ctx.actorId,
              error: "Only the assigned rider can mark as picked up",
            };
          }
          return { valid: true };
        },
      ],
      sideEffects: [],
    },
    cancelled: {
      allowedRoles: ["admin", "super_admin"],
      preconditions: [],
      sideEffects: [(order) => ({ riderId: null })],
    },
  },

  picked_up: {
    in_transit: {
      allowedRoles: ["rider", "admin", "super_admin"],
      preconditions: [
        (ctx) => {
          if (ctx.actorRole === "rider") {
            return {
              valid: ctx.order.riderId === ctx.actorId,
              error: "Only the assigned rider can mark order in transit",
            };
          }
          return { valid: true };
        },
      ],
      sideEffects: [],
    },
    en_route: {
      allowedRoles: ["rider", "admin", "super_admin"],
      preconditions: [
        (ctx) => {
          if (ctx.actorRole === "rider") {
            return {
              valid: ctx.order.riderId === ctx.actorId,
              error: "Only the assigned rider can mark order en route",
            };
          }
          return { valid: true };
        },
      ],
      sideEffects: [],
    },
    delivered: {
      allowedRoles: ["rider", "admin", "super_admin"],
      preconditions: [],
      sideEffects: [(order) => ({ deliveredAt: new Date() })],
    },
    cancelled: {
      allowedRoles: ["admin", "super_admin"],
      preconditions: [],
      sideEffects: [(order) => ({ riderId: null })],
    },
  },

  en_route: {
    // Shop-booked deliveries (Yango/Bolt, VIP bus): the buyer taps "I've got
    // my parcel" (owner, 6 Dec 2026). The shop can't complete it on its own.
    completed: {
      allowedRoles: ["buyer", "super_admin"],
      preconditions: [
        (ctx) => ({
          valid: isExternallyDispatchedDelivery(ctx),
          error: "Only externally dispatched deliveries can complete from en route in this flow",
        }),
        (ctx) => ({
          valid: ctx.actorRole !== "buyer" || String(ctx.order.buyerId || "") === String(ctx.actorId),
          error: "Only the buyer can confirm they received this order",
        }),
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before external delivery can be marked complete",
        }),
      ],
      sideEffects: [
        (order) => ({
          riderId: null,
          deliveredAt: new Date(),
        }),
      ],
    },
    // The shop marks its own booked delivery as delivered when the Yango/Bolt
    // app (or the bus company) says it was handed over.
    delivered: {
      allowedRoles: ["rider", "seller", "admin", "super_admin"],
      preconditions: [
        (ctx) => ({
          valid: ctx.actorRole !== "seller" || (String(ctx.order.sellerId || "") === String(ctx.actorId) && isExternallyDispatchedDelivery(ctx)),
          error: "The shop can only mark its own booked deliveries as delivered",
        }),
      ],
      sideEffects: [(order) => ({ deliveredAt: new Date() })],
    },
    cancelled: {
      allowedRoles: ["admin", "super_admin"],
      preconditions: [],
      sideEffects: [(order) => ({ riderId: null })],
    },
  },

  searching_rider: {
    assigned: {
      allowedRoles: ["rider", "seller", "admin", "super_admin"],
      preconditions: [
        (ctx) => ({
          valid: !!ctx.order.riderId,
          error: "Rider must be attached before assignment confirmation",
        }),
        (ctx) => {
          if (ctx.actorRole === "rider") {
            return {
              valid: ctx.order.riderId === ctx.actorId,
              error: "Only the offered rider can accept assignment",
            };
          }
          return { valid: true };
        },
      ],
      sideEffects: [],
    },
    cancelled: {
      allowedRoles: ["buyer", "seller", "admin", "super_admin"],
      preconditions: [],
      sideEffects: [(order) => ({ riderId: null })],
    },
  },

  rider_arrived: {
    completed: {
      allowedRoles: ["super_admin"],
      preconditions: [
        (ctx) => ({
          valid: isExternallyDispatchedDelivery(ctx),
          error: "Only externally dispatched deliveries can complete directly from this state",
        }),
        (ctx) => ({
          valid: ctx.order.paymentStatus === "completed",
          error: "Payment must be completed before external delivery can be marked complete",
        }),
      ],
      sideEffects: [
        (order) => ({
          riderId: null,
          deliveredAt: new Date(),
        }),
      ],
    },
    picked_up: {
      allowedRoles: ["rider", "admin", "super_admin"],
      preconditions: [
        (ctx) => {
          if (ctx.actorRole === "rider") {
            return {
              valid: ctx.order.riderId === ctx.actorId,
              error: "Only the assigned rider can mark as picked up",
            };
          }
          return { valid: true };
        },
      ],
      sideEffects: [],
    },
    cancelled: {
      allowedRoles: ["admin", "super_admin"],
      preconditions: [],
      sideEffects: [(order) => ({ riderId: null })],
    },
  },

  in_transit: {
    en_route: {
      allowedRoles: ["rider", "admin", "super_admin"],
      preconditions: [],
      sideEffects: [],
    },
    delivered: {
      allowedRoles: ["rider", "admin", "super_admin"],
      preconditions: [],
      sideEffects: [(order) => ({ deliveredAt: new Date() })],
    },
    cancelled: {
      allowedRoles: ["admin", "super_admin"],
      preconditions: [],
      sideEffects: [(order) => ({ riderId: null })],
    },
  },

  delivered: {
    completed: {
      // The buyer confirms "I've got my parcel" after the shop marked it delivered.
      allowedRoles: ["admin", "super_admin", "rider", "buyer"],
      preconditions: [
        (ctx) => {
          if (ctx.actorRole === "rider") {
            return {
              valid: ctx.order.riderId === ctx.actorId,
              error: "Only the assigned rider can complete this delivery",
            };
          }
          if (ctx.actorRole === "buyer") {
            return {
              valid: String(ctx.order.buyerId || "") === String(ctx.actorId),
              error: "Only the buyer can confirm they received this order",
            };
          }
          return { valid: true };
        },
      ],
      sideEffects: [],
    },
    disputed: {
      allowedRoles: ["buyer", "admin", "super_admin"],
      preconditions: [],
      sideEffects: [],
    },
  },

  cancelled: {},

  completed: {},

  disputed: {
    delivered: {
      allowedRoles: ["admin", "super_admin"],
      preconditions: [
        (ctx) => ({
          valid: !!ctx.reason,
          error: "Reason required to resolve dispute and mark as delivered",
        }),
      ],
      sideEffects: [],
    },
    cancelled: {
      allowedRoles: ["admin", "super_admin"],
      preconditions: [
        (ctx) => ({
          valid: !!ctx.reason,
          error: "Reason required to resolve dispute and cancel order",
        }),
      ],
      sideEffects: [],
    },
  },
};

export function getAllowedTransitions(order: Order, actorRole: UserRole): OrderStatus[] {
  const currentStatus = canonicalizeOrderStatus(order.status);
  const transitions = TRANSITION_RULES[currentStatus] || {};

  return Object.entries(transitions)
    .filter(([_, rule]) => rule.allowedRoles.includes(actorRole))
    .map(([status]) => status as OrderStatus);
}

export function assertCanTransition(
  ctx: TransitionContext
): { valid: true } | { valid: false; error: TransitionError } {
  const currentStatus = canonicalizeOrderStatus(ctx.order.status);
  const normalizedTarget = canonicalizeOrderStatus(ctx.targetStatus);

  const transitions = TRANSITION_RULES[currentStatus];
  if (!transitions || !transitions[normalizedTarget]) {
    return {
      valid: false,
      error: {
        code: "invalid_transition",
        message: `Cannot transition from ${currentStatus} to ${normalizedTarget}`,
        details: { currentStatus, targetStatus: normalizedTarget },
      },
    };
  }

  const rule = transitions[normalizedTarget]!;

  if (!rule.allowedRoles.includes(ctx.actorRole)) {
    return {
      valid: false,
      error: {
        code: "role_violation",
        message: `Role ${ctx.actorRole} is not permitted to transition order from ${currentStatus} to ${normalizedTarget}`,
        details: {
          currentStatus,
          targetStatus: normalizedTarget,
          actorRole: ctx.actorRole,
          allowedRoles: rule.allowedRoles,
        },
      },
    };
  }

  for (const precondition of rule.preconditions) {
    const result = precondition(ctx);
    if (!result.valid) {
      return {
        valid: false,
        error: {
          code: "precondition_failed",
          message: result.error || "Precondition not met",
          details: { currentStatus, targetStatus: normalizedTarget },
        },
      };
    }
  }

  return { valid: true };
}

export function getTransitionSideEffects(order: Order, targetStatus: OrderStatus): Partial<Order> {
  const currentStatus = canonicalizeOrderStatus(order.status);
  const normalizedTarget = canonicalizeOrderStatus(targetStatus);
  const transitions = TRANSITION_RULES[currentStatus];

  if (!transitions || !transitions[normalizedTarget]) {
    return {};
  }

  const rule = transitions[normalizedTarget]!;
  const sideEffects = rule.sideEffects || [];

  return sideEffects.reduce(
    (acc, effect) => ({
      ...acc,
      ...effect(order),
    }),
    {}
  );
}
