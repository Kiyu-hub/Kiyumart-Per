import { storage } from "./storage";
import { paystackService } from "./paystack";
import { resolvePaystackKeys } from "./paystackKeys";
import { normalizePaystackSubaccountCode, readPaystackBoolean } from "./paystackSubaccountStatus";
import { isPaystackSubaccountCode } from "./sellerSplit";
import {
  isExactMomoSubaccountMatch,
  normalizeMomoDetails,
  type MomoDetails,
} from "./sellerSubaccount";
import {
  normalizeGhanaMobileMoneyNumber,
  normalizeGhanaMobileMoneyProvider,
} from "./paystack";

type PaystackAccount = Record<string, unknown>;
type StoreAccountResult = {
  storeId: string;
  storeName: string;
  matched: boolean;
  subaccountCode?: string;
  reason?: string;
};

const PAYSTACK_API = "https://api.paystack.co";
const DIRECTORY_PAGE_SIZE = 100;
const MAX_DIRECTORY_PAGES = 20;

function accountCode(account: PaystackAccount): string {
  return normalizePaystackSubaccountCode(account.subaccount_code);
}

function accountIsActive(account: PaystackAccount): boolean {
  return readPaystackBoolean(account.active) === true;
}

function destinationKey(details: MomoDetails): string {
  return `${details.provider}:${details.mobileNumber}`;
}

