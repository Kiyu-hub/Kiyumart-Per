import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ListRow, StatRow, Muted } from "@/components/mobile/AdminPhone";
import { SectionLabel } from "@/components/mobile/MobileSellerShell";
import { RefreshCw } from "lucide-react";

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
    currency: string;
    active: boolean | null;
    verified: boolean;
    sellerId: string | null;
    sellerIds: string[];
    sellerName: string | null;
    stores: Array<{ id: string; name: string; commissionEnabled: boolean }>;
  }> & {
    unmatchedInternalAccounts: Array<{
      sellerId: string | null;
      sellerName: string;
      subaccountCode: string;
      verified: boolean;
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

const mainAccountShare = (split: ReconciliationData["splits"]["items"][number]) => {
  if (split.type.toLowerCase() !== "percentage" || split.subaccounts.some((entry) => entry.share === null)) return "Unavailable";
  const remaining = Number((100 - split.subaccounts.reduce((total, entry) => total + (entry.share ?? 0), 0)).toFixed(2));
  return remaining < 0 ? "Invalid split" : `${remaining.toLocaleString("en-GH", { maximumFractionDigits: 2 })}%`;
};

const shortDate = (value: string | null) => value
  ? new Date(value).toLocaleString("en-GH", { dateStyle: "medium", timeStyle: "short" })
  : "Date unavailable";

export default function PaystackReconciliationPanel({ sellerId }: { sellerId?: string }) {
  const { isMobile } = useMobileDevice();
  const [historyPage, setHistoryPage] = useState(1);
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
  const balanceGhs = data?.account.currencies.find((balance) => balance.currency === "GHS")?.balanceGhs;
  const errorText = error instanceof Error ? error.message : "Could not load Paystack reconciliation.";
  const totalHistoryPages = Math.max(1, Math.ceil(Math.max(data?.transactions.total ?? 0, data?.transfers.total ?? 0) / (data?.historyPerPage || 25)));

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
            {data.keyMode === "test" && <Muted>Test mode is active; these are not live settlements.</Muted>}
            <StatRow items={[
              { value: balanceGhs == null ? "Unavailable" : money(balanceGhs), label: "Main GHS balance" },
              { value: data.internalLedger.commissionRecords, label: "Commission records" },
              { value: money(data.internalLedger.platformCommissionGhs), label: "Platform ledger" },
            ]} />
            {data.account.error && <Muted>Balance check failed: {data.account.error}</Muted>}
            {data.subaccounts.error && <Muted>Subaccount list failed: {data.subaccounts.error}</Muted>}
            {data.splits.error && <Muted>Split list failed: {data.splits.error}</Muted>}
            {data.transactions.error && <Muted>Transaction history failed: {data.transactions.error}</Muted>}
            {data.transfers.error && <Muted>Transfer history failed: {data.transfers.error}</Muted>}

            <SectionLabel>Seller subaccounts</SectionLabel>
            {sellerAccounts.length === 0 && unmatchedAccounts.length === 0
              ? <Muted>No Paystack subaccounts are linked to this seller.</Muted>
              : <div>
                {sellerAccounts.map((account, index) => (
                  <ListRow key={account.code} last={index === sellerAccounts.length - 1 && unmatchedAccounts.length === 0}
                    title={account.businessName}
                    sub={`${account.sellerName || "Unlinked"} · ${account.code} · ${account.settlementBank || "Bank not reported"} · ${account.stores.map((store) => store.name).join(", ") || "No active store linked"}`}
                    right={<span style={{ fontSize: 12, color: account.active === null ? "#6B7280" : account.active ? "#1E7E34" : "#B3261E" }}>
                      {account.active === null ? "Status unavailable" : account.active ? "Active" : "Inactive"} · {account.verified ? "verified" : "unverified"}
                      {account.percentageCharge === null ? "" : ` · ${account.percentageCharge}% charge`}
                    </span>} />
                ))}
                {unmatchedAccounts.map((account, index) => (
                  <ListRow key={account.subaccountCode} last={index === unmatchedAccounts.length - 1}
                    title={account.sellerName}
                    sub={`App has ${account.subaccountCode}, but Paystack did not return it · ${account.stores.map((store) => store.name).join(", ") || "No active store linked"}`}
                    right={<span style={{ fontSize: 12, color: "#B3261E" }}>Not matched</span>} />
                ))}
              </div>}

            <SectionLabel>Paystack split rules</SectionLabel>
            {relevantSplits.length === 0 ? <Muted>No Paystack split rules matched this seller.</Muted> : relevantSplits.map((split, index) => (
              <ListRow key={split.code || split.id} last={index === relevantSplits.length - 1}
                title={split.name} sub={`${split.code} · ${split.type} · ${split.currency} · Main account ${mainAccountShare(split)} · Fees: ${split.bearerType || "unavailable"}${split.bearerSubaccountCode ? ` (${split.bearerSubaccountCode})` : ""} · ${split.active ? "active" : "inactive"}`}
                right={<span style={{ fontSize: 12, textAlign: "right" }}>{split.subaccounts.map((entry) => `${entry.code}: ${entry.share ?? "—"}`).join(" · ")}</span>} />
            ))}

            <details style={{ marginTop: 10 }}>
              <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600, padding: "10px 0" }}>
                Paystack transactions · page {data.historyPage} of {totalHistoryPages} ({data.transactions.total} total)
              </summary>
              {data.transactions.items.length ? data.transactions.items.map((transaction, index) => (
                <ListRow key={transaction.id || transaction.reference} last={index === data.transactions.items.length - 1}
                  title={`${optionalMoney(transaction.amountGhs, transaction.currency)} · ${transaction.status}`}
                  sub={`${transaction.reference}${transaction.channel ? ` · ${transaction.channel}` : ""} · ${shortDate(transaction.paidAt || transaction.createdAt)}`}
                  right={<span style={{ fontSize: 12, color: transaction.status === "success" ? "#1E7E34" : "#6B7280" }}>{transaction.splitCode || transaction.subaccountCode || "Main account"}</span>} />
              )) : <Muted>No transactions returned by Paystack.</Muted>}
            </details>

            <details>
              <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600, padding: "10px 0" }}>
                Transfers · page {data.historyPage} of {totalHistoryPages} ({data.transfers.total} total)
              </summary>
              {data.transfers.items.length ? data.transfers.items.map((transfer, index) => (
                <ListRow key={transfer.id || transfer.reference} last={index === data.transfers.items.length - 1}
                  title={`${optionalMoney(transfer.amountGhs, transfer.currency)} · ${transfer.status}`}
                  sub={`${transfer.reference}${transfer.transferCode ? ` · ${transfer.transferCode}` : ""} · ${shortDate(transfer.createdAt)}${transfer.reason ? ` · ${transfer.reason}` : ""}`}
                  right={<span style={{ fontSize: 12, color: transfer.status === "success" ? "#1E7E34" : "#6B7280" }}>{transfer.recipientCode || "Recipient not reported"}</span>} />
              )) : <Muted>No transfers returned by Paystack.</Muted>}
            </details>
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
          <CardDescription>
            Live account balance, split setup, settlements, outgoing transfers and internal commission ledger.
            {data ? ` Checked ${shortDate(data.checkedAt)} · ${data.keyMode} mode.` : ""}
          </CardDescription>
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
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-lg border p-4"><p className="text-xs text-muted-foreground">Main account · GHS</p><p className="mt-1 text-xl font-semibold">{balanceGhs == null ? "Unavailable" : money(balanceGhs)}</p></div>
            <div className="rounded-lg border p-4"><p className="text-xs text-muted-foreground">Platform commission ledger</p><p className="mt-1 text-xl font-semibold">{money(data.internalLedger.platformCommissionGhs)}</p></div>
            <div className="rounded-lg border p-4"><p className="text-xs text-muted-foreground">Seller share ledger</p><p className="mt-1 text-xl font-semibold">{money(data.internalLedger.sellerShareGhs)}</p></div>
            <div className="rounded-lg border p-4"><p className="text-xs text-muted-foreground">Commission records</p><p className="mt-1 text-xl font-semibold">{data.internalLedger.commissionRecords.toLocaleString()}</p></div>
          </div>
          {(data.account.error || data.transactions.error || data.transfers.error || data.splits.error || data.subaccounts.error) && (
            <div role="status" className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
              {data.account.error && <p>Balance: {data.account.error}</p>}
              {data.transactions.error && <p>Transactions: {data.transactions.error}</p>}
              {data.transfers.error && <p>Transfers: {data.transfers.error}</p>}
              {data.splits.error && <p>Splits: {data.splits.error}</p>}
              {data.subaccounts.error && <p>Subaccounts: {data.subaccounts.error}</p>}
            </div>
          )}
          <div className="grid gap-4 xl:grid-cols-2">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Seller subaccounts ({sellerAccounts.length + unmatchedAccounts.length})</h3>
              {sellerAccounts.length === 0 && unmatchedAccounts.length === 0 ? <p className="text-sm text-muted-foreground">No Paystack subaccounts match this seller.</p> : (
                <div className="divide-y rounded-lg border">
                  {sellerAccounts.map((account) => (
                    <div key={account.code} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium">{account.businessName} <span className="font-normal text-muted-foreground">· {account.sellerName || "Unlinked seller"}</span></p>
                        <p className="break-all text-xs text-muted-foreground">{account.code} · {account.settlementBank || "Bank not reported"} · {account.stores.map((store) => `${store.name}${store.commissionEnabled ? "" : " (commission off)"}`).join(", ") || "No active store linked"}</p>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {account.active === null ? "Status unavailable" : account.active ? "Active" : "Inactive"} · {account.verified ? "verified" : "unverified"}
                        {account.percentageCharge === null ? "" : ` · ${account.percentageCharge}% Paystack charge`}
                      </span>
                    </div>
                  ))}
                  {unmatchedAccounts.map((account) => (
                    <div key={account.subaccountCode} className="p-3 text-sm text-destructive">
                      {account.sellerName}: app code {account.subaccountCode} was not returned by Paystack.
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Paystack split rules ({relevantSplits.length})</h3>
              {relevantSplits.length === 0 ? <p className="text-sm text-muted-foreground">No Paystack split rules matched this seller.</p> : (
                <div className="divide-y rounded-lg border">
                  {relevantSplits.map((split) => (
                    <div key={split.code || split.id} className="p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">{split.name} · {split.code}</span>
                        <span className="text-xs text-muted-foreground">{split.type} · {split.currency} · {split.active ? "active" : "inactive"}</span>
                      </div>
                      <p className="mt-1 break-all text-xs text-muted-foreground">
                        {split.subaccounts.map((entry) => `${entry.code}: ${entry.share ?? "share unavailable"}`).join(" · ") || "No subaccount shares returned"}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Main account share: {mainAccountShare(split)} · Fees bearer: {split.bearerType || "unavailable"}{split.bearerSubaccountCode ? ` (${split.bearerSubaccountCode})` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <details className="rounded-lg border p-3">
              <summary className="cursor-pointer text-sm font-semibold">Paystack transactions ({data.transactions.total} total)</summary>
              <div className="mt-3 divide-y">
                {data.transactions.items.length ? data.transactions.items.map((transaction) => (
                  <div key={transaction.id || transaction.reference} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                    <div className="min-w-0"><p className="break-all font-medium">{transaction.reference || "Reference unavailable"}</p><p className="text-xs text-muted-foreground">{transaction.channel || "Channel not reported"} · {shortDate(transaction.paidAt || transaction.createdAt)}{transaction.splitCode ? ` · ${transaction.splitCode}` : ""}</p></div>
                    <span className="text-right">{optionalMoney(transaction.amountGhs, transaction.currency)}<span className="block text-xs text-muted-foreground">{transaction.status}</span></span>
                  </div>
                )) : <p className="py-2 text-sm text-muted-foreground">No transactions returned.</p>}
              </div>
            </details>
            <details className="rounded-lg border p-3">
              <summary className="cursor-pointer text-sm font-semibold">Paystack transfers ({data.transfers.total} total)</summary>
              <div className="mt-3 divide-y">
                {data.transfers.items.length ? data.transfers.items.map((transfer) => (
                  <div key={transfer.id || transfer.reference} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                    <div className="min-w-0"><p className="break-all font-medium">{transfer.reference || "Reference unavailable"}</p><p className="text-xs text-muted-foreground">{transfer.transferCode || "Transfer code unavailable"} · {shortDate(transfer.createdAt)}{transfer.reason ? ` · ${transfer.reason}` : ""}</p></div>
                    <span className="text-right">{optionalMoney(transfer.amountGhs, transfer.currency)}<span className="block text-xs text-muted-foreground">{transfer.status}</span></span>
                  </div>
                )) : <p className="py-2 text-sm text-muted-foreground">No transfers returned.</p>}
              </div>
            </details>
          </div>
          <div className="flex items-center justify-between">
            <Button variant="outline" size="sm" disabled={historyPage <= 1 || isFetching} onClick={() => setHistoryPage((page) => page - 1)}>Previous</Button>
            <span className="text-xs text-muted-foreground">Page {historyPage} of {totalHistoryPages}</span>
            <Button variant="outline" size="sm" disabled={historyPage >= totalHistoryPages || isFetching} onClick={() => setHistoryPage((page) => page + 1)}>Next</Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Paystack values are read directly from its API. Platform ledger totals are internal, lifetime commission records; compare transaction references and split codes before treating them as settled cash.
          </p>
        </>)}
      </CardContent>
    </Card>
  );
}
