import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Muted } from "@/components/mobile/AdminPhone";
import { SectionLabel } from "@/components/mobile/MobileSellerShell";
import { RefreshCw } from "lucide-react";
import { formatPaystackSplitShare, getPaystackMainAccountShare } from "@shared/paystackSplitDisplay";

interface Resource<T> {
  items: T[];
  total: number;
  error: string | null;
}

interface ReconciliationData {
  configured: boolean;
  keyMode: string;
  keySource: string;
  checkedAt: string;
  historyPage: number;
  historyPerPage: number;
  message?: string;
  account: { currencies: Array<{ currency: string; balanceGhs: number | null }>; error: string | null };
  transactions: Resource<{
    id: string;
    reference: string;
    status: string;
    amountGhs: number | null;
    currency: string;
    channel: string | null;
    createdAt: string | null;
    paidAt: string | null;
    gatewayResponse: string | null;
    subaccountCode: string | null;
    splitCode: string | null;
  }>;
  transfers: Resource<{
    id: string;
    transferCode: string | null;
    reference: string;
    status: string;
    amountGhs: number | null;
    currency: string;
    reason: string | null;
    createdAt: string | null;
    recipientCode: string | null;
  }>;
  splits: Resource<{
    id: string;
    code: string;
    name: string;
    type: string;
    currency: string;
    bearerType: string | null;
    bearerSubaccountCode: string | null;
    active: boolean;
    createdAt: string | null;
    subaccounts: Array<{ code: string; share: number | null }>;
  }>;
  subaccounts: Resource<{
    code: string;
    businessName: string;
    percentageCharge: number | null;
    settlementBank: string | null;
    accountNumberLast4: string | null;
    currency: string;
    active: boolean | null;
    verified: boolean | null;
    sellerId: string | null;
    sellerIds: string[];
    sellerName: string | null;
    payoutSetupVerified: boolean | null;
    destinationMatch: boolean | null;
    stores: Array<{ id: string; name: string; commissionEnabled: boolean }>;
    sellerLedgers: Array<{
      sellerId: string;
      sellerName: string;
      commissionRecords: number;
      platformCommissionGhs: number;
      sellerShareGhs: number;
    }>;
  }> & {
    unmatchedInternalAccounts: Array<{
      sellerId: string | null;
      sellerName: string;
      subaccountCode: string;
      verified: boolean;
      lookupStatus?: "not_found" | "lookup_failed";
      error?: string | null;
      stores: Array<{ id: string; name: string; commissionEnabled: boolean }>;
    }>;
  };
  internalLedger: {
    commissionRecords: number;
    platformCommissionGhs: number;
    sellerShareGhs: number;
  };
  defaultCommissionRatePercent?: number;
}

const money = (amount: number, currency = "GHS") => new Intl.NumberFormat("en-GH", {
  style: "currency",
  currency,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
}).format(amount);
const optionalMoney = (amount: number | null, currency = "GHS") =>
  amount === null ? "Unavailable" : money(amount, currency);

const shortDate = (value: string | null) => value
  ? new Date(value).toLocaleString("en-GH", { dateStyle: "medium", timeStyle: "short" })
  : "Date unavailable";