async function loadPaystackSubaccounts(secretKey: string): Promise<PaystackAccount[]> {
  const fetchPage = async (page: number): Promise<{ data: PaystackAccount[]; total: number }> => {
    const response = await fetch(`${PAYSTACK_API}/subaccount?perPage=${DIRECTORY_PAGE_SIZE}&page=${page}`, {
      headers: { Authorization: `Bearer ${secretKey}`, Accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    const payload = await response.json().catch(() => ({})) as Record<string, unknown>;
    const data = Array.isArray(payload.data) ? payload.data as PaystackAccount[] : null;
    if (!response.ok || payload.status !== true || !data) {
      throw new Error(`Paystack subaccount page ${page} could not be loaded: ${String(payload.message || response.status)}`);
    }
    const meta = payload.meta && typeof payload.meta === "object" ? payload.meta as Record<string, unknown> : {};
    const total = Number(meta.total ?? data.length);
    if (!Number.isFinite(total) || total < 0) {
      throw new Error(`Paystack returned an invalid subaccount count on page ${page}.`);
    }
    return { data, total };
  };

  const firstPage = await fetchPage(1);
  const pageCount = Math.ceil(firstPage.total / DIRECTORY_PAGE_SIZE);
  if (pageCount > MAX_DIRECTORY_PAGES) {
    throw new Error("Paystack has more than 2,000 subaccounts. No reconciliation changes were made.");
  }
  const accounts = [...firstPage.data];
  for (let page = 2; page <= pageCount; page += 1) {
    const nextPage = await fetchPage(page);
    accounts.push(...nextPage.data);
  }
  if (accounts.length < firstPage.total) {
    throw new Error("Paystack returned an incomplete subaccount directory. No reconciliation changes were made.");
  }
  return accounts;
}

export async function deactivateSubaccountIfOrphaned(
  rawCode: string | null | undefined,
): Promise<{ code: string; deactivated: boolean; stillUsed?: boolean }> {
  const code = normalizePaystackSubaccountCode(rawCode);
  if (!isPaystackSubaccountCode(code)) {
    return { code, deactivated: false };
  }

  const settings = await storage.getPlatformSettings();
  const secretKey = resolvePaystackKeys(settings).secretKey;
  if (!secretKey) throw new Error("No usable Paystack key pair is configured.");

  const activeStores = (await storage.getStores({ isActive: true, isApproved: true }))
    .filter((store) => !store.deletedAt);
  if (activeStores.some((store) => accountCode({ subaccount_code: store.paystackSubaccountId }) === code)) {
    return { code, deactivated: false, stillUsed: true };
  }

  const result = await paystackService.updateSubaccount(code, { active: false }, secretKey);
  if (readPaystackBoolean(result.data.active) !== false) {
    throw new Error(`Paystack did not confirm that subaccount ${code} is inactive.`);
  }
  return { code, deactivated: true };
}

export async function reconcileSellerSubaccounts(secretKey: string) {
  if (!secretKey) throw new Error("Paystack is not configured with a usable secret key.");

  const remoteAccounts = await loadPaystackSubaccounts(secretKey);
  const allStores = await storage.getStores({});
  const activeStores = allStores.filter((store) =>
    !store.deletedAt && store.isActive === true && store.isApproved === true,
  );
  const activeStoreIdsByCode = new Map<string, Set<string>>();
  const activeCodeCounts = new Map<string, number>();
  const activeCodes = new Set<string>();
  for (const store of activeStores) {
    const code = accountCode({ subaccount_code: store.paystackSubaccountId });
    if (!code) continue;
    activeCodes.add(code);
    activeCodeCounts.set(code, (activeCodeCounts.get(code) || 0) + 1);
    const storeIds = activeStoreIdsByCode.get(code) || new Set<string>();
    storeIds.add(store.id);
    activeStoreIdsByCode.set(code, storeIds);
  }
  const activeStoreIds = new Set(activeStores.map((store) => store.id));
  const orphanStoreCodes = new Set<string>();
  for (const store of allStores) {
    const code = accountCode({ subaccount_code: store.paystackSubaccountId });
    if (!activeStoreIds.has(store.id) && code && !activeCodes.has(code)) orphanStoreCodes.add(code);
  }

  const activeMomoStores = activeStores.filter((store) => store.payoutType === "mobile_money");
  const detailsByStoreId = new Map<string, MomoDetails | null>();
  const destinationCounts = new Map<string, number>();
  for (const store of activeMomoStores) {
    const details = normalizeMomoDetails(store.payoutDetails);
    detailsByStoreId.set(store.id, details);
    if (details) {
      const key = destinationKey(details);
      destinationCounts.set(key, (destinationCounts.get(key) || 0) + 1);
    }
  }

  const remoteAccountsByCode = new Map<string, PaystackAccount[]>();
  for (const account of remoteAccounts) {
    const code = accountCode(account);
    if (!code) continue;
    const sameCode = remoteAccountsByCode.get(code) || [];
    sameCode.push(account);
    remoteAccountsByCode.set(code, sameCode);
  }

  const matchesByDestination = new Map<string, PaystackAccount[]>();
  for (const store of activeMomoStores) {
    const details = detailsByStoreId.get(store.id);
    if (!details) continue;
    const key = destinationKey(details);
    if (matchesByDestination.has(key)) continue;
    matchesByDestination.set(key, remoteAccounts.filter((account) =>
      isPaystackSubaccountCode(accountCode(account)) &&
      !orphanStoreCodes.has(accountCode(account)) &&
      isExactMomoSubaccountMatch(account, details),
    ));
  }

  const matchedAccountByStoreId = new Map<string, PaystackAccount>();
  const usedCodes = new Set<string>();
  for (const store of activeMomoStores) {
    const details = detailsByStoreId.get(store.id);
    if (!details) continue;
    const code = accountCode({ subaccount_code: store.paystackSubaccountId });
    const currentAccounts = remoteAccountsByCode.get(code) || [];
    const matches = matchesByDestination.get(destinationKey(details)) || [];
    if (
      code &&
      currentAccounts.length === 1 &&
      activeCodeCounts.get(code) === 1 &&
      destinationCounts.get(destinationKey(details)) === 1 &&
      matches.length === 1 &&
      accountCode(matches[0]) === code
    ) {
      matchedAccountByStoreId.set(store.id, currentAccounts[0]);
      usedCodes.add(code);
    }
  }

  let matched = 0;
  let needsAttention = 0;
  const results: StoreAccountResult[] = [];
  for (const store of activeMomoStores) {
    const details = detailsByStoreId.get(store.id);
    const currentCode = accountCode({ subaccount_code: store.paystackSubaccountId });
    let account = matchedAccountByStoreId.get(store.id) || null;
    let reason: string | undefined;

    if (!details) {
      reason = "Saved Mobile Money details are incomplete or invalid.";
    } else if (!account) {
      const key = destinationKey(details);
      if ((destinationCounts.get(key) || 0) > 1) {
        reason = "This wallet is configured on multiple active stores, so automatic matching would be ambiguous.";
      } else {
        const candidates = matchesByDestination.get(key) || [];
        if (candidates.length === 1) {
          const candidateCode = accountCode(candidates[0]);
          const assignedElsewhere = Array.from(activeStoreIdsByCode.get(candidateCode) || [])
            .some((storeId) => storeId !== store.id);
          if (assignedElsewhere || usedCodes.has(candidateCode)) {
            reason = "The matching Paystack subaccount is already assigned to another active store.";
          } else {
            account = candidates[0];
            usedCodes.add(candidateCode);
          }
        } else if (candidates.length > 1) {
          reason = "Multiple active Paystack subaccounts match this wallet and network; manual review is required.";
        } else {
          const currentAccounts = remoteAccountsByCode.get(currentCode) || [];
          const currentAccount = currentAccounts.length === 1 ? currentAccounts[0] : null;
          const currency = String(currentAccount?.currency || "").trim().toUpperCase();
          if (currentAccounts.length > 1) {
            reason = "Multiple Paystack records use this subaccount code; manual review is required.";
          } else if (currentAccount && !accountIsActive(currentAccount)) {
            reason = "Paystack subaccount is inactive.";
          } else if (currentAccount && currency && currency !== "GHS") {
            reason = `Paystack reports ${currency} instead of GHS.`;
          } else if (
            currentAccount &&
            normalizeGhanaMobileMoneyNumber(String(currentAccount.account_number || "")) !== details.mobileNumber
          ) {
            reason = "Paystack wallet number does not match the saved seller number.";
          } else if (
            currentAccount &&
            normalizeGhanaMobileMoneyProvider(String(currentAccount.settlement_bank || "")) !== details.provider
          ) {
            reason = "Paystack network does not match the saved seller network.";
          } else if (currentAccount) {
            reason = "Paystack subaccount could not be matched uniquely.";
          } else if (currentCode && (activeCodeCounts.get(currentCode) || 0) > 1) {
            reason = "This Paystack subaccount code is linked to multiple active stores.";
          } else {
            reason = "No unique active Paystack subaccount matches this wallet, network, and GHS currency.";
          }
        }
      }
    }

    const isMatched = Boolean(account) && !reason;
    const updates: Record<string, unknown> = {};
    if (store.isPayoutVerified !== isMatched) updates.isPayoutVerified = isMatched;
    const matchedCode = String(account?.subaccount_code || "").trim();
    if (isMatched && matchedCode && String(store.paystackSubaccountId || "").trim() !== matchedCode) {
      updates.paystackSubaccountId = matchedCode;
    }
    if (Object.keys(updates).length) await storage.updateStore(store.id, updates);

    if (isMatched) matched += 1;
    else needsAttention += 1;
    results.push({
      storeId: store.id,
      storeName: String(store.name || "Unnamed store"),
      matched: isMatched,
      ...(isMatched && matchedCode ? { subaccountCode: matchedCode } : {}),
      ...(reason ? { reason } : {}),
    });
  }

  for (const store of allStores) {
    if (!activeStoreIds.has(store.id) && store.isPayoutVerified === true) {
      await storage.updateStore(store.id, { isPayoutVerified: false });
    }
  }

  const protectedWalletCodes = new Set<string>();
  for (const account of remoteAccounts) {
    if (!isPaystackSubaccountCode(accountCode(account))) continue;
    const matchesActiveWallet = activeMomoStores.some((store) => {
      const details = detailsByStoreId.get(store.id);
      return Boolean(details && isExactMomoSubaccountMatch(account, details));
    });
    const code = accountCode(account);
    if (matchesActiveWallet && !orphanStoreCodes.has(code)) protectedWalletCodes.add(code);
  }

  let deactivated = 0;
  const deactivationFailures: Array<{ code: string; error: string }> = [];
  const attemptedDeactivationCodes = new Set<string>();
  for (const account of remoteAccounts) {
    const code = accountCode(account);
    if (
      !code ||
      attemptedDeactivationCodes.has(code) ||
      !accountIsActive(account) ||
      activeCodes.has(code) ||
      protectedWalletCodes.has(code)
    ) continue;

    const description = String(account.description || "").trim().toLowerCase();
    const isKiyuMartAccount = description.startsWith("kiyumart seller:");
    if (!isKiyuMartAccount && !orphanStoreCodes.has(code)) continue;

    attemptedDeactivationCodes.add(code);
    try {
      const result = await paystackService.updateSubaccount(code, { active: false }, secretKey);
      if (readPaystackBoolean(result.data.active) !== false) {
        throw new Error("Paystack did not confirm that the account is inactive.");
      }
      deactivated += 1;
    } catch (error) {
      deactivationFailures.push({
        code,
        error: error instanceof Error ? error.message : "Paystack account deactivation failed.",
      });
    }
  }

  return {
    checked: activeMomoStores.length,
    matched,
    needsAttention,
    deactivated,
    deactivationFailures,
    message: `Checked ${activeMomoStores.length} active Mobile Money store(s): ${matched} matched Paystack and ${needsAttention} need attention. Deactivated ${deactivated} orphaned Paystack account(s)${deactivationFailures.length ? `; ${deactivationFailures.length} cleanup(s) failed` : ""}.`,
    results,
  };
}
