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
import { readPaystackBoolean } from "./paystackSubaccountStatus";

export interface MomoDetails {
  provider: string;
  mobileNumber: string;
}

export function isExactMomoSubaccountMatch(account: Record<string, unknown>, details: MomoDetails): boolean {
  const currency = String(account.currency || "").trim().toUpperCase();
  return readPaystackBoolean(account.active) === true &&
    (!currency || currency === "GHS") &&
    normalizeGhanaMobileMoneyNumber(String(account.account_number || "")) === details.mobileNumber &&
    normalizeGhanaMobileMoneyProvider(String(account.settlement_bank || "")) === details.provider;
}

export function normalizeMomoDetails(raw: any): MomoDetails | null {
  const provider = normalizeGhanaMobileMoneyProvider(raw?.provider);
  const mobileNumber = normalizeGhanaMobileMoneyNumber(raw?.mobileNumber);
  if (!provider || !mobileNumber || !isValidGhanaMobileMoneyNumber(mobileNumber, provider)) return null;
  return { provider, mobileNumber };
}

export type MomoSubaccountVerification =
  | { verified: true }
  | {
      verified: false;
      issue: "not_found" | "inactive" | "currency" | "wallet" | "network" | "key" | "unavailable";
      reason: string;
    };

const verifiedSubaccounts = new Map<string, number>();
const VERIFIED_SUBACCOUNT_CACHE_MS = 60_000;

export async function verifyMomoSubaccount(
  code: string,
  details: MomoDetails,
  secretKey?: string,
): Promise<MomoSubaccountVerification> {
  if (!secretKey) {
    return {
      verified: false,
      issue: "key",
      reason: "Paystack is not configured with a matching key pair. Contact support.",
    };
  }

  const cacheKey = `${secretKey.slice(-8)}:${code}:${details.provider}:${details.mobileNumber}`;
  const cachedAt = verifiedSubaccounts.get(cacheKey);
  if (cachedAt && Date.now() - cachedAt < VERIFIED_SUBACCOUNT_CACHE_MS) return { verified: true };

  try {
    const response = await fetch(`https://api.paystack.co/subaccount/${encodeURIComponent(code)}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
      signal: AbortSignal.timeout(8000),
    });
    const payload: any = await response.json().catch(() => ({}));
    if (response.status === 404 || response.status === 400) {
      return {
        verified: false,
        issue: "not_found",
        reason: "Paystack can't find this payout account under the active API keys. Save the wallet again to reconnect it.",
      };
    }
    if (response.status === 401 || response.status === 403) {
      return {
        verified: false,
        issue: "key",
        reason: "Paystack rejected the active API key. Check that the configured keys are valid and from the same mode.",
      };
    }
    if (!response.ok || payload?.status !== true || !payload?.data) {
      return {
        verified: false,
        issue: "unavailable",
        reason: `Paystack couldn't verify the payout account right now${payload?.message ? `: ${payload.message}` : "."} Try again shortly.`,
      };
    }

    const account = payload.data;
    if (account.active !== true) {
      return {
        verified: false,
        issue: "inactive",
        reason: "Paystack has this payout account marked inactive. Review the wallet details or contact support.",
      };
    }
    const currency = String(account.currency || "").trim().toUpperCase();
    if (currency && currency !== "GHS") {
      return {
        verified: false,
        issue: "currency",
        reason: "Paystack returned a payout account that is not configured for GHS. Contact support.",
      };
    }
    if (normalizeGhanaMobileMoneyNumber(account.account_number) !== details.mobileNumber) {
      return {
        verified: false,
        issue: "wallet",
        reason: "The wallet number Paystack has on this payout account doesn't match the number you entered. Save the correct number again.",
      };
    }
    const actualNetwork = normalizeGhanaMobileMoneyProvider(account.settlement_bank);
    if (actualNetwork !== details.provider) {
      return {
        verified: false,
        issue: "network",
        reason: "The network on the Paystack payout account doesn't match the selected Mobile Money provider. Check the provider and wallet number.",
      };
    }

    verifiedSubaccounts.set(cacheKey, Date.now());
    return { verified: true };
  } catch {
    return {
      verified: false,
      issue: "unavailable",
      reason: "Paystack couldn't be reached to verify the payout account. Try again when the service is available.",
    };
  }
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
  const existingStatus = isPaystackSubaccountCode(existing)
    ? await subaccountExistsForKey(existing, params.secretKey)
    : false;
  if (existingStatus !== false) {
    const prev = normalizeMomoDetails(store?.payoutDetails);
    const unchanged = prev && prev.provider === details.provider && prev.mobileNumber === details.mobileNumber;
    if (unchanged && existingStatus === true) {
      const currentVerification = await verifyMomoSubaccount(existing, details, params.secretKey);
      if (
        currentVerification.verified ||
        (currentVerification.issue !== "wallet" && currentVerification.issue !== "network")
      ) {
        return existing;
      }
    }
    const updated = await paystackService.updateSubaccount(existing, payload, params.secretKey);
    if (updated?.status !== true || String(updated.data?.subaccount_code || "").trim() !== existing) {
      throw new Error("Paystack did not confirm the seller payout account. Please try again.");
    }
    rememberSubaccount(existing, params.secretKey);
    return existing;
  }
  const created = await paystackService.createSubaccount(payload as any, params.secretKey);
  const code = String(created?.data?.subaccount_code || "").trim();
  if (created?.status !== true || !isPaystackSubaccountCode(code)) {
    throw new Error(created?.message || "Paystack did not return a confirmed payout account. Please try again.");
  }
  rememberSubaccount(code, params.secretKey);
  return code;
}

