import { isInsufficientFundsReason } from "@shared/paymentFailure";

/**
 * Mobile Money paid on KiyuMart's own screens (owner decision, 5 Dec 2026).
 *
 * Paystack's Charge API sends the approval prompt straight to the buyer's phone.
 * It accepts a split only as a saved split group (split_code), not the per-payment
 * split object used by /transaction/initialize, so a flat split group holding
 * each seller's exact share is created for every checkout just before charging.
 * The money flow is identical to the Paystack window: sellers' shares settle to
 * their subaccounts, KiyuMart keeps the rest and bears Paystack's fee.
 */

const PAYSTACK = "https://api.paystack.co";

export type MomoChargeStatus = "pay_offline" | "send_otp" | "pending" | "success" | "failed" | string;

function paymentDisplayText(...values: unknown[]): string {
  return Array.from(new Set(values.map((value) => String(value || "").trim()).filter(Boolean))).join(". ");
}

export interface MomoOtpGrace {
  expiresAt: number;
  awaitingConfirmation: boolean;
}

const TERMINAL_MOMO_STATUSES = new Set(["failed", "abandoned", "reversed", "cancelled"]);

export function getMomoStatusDuringOtpGrace(
  status: string,
  displayText: string,
  grace: MomoOtpGrace | undefined,
  now: number,
): string {
  const normalizedStatus = String(status || "").toLowerCase().trim();
  if (normalizedStatus === "send_otp" && grace?.awaitingConfirmation && grace.expiresAt > now) {
    return "pending";
  }
  if (!TERMINAL_MOMO_STATUSES.has(normalizedStatus)) return normalizedStatus || "pending";
  if (isInsufficientFundsReason(displayText)) return "failed";
  if (grace && grace.expiresAt > now) {
    return grace.awaitingConfirmation ? "pending" : "send_otp";
  }
  return "failed";
}

export interface StartMomoChargeInput {
  secretKey: string;
  /** The payload built for /transaction/initialize (email, amount, currency, metadata, optional split). */
  payload: any;
  provider: string; // mtn | vod | atl
  phone: string; // 0XXXXXXXXX
  fetchImpl?: typeof fetch;
}

export interface StartMomoChargeResult {
  ok: boolean;
  reference: string;
  status: MomoChargeStatus;
  displayText: string;
  splitUsed: boolean;
  message: string;
}

