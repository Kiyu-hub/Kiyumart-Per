/**
 * Paystack split for seller payouts (owner decision, 29 Nov 2026):
 *
 *  - Sellers are paid by Mobile Money only, through a Paystack subaccount each.
 *  - Every checkout sends ONE Paystack payment with a dynamic flat split:
 *    each shop's subaccount gets its share in pesewas; KiyuMart's main account
 *    keeps the rest (commission + the buyer's Paystack charge + any KiyuMart
 *    delivery fee). Paystack pays everyone on its settlement schedule.
 *  - bearer_type "account": KiyuMart's main account pays Paystack's 1.95% fee,
 *    which the buyer's "Charges (Paystack 1.95%)" line already covers exactly,
 *    so KiyuMart never loses money on a sale.
 *  - Seller share = that shop's items − its own coupon − KiyuMart commission.
 */

export interface SplitOrderInput {
  id: string;
  sellerId?: string | null;
  storeId?: string | null;
  subtotal?: string | number | null;
  couponDiscount?: string | number | null;
  commissionRate?: string | number | null;
}

export interface SplitStoreInput {
  id: string;
  paystackSubaccountId?: string | null;
  commissionEnabled?: boolean | null;
}

export interface SplitPlan {
  /** Paystack dynamic split object, or null when no shop can be split-paid. */
  split: null | {
    type: "flat";
    bearer_type: "account";
    currency: string;
    subaccounts: Array<{ subaccount: string; share: number }>;
  };
  /** Orders whose seller share goes to the seller's subaccount in this payment. */
  splitOrderIds: string[];
  /** Orders that could not be split-paid (no subaccount yet). */
  unsplitOrderIds: string[];
  /** Seller share per order, in pesewas. */
  sellerShareKobo: Record<string, number>;
  /** What KiyuMart's main account keeps, in pesewas, before Paystack's fee. */
  platformKeepsKobo: number;
}

export function isPaystackSubaccountCode(value?: string | null): boolean {
  return /^ACCT_[A-Za-z0-9]+$/.test(String(value || "").trim());
}

const toCents = (value: unknown) => Math.round((parseFloat(String(value ?? "0")) || 0) * 100);

/** Same rule as createCommissionWithEarning: commission on items after the shop's coupon. */
export function sellerShareKobo(order: SplitOrderInput, commissionRatePercent: number): number {
  const merchandiseNet = Math.max(0, toCents(order.subtotal) - toCents(order.couponDiscount));
  const rate = Math.max(0, Math.min(100, Number(commissionRatePercent) || 0));
  const commission = Math.round((merchandiseNet * rate) / 100);
  return Math.max(0, merchandiseNet - commission);
}

export function buildSellerSplitPlan(params: {
  orders: SplitOrderInput[];
  storesById: Record<string, SplitStoreInput | undefined>;
  commissionRatePercent: number;
  totalKobo: number;
  currency?: string;
}): SplitPlan {
  const { orders, storesById, commissionRatePercent, totalKobo } = params;
  const bySubaccount = new Map<string, number>();
  const splitOrderIds: string[] = [];
  const unsplitOrderIds: string[] = [];
  const shares: Record<string, number> = {};

  for (const order of orders) {
    const store = order.storeId ? storesById[order.storeId] : undefined;
    const snapshotRate = Number(order.commissionRate);
    const storeCommissionRate = order.commissionRate != null && Number.isFinite(snapshotRate)
      ? snapshotRate
      : store?.commissionEnabled === false ? 0 : commissionRatePercent;
    const share = sellerShareKobo(order, storeCommissionRate);
    shares[order.id] = share;
    const code = String(store?.paystackSubaccountId || "").trim();
    if (share > 0 && isPaystackSubaccountCode(code)) {
      bySubaccount.set(code, (bySubaccount.get(code) || 0) + share);
      splitOrderIds.push(order.id);
    } else {
      unsplitOrderIds.push(order.id);
    }
  }

  const subaccounts = Array.from(bySubaccount.entries()).map(([subaccount, share]) => ({ subaccount, share }));
  const totalShares = subaccounts.reduce((sum, s) => sum + s.share, 0);
  // Paystack rejects flat shares that add up to more than the payment.
  if (subaccounts.length === 0 || totalShares > totalKobo) {
    return {
      split: null,
      splitOrderIds: [],
      unsplitOrderIds: orders.map((o) => o.id),
      sellerShareKobo: shares,
      platformKeepsKobo: totalKobo,
    };
  }
  return {
    split: { type: "flat", bearer_type: "account", currency: params.currency || "GHS", subaccounts },
    splitOrderIds,
    unsplitOrderIds,
    sellerShareKobo: shares,
    platformKeepsKobo: totalKobo - totalShares,
  };
}

/** Order ids paid by the Paystack split, read back from a payment's metadata. */
export function splitOrderIdsFromMetadata(metadata: unknown): Set<string> {
  // Paystack can hand metadata back as a JSON string.
  if (typeof metadata === "string") {
    try { metadata = JSON.parse(metadata); } catch { return new Set(); }
  }
  const ids = (metadata as any)?.splitOrderIds;
  if (Array.isArray(ids)) return new Set(ids.map(String));
  if (typeof ids === "string") {
    try {
      const parsed = JSON.parse(ids);
      if (Array.isArray(parsed)) return new Set(parsed.map(String));
    } catch { /* not JSON */ }
    return new Set(ids.split(",").map((s) => s.trim()).filter(Boolean));
  }
  return new Set();
}

/**
 * Order ids paid by the split, read from a stored payment record. Handles the
 * shapes KiyuMart stores: { ...paystackData } (metadata nested under
 * `metadata`) and the verify fallback's { raw: paystackData }.
 */
export function splitOrderIdsFromTransaction(transactionMetadata: unknown): Set<string> {
  let meta: any = transactionMetadata;
  if (typeof meta === "string") {
    try { meta = JSON.parse(meta); } catch { return new Set(); }
  }
  const candidates = [meta?.metadata, meta?.raw?.metadata, meta];
  for (const candidate of candidates) {
    const ids = splitOrderIdsFromMetadata(candidate);
    if (ids.size > 0) return ids;
  }
  return new Set();
}