/**
 * For legacy sellers without a subaccount, create one at checkout. Returns
 * null unless Paystack confirms the wallet is active and matches the saved
 * Mobile Money destination. Paystack may omit currency and report
 * `is_verified: false` for an otherwise valid subaccount.
 */
export async function ensureStoreSubaccountForCheckout(store: any, settings: any): Promise<string | null> {
  try {
    if (!store) return null;
    const secretKey = resolvePaystackSecret(settings) || undefined;
    let existing = String(store.paystackSubaccountId || "").trim();
    if (isPaystackSubaccountCode(existing)) {
      const details = normalizeMomoDetails(store.payoutDetails);
      if (store.payoutType !== "mobile_money" || !store.isPayoutVerified || !details) return null;
      const verification = await verifyMomoSubaccount(existing, details, secretKey);
      if (verification.verified) return existing;
      if (verification.issue !== "not_found") {
        console.warn(`[SPLIT] Paystack payout account isn't ready for store ${store.id}: ${verification.reason}`);
        return null;
      }
      // The saved code may belong to another key mode or no longer exist.
      console.warn(`[SPLIT] Subaccount ${existing} not found with current Paystack keys; recreating for store ${store.id}`);
      existing = "";
    }
    if (store.payoutType !== "mobile_money" || !store.isPayoutVerified) return null;
    const details = normalizeMomoDetails(store.payoutDetails);
    if (!details) return null;
    const seller = store.primarySellerId ? await storage.getUser(store.primarySellerId) : null;
    const code = await upsertMomoSubaccount({
      store: { ...store, paystackSubaccountId: existing },
      details,
      commissionRatePercent: parseFloat(String(settings?.defaultCommissionRate ?? "3")),
      contactEmail: (seller as any)?.email || null,
      contactName: (seller as any)?.name || null,
      secretKey,
    });
    if (code) rememberSubaccount(code, secretKey);
    const verification = await verifyMomoSubaccount(code, details, secretKey);
    if (!verification.verified) {
      console.warn(`[SPLIT] Newly configured Paystack payout account isn't ready for store ${store.id}: ${verification.reason}`);
      return null;
    }
    await storage.updateStore(store.id, { paystackSubaccountId: code } as any);
    store.paystackSubaccountId = code;
    return code;
  } catch (error: any) {
    console.warn(`[SPLIT] Could not create a subaccount for store ${store?.id}:`, error?.message || error);
    return null;
  }
}

// Remembers which subaccount codes Paystack confirmed for which key, so each
// code is checked at most once per key (per server start).
const confirmedSubaccounts = new Map<string, boolean>();
function cacheKey(code: string, secretKey?: string) {
  return `${String(secretKey || "").slice(-8)}:${code}`;
}
function rememberSubaccount(code: string, secretKey?: string) {
  confirmedSubaccounts.set(cacheKey(code, secretKey), true);
}

/**
 * true = Paystack knows this subaccount with this key, false = it doesn't
 * (e.g. made in test mode, now live), null = couldn't tell (keep using it).
 */
export async function subaccountExistsForKey(code: string, secretKey?: string): Promise<boolean | null> {
  const key = cacheKey(code, secretKey);
  if (confirmedSubaccounts.has(key)) return confirmedSubaccounts.get(key)!;
  if (!secretKey || process.env.NODE_ENV === "test") return null;
  try {
    const response = await fetch(`https://api.paystack.co/subaccount/${encodeURIComponent(code)}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) {
      confirmedSubaccounts.set(key, true);
      return true;
    }
    if (response.status === 404 || response.status === 400) {
      confirmedSubaccounts.set(key, false);
      return false;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Keeps every seller's Paystack subaccount percentage in step with KiyuMart's
 * commission setting (Paystack shows it as the seller's split, e.g. 98% for a
 * 2% commission). KiyuMart's checkout always sends an exact split per payment,
 * so this percentage is what the Paystack dashboard displays and what Paystack
 * would use for a payment sent without a split. Runs in the background after the
 * commission is changed in Settings; never throws.
 */
export async function syncSubaccountCommission(commissionPercent: number, settings: any): Promise<{ updated: number; skipped: number; failed: number }> {
  const result = { updated: 0, skipped: 0, failed: 0 };
  const secretKey = resolvePaystackSecret(settings) || undefined;
  if (!secretKey) return result;
  const percentage = Math.max(0, Math.min(100, Number(commissionPercent) || 0));
  let rows: Array<{ id: string; code: string | null }> = [];
  try {
    rows = await (storage as any).getStoreSubaccountCodes();
  } catch (error: any) {
    console.warn("[SPLIT] Could not list seller subaccounts:", error?.message || error);
    return result;
  }
  for (const row of rows) {
    const code = String(row.code || "").trim();
    if (!isPaystackSubaccountCode(code)) continue;
    try {
      if ((await subaccountExistsForKey(code, secretKey)) === false) {
        // Made with the other key (test vs live); a fresh one is created at the seller's next sale.
        result.skipped += 1;
        continue;
      }
      await paystackService.updateSubaccount(code, { percentage_charge: percentage } as any, secretKey);
      result.updated += 1;
    } catch (error: any) {
      result.failed += 1;
      console.warn(`[SPLIT] Could not update subaccount for store ${row.id}:`, error?.message || error);
    }
  }
  console.log(`[SPLIT] Commission ${percentage}% synced to Paystack subaccounts:`, result);
  return result;
}