export function newMomoReference(): string {
  return `km_momo_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Body for POST /split from the per-payment split object built by buildSellerSplitPlan. */
export function splitGroupBody(split: any, reference: string) {
  return {
    name: `KiyuMart checkout ${reference}`.slice(0, 100),
    type: "flat",
    currency: String(split?.currency || "GHS"),
    bearer_type: "account",
    subaccounts: (Array.isArray(split?.subaccounts) ? split.subaccounts : []).map((s: any) => ({
      subaccount: String(s.subaccount),
      share: Math.round(Number(s.share) || 0),
    })),
  };
}

/** Body for POST /charge. */
export function chargeBody(payload: any, reference: string, provider: string, phone: string, splitCode?: string | null) {
  return {
    email: payload.email,
    amount: String(Math.round(Number(payload.amount) || 0)),
    currency: payload.currency || "GHS",
    reference,
    metadata: payload.metadata || {},
    mobile_money: { phone, provider },
    ...(splitCode ? { split_code: splitCode } : {}),
  };
}

async function call(fetchImpl: typeof fetch, secretKey: string, method: string, path: string, body?: any) {
  const response = await fetchImpl(`${PAYSTACK}${path}`, {
    method,
    headers: { Authorization: `Bearer ${secretKey}`, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20000),
  });
  const json: any = await response.json().catch(() => ({}));
  return { ok: response.ok && json?.status !== false, status: response.status, json };
}

export async function startMobileMoneyCharge(input: StartMomoChargeInput): Promise<StartMomoChargeResult> {
  const fetchImpl = input.fetchImpl || fetch;
  const reference = newMomoReference();
  const payload = { ...input.payload, metadata: { ...(input.payload?.metadata || {}), channel: "mobile_money_in_app" } };

  let splitCode: string | null = null;
  if (payload.split && Array.isArray(payload.split.subaccounts) && payload.split.subaccounts.length > 0) {
    try {
      const created = await call(fetchImpl, input.secretKey, "POST", "/split", splitGroupBody(payload.split, reference));
      splitCode = created.ok ? String(created.json?.data?.split_code || "") || null : null;
      if (!splitCode) console.warn("[MOMO] Could not create split group:", created.json?.message || created.status);
    } catch (error: any) {
      console.warn("[MOMO] Split group request failed:", error?.message || error);
    }
  }
  const markUnsplit = (reason: string) => {
    payload.metadata.splitEnabled = false;
    payload.metadata.splitOrderIds = [];
    payload.metadata.splitSkippedReason = reason.slice(0, 200);
  };
  if (payload.split && !splitCode) markUnsplit("Split group could not be created");

  let charged = await call(fetchImpl, input.secretKey, "POST", "/charge", chargeBody(payload, reference, input.provider, input.phone, splitCode));
  let splitUsed = Boolean(splitCode);
  // Never fail the buyer over the split: try once more without it (that share is then held for the owner).
  if (!charged.ok && splitCode && charged.status !== 401 && charged.status !== 403) {
    markUnsplit(String(charged.json?.message || "Charge refused with split"));
    charged = await call(fetchImpl, input.secretKey, "POST", "/charge", chargeBody(payload, reference, input.provider, input.phone, null));
    splitUsed = false;
  }
  const data = charged.json?.data || {};
  return {
    ok: charged.ok,
    reference: String(data.reference || reference),
    status: String(data.status || (charged.ok ? "pending" : "failed")),
    displayText: paymentDisplayText(data.display_text, data.gateway_response, data.message, charged.json?.message),
    splitUsed,
    message: String(charged.json?.message || ""),
  };
}

export async function checkMobileMoneyCharge(secretKey: string, reference: string, fetchImpl: typeof fetch = fetch) {
  const result = await call(fetchImpl, secretKey, "GET", `/charge/${encodeURIComponent(reference)}`);
  const data = result.json?.data || {};
  let metadata: any = data?.metadata;
  if (typeof metadata === "string") {
    try { metadata = JSON.parse(metadata); } catch { metadata = {}; }
  }
  if (!metadata || typeof metadata !== "object") metadata = {};
  let rawOrderIds = metadata.orderIds;
  if (typeof rawOrderIds === "string") {
    try {
      rawOrderIds = JSON.parse(rawOrderIds);
    } catch {
      rawOrderIds = rawOrderIds.split(",");
    }
  }
  const orderIds = Array.from(new Set([
    ...(Array.isArray(rawOrderIds) ? rawOrderIds : []),
    metadata.orderId,
  ].map((id: any) => String(id || "").trim()).filter(Boolean)));
  return {
    ok: result.ok,
    status: String(data.status || "pending") as MomoChargeStatus,
    displayText: paymentDisplayText(data.display_text, data.gateway_response, data.message, result.json?.message),
    buyerId: String(metadata.buyerId || metadata.userId || ""),
    orderIds,
    upgradeType: String(metadata.upgradeType || ""),
    applicationId: String(metadata.applicationId || ""),
    sellerId: String(metadata.sellerId || ""),
    amount: Number(data.amount),
    currency: String(data.currency || "").toUpperCase(),
  };
}

export async function submitMobileMoneyOtp(secretKey: string, reference: string, otp: string, fetchImpl: typeof fetch = fetch) {
  const result = await call(fetchImpl, secretKey, "POST", "/charge/submit_otp", { otp: String(otp).trim(), reference });
  const data = result.json?.data || {};
  return {
    ok: result.ok,
    status: String(data.status || (result.ok ? "pending" : "failed")) as MomoChargeStatus,
    displayText: paymentDisplayText(data.display_text, data.gateway_response, data.message, result.json?.message),
  };
}
