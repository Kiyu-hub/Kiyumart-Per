/**
 * Creates or updates a seller's Paystack subaccount that settles to their
 * Mobile Money wallet, so Paystack can pay them their share of each sale.
 */
import { storage } from "./storage";
import { resolvePaystackSecret } from "./paystackKeys";
import {
  isValidGhanaMobileMoneyNumber,
  normalizeGhanaMobileMoneyNumber,
  normalizeGhanaMobileMoneyProvider,
  paystackService,
  resolveGhanaMobileMoneyBankCode,
} from "./paystack";
import { isPaystackSubaccountCode } from "./sellerSplit";

export interface MomoDetails {
  provider: string;
  mobileNumber: string;
}

export function normalizeMomoDetails(raw: any): MomoDetails | null {
  const provider = normalizeGhanaMobileMoneyProvider(raw?.provider);
  const mobileNumber = normalizeGhanaMobileMoneyNumber(raw?.mobileNumber);
  if (!provider || !mobileNumber || !isValidGhanaMobileMoneyNumber(mobileNumber, provider)) return null;
  return { provider, mobileNumber };
}

/**
 * Returns the store's subaccount code, creating it (or pointing it at new
 * Mobile Money details) with Paystack when needed. Throws on Paystack errors.
 */
export async function upsertMomoSubaccount(params: {
  store: any;
  details: MomoDetails;
  commissionRatePercent: number;
  contactEmail?: string | null;
  contactName?: string | null;
  secretKey?: string;
}): Promise<string> {
  const { store, details, commissionRatePercent } = params;
  const settlementBank = resolveGhanaMobileMoneyBankCode(details.provider);
  if (!settlementBank) throw new Error("Unsupported Mobile Money network. Use MTN, Telecel or AirtelTigo.");
  const existing = String(store?.paystackSubaccountId || "").trim();
  const payload = {
    business_name: String(store?.name || "KiyuMart seller").slice(0, 100),
    settlement_bank: settlementBank,
    account_number: details.mobileNumber,
    // Used by Paystack only when a payment has no split of its own; every
    // KiyuMart checkout sends an explicit split.
    percentage_charge: Math.max(0, Math.min(100, Number(commissionRatePercent) || 0)),
    description: `KiyuMart seller: ${String(store?.name || "").slice(0, 80)}`,
    ...(params.contactEmail ? { primary_contact_email: params.contactEmail } : {}),
    ...(params.contactName ? { primary_contact_name: params.contactName } : {}),
  };
  if (isPaystackSubaccountCode(existing)) {
    const prev = normalizeMomoDetails(store?.payoutDetails);
    const unchanged = prev && prev.provider === details.provider && prev.mobileNumber === details.mobileNumber;
    if (!unchanged) await paystackService.updateSubaccount(existing, payload, params.secretKey);
    return existing;
  }
  const created = await paystackService.createSubaccount(payload as any, params.secretKey);
  const code = String(created?.data?.subaccount_code || "").trim();
  if (!isPaystackSubaccountCode(code)) throw new Error("Paystack did not return a payout account code. Please try again.");
  return code;
}

/**
 * For sellers who set up Mobile Money before splits existed (no subaccount
 * yet): create one quietly at checkout. Never throws — returns null and the
 * seller's share falls back to the old transfer payout.
 */
export async function ensureStoreSubaccountForCheckout(store: any, settings: any): Promise<string | null> {
  try {
    if (!store) return null;
    const existing = String(store.paystackSubaccountId || "").trim();
    if (isPaystackSubaccountCode(existing)) return existing;
    if (store.payoutType !== "mobile_money" || !store.isPayoutVerified) return null;
    const details = normalizeMomoDetails(store.payoutDetails);
    if (!details) return null;
    const seller = store.primarySellerId ? await storage.getUser(store.primarySellerId) : null;
    const code = await upsertMomoSubaccount({
      store,
      details,
      commissionRatePercent: parseFloat(String(settings?.defaultCommissionRate ?? "3")),
      contactEmail: (seller as any)?.email || null,
      contactName: (seller as any)?.name || null,
      secretKey: resolvePaystackSecret(settings) || undefined,
    });
    await storage.updateStore(store.id, { paystackSubaccountId: code } as any);
    store.paystackSubaccountId = code;
    return code;
  } catch (error: any) {
    console.warn(`[SPLIT] Could not create a subaccount for store ${store?.id}:`, error?.message || error);
    return null;
  }
}