export default function PaystackReconciliationPanel({
  sellerId,
  payoutReferences = [],
  transactionReferences = [],
}: {
  sellerId?: string;
  payoutReferences?: string[];
  transactionReferences?: string[];
}) {
  const { isMobile } = useMobileDevice();
  const [historyPage, setHistoryPage] = useState(1);
  const [reconcilingWallets, setReconcilingWallets] = useState(false);
  const [walletReconcileMessage, setWalletReconcileMessage] = useState<string | null>(null);
  useEffect(() => setHistoryPage(1), [sellerId]);
  const { data, error, isLoading, isFetching, refetch } = useQuery<ReconciliationData>({
    queryKey: ["/api/admin/paystack/reconciliation", historyPage, sellerId],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(historyPage) });
      if (sellerId) params.set("sellerId", sellerId);
      const response = await fetch(`/api/admin/paystack/reconciliation?${params.toString()}`, { credentials: "include" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || `Paystack reconciliation failed (${response.status})`);
      return payload as ReconciliationData;
    },
    staleTime: 45_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const reconcileSellerWallets = async () => {
    if (reconcilingWallets) return;
    setReconcilingWallets(true);
    setWalletReconcileMessage(null);
    try {
      const response = await fetch("/api/admin/paystack/reconcile-seller-accounts", {
        method: "POST",
        credentials: "include",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.error || `Seller wallet check failed (${response.status})`);
      }
      setWalletReconcileMessage(payload?.message || "Seller wallet reconciliation completed.");
      await refetch();
    } catch (reconcileError) {
      setWalletReconcileMessage(
        reconcileError instanceof Error ? reconcileError.message : "Could not reconcile seller wallets.",
      );
    } finally {
      setReconcilingWallets(false);
    }
  };

  const sellerAccounts = (data?.subaccounts.items ?? []).filter((account) =>
    !sellerId || account.sellerId === sellerId || account.sellerIds.includes(sellerId),
  );
  const unmatchedAccounts = (data?.subaccounts.unmatchedInternalAccounts ?? []).filter((account) =>
    !sellerId || account.sellerId === sellerId,
  );
  const sellerCodes = new Set([
    ...sellerAccounts.map((account) => account.code),
    ...unmatchedAccounts.map((account) => account.subaccountCode),
  ]);
  const relevantSplits = (data?.splits.items ?? []).filter((split) =>
    !sellerId || split.subaccounts.some((subaccount) => sellerCodes.has(subaccount.code)),
  );
  const relevantSplitCodes = new Set(relevantSplits.map((split) => split.code).filter(Boolean));
  const sellerTransactionReferences = new Set(transactionReferences.filter(Boolean));
  const sellerTransactions = (data?.transactions.items ?? []).filter((transaction) =>
    !sellerId || Boolean(
      (transaction.subaccountCode && sellerCodes.has(transaction.subaccountCode)) ||
      (transaction.splitCode && relevantSplitCodes.has(transaction.splitCode)) ||
      sellerTransactionReferences.has(transaction.reference),
    ),
  );
  const sellerPayoutReferences = new Set(payoutReferences.filter(Boolean));
  const sellerTransfers = (data?.transfers.items ?? []).filter((transfer) =>
    !sellerId || Boolean(
      sellerPayoutReferences.has(transfer.reference) ||
      (transfer.transferCode && sellerPayoutReferences.has(transfer.transferCode)),
    ),
  );
  const balanceGhs = data?.account.currencies.find((balance) => balance.currency === "GHS")?.balanceGhs;
  const errorText = error instanceof Error ? error.message : "Could not load Paystack reconciliation.";
  const totalHistoryPages = Math.max(1, Math.ceil(Math.max(data?.transactions.total ?? 0, data?.transfers.total ?? 0) / (data?.historyPerPage || 25)));
  const allAccountCodes = new Set([
    ...sellerAccounts.map((account) => account.code),
    ...unmatchedAccounts.map((account) => account.subaccountCode),
  ]);
  const unlinkedSplits = relevantSplits.filter((split) =>
    !split.subaccounts.some((entry) => allAccountCodes.has(entry.code)),
  );
  const renderAccountDetails = (account: ReconciliationData["subaccounts"]["items"][number]) => {
    const accountSplits = relevantSplits.filter((split) => split.subaccounts.some((entry) => entry.code === account.code));
    const accountSplitCodes = new Set(accountSplits.map((split) => split.code));
    const accountTransactions = sellerTransactions.filter((transaction) =>
      transaction.subaccountCode === account.code ||
      Boolean(transaction.splitCode && accountSplitCodes.has(transaction.splitCode)) ||
      Boolean(sellerId && account.sellerIds.includes(sellerId) && sellerTransactionReferences.has(transaction.reference)),
    );
    const accountTransfers = sellerTransfers.filter((transfer) =>
      transfer.recipientCode === account.code ||
      Boolean(sellerId && account.sellerIds.includes(sellerId) && sellerPayoutReferences.has(transfer.reference)),
    );
    const status = account.active === null ? "Status unavailable" : account.active ? "Active" : "Inactive";
    const verification = account.verified === null ? "Unavailable" : account.verified ? "Verified" : "Not verified";
    const setupStatus = account.payoutSetupVerified === null ? "Unavailable" : account.payoutSetupVerified ? "Complete" : "Not complete";
    const destinationStatus = account.destinationMatch === null ? "Not linked" : account.destinationMatch ? "Matched" : "Mismatch";
    const ready = account.active === true &&
      account.payoutSetupVerified === true &&
      account.destinationMatch === true;

    return (
      <details key={account.code} className="border-b last:border-b-0">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-3 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 truncate text-sm font-medium">{account.businessName}</span>
          <span className={`shrink-0 text-xs ${ready ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300"}`}>
            {status} · {ready ? "Wallet matched" : "Setup needs attention"}
          </span>
        </summary>
        <div className="space-y-4 px-3 pb-4">
          <dl className="grid grid-cols-2 gap-x-5 gap-y-3 border-t pt-3 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-muted-foreground">Seller</dt><dd className="mt-1 break-words">{account.sellerName || "Unlinked"}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Subaccount</dt><dd className="mt-1 break-all">{account.code}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Settlement</dt><dd className="mt-1">{account.settlementBank || "Unavailable"}{account.accountNumberLast4 ? ` ···· ${account.accountNumberLast4}` : ""}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Currency</dt><dd className="mt-1">{account.currency}</dd></div>
            <div><dt className="text-xs text-muted-foreground">KiyuMart wallet check</dt><dd className="mt-1">{setupStatus}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Wallet/network match</dt><dd className="mt-1">{destinationStatus}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Paystack verification flag</dt><dd className="mt-1">{verification} (informational)</dd></div>
            <div><dt className="text-xs text-muted-foreground">Fallback commission</dt><dd className="mt-1">{account.percentageCharge === null ? "Unavailable" : `${account.percentageCharge}%`}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Linked stores</dt><dd className="mt-1 break-words">{account.stores.map((store) => `${store.name}${store.commissionEnabled ? "" : " (commission off)"}`).join(", ") || "None"}</dd></div>
          </dl>

          {account.sellerLedgers.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Platform ledger · lifetime</h4>
              <div className="divide-y border-y">
                {account.sellerLedgers.map((ledger) => (
                  <div key={ledger.sellerId} className="grid grid-cols-2 gap-3 py-2 text-sm sm:grid-cols-4">
                    <span className="col-span-2 font-medium sm:col-span-1">{ledger.sellerName}</span>
                    <span>Seller share {money(ledger.sellerShareGhs)}</span>
                    <span>Commission {money(ledger.platformCommissionGhs)}</span>
                    <span>{ledger.commissionRecords.toLocaleString()} records</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Split rules · {accountSplits.length}</h4>
            {accountSplits.length === 0 ? <p className="text-sm text-muted-foreground">No saved rule uses this subaccount.</p> : (
              <div className="divide-y border-y">
                {accountSplits.map((split) => {
                  const sellerShare = split.subaccounts.find((entry) => entry.code === account.code)?.share ?? null;
                  return (
                    <details key={split.code || split.id} className="py-2">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm [&::-webkit-details-marker]:hidden">
                        <span className="min-w-0 break-all font-medium">{split.name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {split.active ? "Active" : "Inactive"} · {formatPaystackSplitShare(split.type, sellerShare, split.currency)}
                        </span>
                      </summary>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {split.name.startsWith("KiyuMart checkout km_momo_") ? "KiyuMart checkout format" : "Origin unverified"}
                      </p>
                      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-muted-foreground sm:grid-cols-3">
                        <div><dt>Split code</dt><dd className="break-all text-foreground">{split.code}</dd></div>
                        <div><dt>Paystack ID</dt><dd className="break-all text-foreground">{split.id || "Unavailable"}</dd></div>
                        <div><dt>Type / currency</dt><dd className="text-foreground">{split.type} · {split.currency}</dd></div>
                        <div><dt>Seller share</dt><dd className="text-foreground">{formatPaystackSplitShare(split.type, sellerShare, split.currency)}</dd></div>
                        <div><dt>Main account share</dt><dd className="text-foreground">{getPaystackMainAccountShare(split.type, split.subaccounts.map((entry) => entry.share))}</dd></div>
                        <div><dt>Fee bearer</dt><dd className="text-foreground">{split.bearerType || "Unavailable"}</dd></div>
                        <div><dt>Created</dt><dd className="text-foreground">{shortDate(split.createdAt)}</dd></div>
                      </dl>
                    </details>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Transactions · {accountTransactions.length} on this page</h4>
            {accountTransactions.length === 0 ? <p className="text-sm text-muted-foreground">No matching transaction on this page.</p> : (
              <div className="divide-y border-y">
                {accountTransactions.map((transaction) => {
                  const transactionSplit = accountSplits.find((split) => split.code === transaction.splitCode);
                  const share = transactionSplit?.subaccounts.find((entry) => entry.code === account.code)?.share;
                  return (
                    <div key={transaction.id || transaction.reference} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2 text-sm">
                      <div className="min-w-0">
                        <p className="break-all font-medium">{transaction.reference || "Reference unavailable"}</p>
                        <p className="text-xs text-muted-foreground">{transaction.channel || "Channel unavailable"} · {shortDate(transaction.paidAt || transaction.createdAt)}{transaction.splitCode ? ` · ${transaction.splitCode}` : ""}</p>
                      </div>
                      <div className="text-right">
                        <p>{optionalMoney(transaction.amountGhs, transaction.currency)}</p>
                        <p className="text-xs text-muted-foreground">{transaction.status}{share == null ? "" : ` · rule share ${formatPaystackSplitShare(transactionSplit?.type || "flat", share, transaction.currency)}`}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Transfers · {accountTransfers.length} on this page</h4>
            {accountTransfers.length === 0 ? <p className="text-sm text-muted-foreground">No matching transfer on this page.</p> : (
              <div className="divide-y border-y">
                {accountTransfers.map((transfer) => (
                  <div key={transfer.id || transfer.reference} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="break-all font-medium">{transfer.reference || "Reference unavailable"}</p>
                      <p className="text-xs text-muted-foreground">{transfer.transferCode || "Transfer code unavailable"} · {shortDate(transfer.createdAt)}{transfer.reason ? ` · ${transfer.reason}` : ""}</p>
                    </div>
                    <div className="text-right">
                      <p>{optionalMoney(transfer.amountGhs, transfer.currency)}</p>
                      <p className="text-xs text-muted-foreground">{transfer.status}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </details>
    );
  };

  if (isMobile) {
    return (
      <section data-testid="m-paystack-reconciliation">
        <SectionLabel>Paystack & platform reconciliation</SectionLabel>
        <div style={{ margin: "0 24px", padding: 14, border: "1px solid #E5E7EB", borderRadius: 14 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <div>
              <p style={{ fontSize: 15, fontWeight: 700 }}>Live account data</p>
              <p style={{ marginTop: 3, fontSize: 12, color: "#6B7280" }}>
                {data ? `Paystack ${data.keyMode} · checked ${shortDate(data.checkedAt)}` : "Connecting to Paystack…"}
              </p>
            </div>
            <button type="button" onClick={() => void refetch()} disabled={isFetching}
              aria-label="Refresh Paystack account data"
              style={{ border: "none", background: "transparent", color: "#00796B", fontSize: 14, fontWeight: 600, padding: 8 }}>
              {isFetching ? "…" : "Refresh"}
            </button>
          </div>
          {isLoading ? <Muted>Loading Paystack account, split and transfer data…</Muted> : error ? <Muted>{errorText}</Muted> : data && (<>
            {!data.configured && <Muted>{data.message || "Paystack keys are not configured."}</Muted>}
            {data.keyMode === "test" && <Muted>TEST MODE</Muted>}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-y px-3 py-4 sm:grid-cols-4">
              {(data.account.currencies.length
                ? data.account.currencies.map((balance) => ({
                    label: `Paystack main account · ${balance.currency}`,
                    value: optionalMoney(balance.balanceGhs, balance.currency),
                  }))
                : [{ label: "Paystack main account · GHS", value: balanceGhs == null ? "Unavailable" : money(balanceGhs) }]
              ).concat([
                { label: `${sellerId ? "Commission on this seller’s orders" : "Platform commission ledger"} · lifetime`, value: money(data.internalLedger.platformCommissionGhs) },
                { label: `${sellerId ? "This seller’s share ledger" : "Seller share ledger"} · lifetime`, value: money(data.internalLedger.sellerShareGhs) },
                { label: "Internal commission records · lifetime", value: data.internalLedger.commissionRecords.toLocaleString() },
              ]).map((item) => (
                <div key={item.label} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{item.label}</dt>
                  <dd className="mt-1 break-words text-sm font-semibold">{item.value}</dd>
                </div>
              ))}
            </dl>
            {data.account.error && <Muted>Balance check failed: {data.account.error}</Muted>}
            {data.subaccounts.error && <Muted>Subaccount list failed: {data.subaccounts.error}</Muted>}
            {data.splits.error && <Muted>Split list failed: {data.splits.error}</Muted>}
            {data.transactions.error && <Muted>Transaction history failed: {data.transactions.error}</Muted>}
            {data.transfers.error && <Muted>Transfer history failed: {data.transfers.error}</Muted>}

            <SectionLabel>Seller payout accounts</SectionLabel>
            {!sellerId && (
              <div className="space-y-2 px-3 pb-3">
                <Button variant="outline" size="sm" onClick={() => void reconcileSellerWallets()} disabled={reconcilingWallets}>
                  {reconcilingWallets ? "Checking Paystack..." : "Verify current seller wallets"}
                </Button>
                <Muted>Checks active status, GHS when reported, wallet number and network. Orphaned KiyuMart accounts are disabled automatically every 15 minutes; payout history is retained.</Muted>
                {walletReconcileMessage && <Muted>{walletReconcileMessage}</Muted>}
              </div>
            )}
            {sellerAccounts.length === 0 && unmatchedAccounts.length === 0
              ? <Muted>No payout accounts found.</Muted>
              : <div className="divide-y border-y">
                {sellerAccounts.map((account) => renderAccountDetails(account))}
                {unmatchedAccounts.map((account) => (
                  <details key={account.subaccountCode} className="border-b last:border-b-0">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-3 [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0 truncate text-sm font-medium">{account.sellerName}</span>
                      <span className="shrink-0 text-xs text-amber-700 dark:text-amber-300">
                        {account.lookupStatus === "lookup_failed" ? "Lookup failed" : account.lookupStatus === "not_found" ? "Not found" : "Not checked"}
                      </span>
                    </summary>
                    <dl className="grid grid-cols-2 gap-x-5 gap-y-3 border-t px-3 py-3 text-sm sm:grid-cols-3">
                      <div><dt className="text-xs text-muted-foreground">App subaccount</dt><dd className="mt-1 break-all">{account.subaccountCode}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Linked store</dt><dd className="mt-1">{account.stores.map((store) => store.name).join(", ") || "None"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">KiyuMart setup</dt><dd className="mt-1">{account.verified ? "Complete" : "Not complete"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Paystack lookup</dt><dd className="mt-1">{account.lookupStatus === "lookup_failed" ? account.error || "Request failed" : account.lookupStatus === "not_found" ? "No account found with current Paystack keys" : "Not checked"}</dd></div>
                    </dl>
                  </details>
                ))}
              </div>}

            {!sellerId && (
              <details className="mt-4 border-y">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                  <span>KiyuMart main account</span>
                  <span className="text-xs text-emerald-700 dark:text-emerald-300">{data.configured ? "Connected" : "Unavailable"}</span>
                </summary>
                <div className="space-y-4 border-t px-3 py-3">
                  <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                    {data.account.currencies.map((balance) => (
                      <div key={balance.currency}><dt className="text-xs text-muted-foreground">Balance · {balance.currency}</dt><dd className="mt-1 font-semibold">{optionalMoney(balance.balanceGhs, balance.currency)}</dd></div>
                    ))}
                    <div><dt className="text-xs text-muted-foreground">Platform commission · lifetime</dt><dd className="mt-1 font-semibold">{money(data.internalLedger.platformCommissionGhs)}</dd></div>
                    <div><dt className="text-xs text-muted-foreground">Commission records</dt><dd className="mt-1 font-semibold">{data.internalLedger.commissionRecords.toLocaleString()}</dd></div>
                  </dl>
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Transactions · {data.transactions.total} total</h4>
                  <div className="divide-y border-y">
                    {sellerTransactions.length ? sellerTransactions.map((transaction) => (
                      <div key={transaction.id || transaction.reference} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2 text-sm">
                        <div className="min-w-0"><p className="break-all font-medium">{transaction.reference || "Reference unavailable"}</p><p className="text-xs text-muted-foreground">{transaction.channel || "Channel unavailable"} · {shortDate(transaction.paidAt || transaction.createdAt)}{transaction.splitCode ? ` · ${transaction.splitCode}` : ""}</p></div>
                        <div className="text-right"><p>{optionalMoney(transaction.amountGhs, transaction.currency)}</p><p className="text-xs text-muted-foreground">{transaction.status}</p></div>
                      </div>
                    )) : <p className="py-2 text-sm text-muted-foreground">No transactions on this page.</p>}
                  </div>
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Transfers · {data.transfers.total} total</h4>
                  <div className="divide-y border-y">
                    {sellerTransfers.length ? sellerTransfers.map((transfer) => (
                      <div key={transfer.id || transfer.reference} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2 text-sm">
                        <div className="min-w-0"><p className="break-all font-medium">{transfer.reference || "Reference unavailable"}</p><p className="text-xs text-muted-foreground">{transfer.transferCode || "Transfer code unavailable"} · {shortDate(transfer.createdAt)}{transfer.reason ? ` · ${transfer.reason}` : ""}</p></div>
                        <div className="text-right"><p>{optionalMoney(transfer.amountGhs, transfer.currency)}</p><p className="text-xs text-muted-foreground">{transfer.status}</p></div>
                      </div>
                    )) : <p className="py-2 text-sm text-muted-foreground">No transfers on this page.</p>}
                  </div>
                </div>
              </details>
            )}

            {unlinkedSplits.length > 0 && (
              <>
                <SectionLabel>Unlinked split rules</SectionLabel>
                <div className="divide-y border-y">
                  {unlinkedSplits.map((split) => (
                    <details key={split.code || split.id} className="px-3 py-3">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm [&::-webkit-details-marker]:hidden">
                        <span className="min-w-0 break-all font-medium">{split.name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">{split.active ? "Active" : "Inactive"} · {split.name.startsWith("KiyuMart checkout km_momo_") ? "KiyuMart format" : "Origin unverified"}</span>
                      </summary>
                      <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                        <p>{split.code} · {split.type} · {split.currency} · {shortDate(split.createdAt)}</p>
                        {split.subaccounts.map((entry) => <p key={entry.code} className="break-all">{entry.code}: {formatPaystackSplitShare(split.type, entry.share, split.currency)}</p>)}
                        <p>Main account: {getPaystackMainAccountShare(split.type, split.subaccounts.map((entry) => entry.share))} · Fee bearer: {split.bearerType || "Unavailable"}</p>
                      </div>
                    </details>
                  ))}
                </div>
              </>
            )}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 8 }}>
              <button type="button" disabled={historyPage <= 1 || isFetching} onClick={() => setHistoryPage((page) => page - 1)}
                style={{ border: "1px solid #E5E7EB", background: "transparent", borderRadius: 18, padding: "7px 12px", color: "#00796B", fontWeight: 600 }}>
                Previous
              </button>
              <span style={{ fontSize: 12, color: "#6B7280" }}>Page {historyPage} of {totalHistoryPages}</span>
              <button type="button" disabled={historyPage >= totalHistoryPages || isFetching} onClick={() => setHistoryPage((page) => page + 1)}
                style={{ border: "1px solid #E5E7EB", background: "transparent", borderRadius: 18, padding: "7px 12px", color: "#00796B", fontWeight: 600 }}>
                Next
              </button>
            </div>
          </>)}
        </div>
      </section>
    );
  }

  return (
    <Card className="border-border/70" data-testid="paystack-reconciliation">
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle>Paystack & platform reconciliation</CardTitle>
          {data && <p className="mt-1 text-xs text-muted-foreground">Paystack {data.keyMode} · {shortDate(data.checkedAt)}</p>}
        </div>
        <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
          <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </CardHeader>
      <CardContent className="space-y-5">
        {isLoading ? <p className="text-sm text-muted-foreground">Loading Paystack account and settlement data…</p> : error ? (
          <p role="alert" className="text-sm text-destructive">{errorText}</p>
        ) : data && (<>
          {!data.configured && <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">{data.message}</p>}
          {data.keyMode === "test" && <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">Paystack is in test mode; no live funds are represented.</p>}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y py-4 sm:grid-cols-3 xl:grid-cols-5">
            {(data.account.currencies.length
              ? data.account.currencies.map((balance) => ({
                  label: `Main account · ${balance.currency}`,
                  value: optionalMoney(balance.balanceGhs, balance.currency),
                }))
              : [{ label: "Main account · GHS", value: balanceGhs == null ? "Unavailable" : money(balanceGhs) }]
            ).concat([
              { label: sellerId ? "Seller commission ledger · lifetime" : "Platform commission · lifetime", value: money(data.internalLedger.platformCommissionGhs) },
              { label: sellerId ? "Seller share ledger · lifetime" : "Seller share · lifetime", value: money(data.internalLedger.sellerShareGhs) },
              { label: "Commission records · lifetime", value: data.internalLedger.commissionRecords.toLocaleString() },
            ]).map((item) => (
              <div key={item.label} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{item.label}</dt>
                <dd className="mt-1 break-words text-sm font-semibold">{item.value}</dd>
              </div>
            ))}
          </dl>
          {(data.account.error || data.transactions.error || data.transfers.error || data.splits.error || data.subaccounts.error) && (
            <div role="status" className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
              {data.account.error && <p>Balance: {data.account.error}</p>}
              {data.transactions.error && <p>Transactions: {data.transactions.error}</p>}
              {data.transfers.error && <p>Transfers: {data.transfers.error}</p>}
              {data.splits.error && <p>Splits: {data.splits.error}</p>}
              {data.subaccounts.error && <p>Subaccounts: {data.subaccounts.error}</p>}
            </div>
          )}
          <section>
           <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
             <h3 className="text-sm font-semibold">Seller payout accounts</h3>
             {!sellerId && (
               <Button variant="outline" size="sm" onClick={() => void reconcileSellerWallets()} disabled={reconcilingWallets}>
                 {reconcilingWallets ? "Checking Paystack..." : "Verify current seller wallets"}
               </Button>
             )}
           </div>
           {!sellerId && walletReconcileMessage && <p className="mb-2 text-xs text-muted-foreground">{walletReconcileMessage}</p>}
           {!sellerId && <p className="mb-2 text-xs text-muted-foreground">Orphaned KiyuMart subaccounts are disabled automatically every 15 minutes; payout history is retained.</p>}
            {sellerAccounts.length === 0 && unmatchedAccounts.length === 0 ? <p className="py-3 text-sm text-muted-foreground">No payout accounts found.</p> : (
              <div className="divide-y border-y">
                {sellerAccounts.map((account) => renderAccountDetails(account))}
                {unmatchedAccounts.map((account) => (
                  <details key={account.subaccountCode} className="border-b last:border-b-0">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-3 [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0 truncate text-sm font-medium">{account.sellerName}</span>
                      <span className="shrink-0 text-xs text-amber-700 dark:text-amber-300">
                        {account.lookupStatus === "lookup_failed" ? "Lookup failed" : account.lookupStatus === "not_found" ? "Not found" : "Not checked"}
                      </span>
                    </summary>
                    <dl className="grid grid-cols-2 gap-x-5 gap-y-3 border-t px-3 py-3 text-sm sm:grid-cols-3">
                      <div><dt className="text-xs text-muted-foreground">App subaccount</dt><dd className="mt-1 break-all">{account.subaccountCode}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Linked store</dt><dd className="mt-1">{account.stores.map((store) => store.name).join(", ") || "None"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">KiyuMart setup</dt><dd className="mt-1">{account.verified ? "Complete" : "Not complete"}</dd></div>
                      <div><dt className="text-xs text-muted-foreground">Paystack lookup</dt><dd className="mt-1">{account.lookupStatus === "lookup_failed" ? account.error || "Request failed" : account.lookupStatus === "not_found" ? "No account found with current Paystack keys" : "Not checked"}</dd></div>
                    </dl>
                  </details>
                ))}
              </div>
            )}
          </section>
          {!sellerId && (
            <details className="border-y">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                <span>KiyuMart main account</span>
                <span className="text-xs text-emerald-700 dark:text-emerald-300">{data.configured ? "Connected" : "Unavailable"}</span>
              </summary>
              <div className="space-y-4 border-t py-3">
                <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                  {data.account.currencies.map((balance) => (
                    <div key={balance.currency}><dt className="text-xs text-muted-foreground">Balance · {balance.currency}</dt><dd className="mt-1 font-semibold">{optionalMoney(balance.balanceGhs, balance.currency)}</dd></div>
                  ))}
                  <div><dt className="text-xs text-muted-foreground">Platform commission · lifetime</dt><dd className="mt-1 font-semibold">{money(data.internalLedger.platformCommissionGhs)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Commission records</dt><dd className="mt-1 font-semibold">{data.internalLedger.commissionRecords.toLocaleString()}</dd></div>
                </dl>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Transactions · {data.transactions.total} total</h4>
                <div className="divide-y border-y">
                  {sellerTransactions.length ? sellerTransactions.map((transaction) => (
                    <div key={transaction.id || transaction.reference} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2 text-sm">
                      <div className="min-w-0"><p className="break-all font-medium">{transaction.reference || "Reference unavailable"}</p><p className="text-xs text-muted-foreground">{transaction.channel || "Channel unavailable"} · {shortDate(transaction.paidAt || transaction.createdAt)}{transaction.splitCode ? ` · ${transaction.splitCode}` : ""}</p></div>
                      <div className="text-right"><p>{optionalMoney(transaction.amountGhs, transaction.currency)}</p><p className="text-xs text-muted-foreground">{transaction.status}</p></div>
                    </div>
                  )) : <p className="py-2 text-sm text-muted-foreground">No transactions on this page.</p>}
                </div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Transfers · {data.transfers.total} total</h4>
                <div className="divide-y border-y">
                  {sellerTransfers.length ? sellerTransfers.map((transfer) => (
                    <div key={transfer.id || transfer.reference} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2 text-sm">
                      <div className="min-w-0"><p className="break-all font-medium">{transfer.reference || "Reference unavailable"}</p><p className="text-xs text-muted-foreground">{transfer.transferCode || "Transfer code unavailable"} · {shortDate(transfer.createdAt)}{transfer.reason ? ` · ${transfer.reason}` : ""}</p></div>
                      <div className="text-right"><p>{optionalMoney(transfer.amountGhs, transfer.currency)}</p><p className="text-xs text-muted-foreground">{transfer.status}</p></div>
                    </div>
                  )) : <p className="py-2 text-sm text-muted-foreground">No transfers on this page.</p>}
                </div>
              </div>
            </details>
          )}
          {unlinkedSplits.length > 0 && (
            <details className="border-b">
              <summary className="cursor-pointer py-3 text-sm font-semibold">Unlinked split rules · {unlinkedSplits.length}</summary>
              <div className="divide-y border-t">
                {unlinkedSplits.map((split) => (
                  <details key={split.code || split.id} className="py-2">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0 break-all font-medium">{split.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{split.active ? "Active" : "Inactive"}</span>
                    </summary>
                    <p className="mt-2 break-all text-xs text-muted-foreground">{split.code} · {split.type} · {split.currency} · {shortDate(split.createdAt)}</p>
                    {split.subaccounts.map((entry) => <p key={entry.code} className="mt-1 break-all text-xs">{entry.code}: {formatPaystackSplitShare(split.type, entry.share, split.currency)}</p>)}
                    <p className="mt-1 text-xs text-muted-foreground">Main account: {getPaystackMainAccountShare(split.type, split.subaccounts.map((entry) => entry.share))} · Fee bearer: {split.bearerType || "Unavailable"}</p>
                  </details>
                ))}
              </div>
            </details>
          )}
          <div className="flex items-center justify-between">
            <Button variant="outline" size="sm" disabled={historyPage <= 1 || isFetching} onClick={() => setHistoryPage((page) => page - 1)}>Previous</Button>
            <span className="text-xs text-muted-foreground">Page {historyPage} of {totalHistoryPages}</span>
            <Button variant="outline" size="sm" disabled={historyPage >= totalHistoryPages || isFetching} onClick={() => setHistoryPage((page) => page + 1)}>Next</Button>
          </div>
        </>)}
      </CardContent>
    </Card>
  );
}
