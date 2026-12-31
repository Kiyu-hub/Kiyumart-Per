import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle2, AlertTriangle, RefreshCw } from "lucide-react";

type Health = {
  keyMode: "live" | "test" | "missing";
  publicKeyMode: "live" | "test" | "missing";
  keysAccepted: boolean;
  currencies: string[];
  subaccountsOnPaystack: number | null;
  commissionRatePercent: number;
  sellersWithMomo?: number;
  sellersConfiguredForSplit?: number;
  sellersReadyForSplit?: number;
  subaccountCheckAvailable?: boolean;
  problems: string[];
  lastPaystackRefusal?: { at: string; message: string; title: string };
  keySource?: { secret: "settings" | "env" | "missing"; public: "settings" | "env" | "missing" };
  secretKeyEnding?: string;
  publicKeyEnding?: string;
};

function Row({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  return (
    <div className="flex items-center justify-between py-2 border-b last:border-0 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={`font-medium ${ok === false ? "text-red-600" : ok ? "text-[#00796B]" : ""}`}>{value}</span>
    </div>
  );
}

/** Paystack status for admins: keys, mode, currency and seller split readiness. */
export default function PaystackHealthCard() {
  const queryClient = useQueryClient();
  const { data, isFetching, refetch, error } = useQuery<Health>({
    queryKey: ["/api/admin/paystack/health"],
    staleTime: 60_000,
  });
  const reconcile = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/admin/paystack/reconcile-seller-accounts", {
        method: "POST",
        credentials: "include",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || `Seller account reconciliation failed (${response.status})`);
      return payload as { message?: string };
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["/api/admin/paystack/health"] });
    },
  });

  return (
    <div className="rounded-lg border p-4 mb-4" data-testid="paystack-health">
      <div className="flex items-center justify-between mb-2">
        <div>
          <h4 className="text-sm font-semibold">Payment check</h4>
          <p className="text-xs text-muted-foreground">Checks your Paystack keys and seller splits. Nothing is charged.</p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => reconcile.mutate()}
            disabled={!data?.keysAccepted || reconcile.isPending}
          >
            {reconcile.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            <span className="ml-2">Reconcile seller accounts</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            <span className="ml-2">Check again</span>
          </Button>
        </div>
      </div>

      {error ? <p className="text-sm text-red-600">Could not run the check. Try again.</p> : null}
      {reconcile.error ? <p role="alert" className="mb-2 text-sm text-red-600">{reconcile.error.message}</p> : null}
      {reconcile.data?.message ? <p role="status" className="mb-2 text-sm text-muted-foreground">{reconcile.data.message}</p> : null}
      {!data && isFetching ? <p className="text-sm text-muted-foreground">Checking…</p> : null}

      {data ? (
        <>
          {data.problems.length === 0 ? (
            <div className="flex items-center gap-2 text-sm text-[#00796B] font-medium mb-2">
              <CheckCircle2 className="h-4 w-4" /> Paystack connection checks passed. No transaction was initiated.
            </div>
          ) : (
            <div className="space-y-1 mb-2">
              {data.problems.map((p) => (
                <div key={p} className="flex items-start gap-2 text-sm text-red-700">
                  <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" /> <span>{p}</span>
                </div>
              ))}
            </div>
          )}
          <Row label="Paystack accepts the secret key" value={data.keysAccepted ? "Yes" : "No"} ok={data.keysAccepted} />
          <Row label="Mode" value={data.keyMode === "live" ? "Live (real money)" : data.keyMode === "test" ? "Test (no real money)" : "Not set"} ok={data.keyMode === "live"} />
          <Row
            label="Keys in use"
            value={`Secret ${data.secretKeyEnding ?? "—"} · Public ${data.publicKeyEnding ?? "—"} (${data.keySource?.secret === "env" ? "server environment" : data.keySource?.secret === "settings" ? "Settings" : "none"})`}
          />
          <Row label="Account currency" value={data.currencies.join(", ") || "—"} ok={data.currencies.includes("GHS")} />
          <Row label="Default platform commission" value={`${data.commissionRatePercent}%`} />
          <Row
            label="Active, verified GHS seller subaccounts"
            value={
              !data.subaccountCheckAvailable
                ? "Not verified"
                : `${data.sellersReadyForSplit ?? 0} of ${data.sellersConfiguredForSplit ?? 0} configured`
            }
            ok={
              !data.subaccountCheckAvailable || (data.sellersConfiguredForSplit ?? 0) === 0
                ? undefined
                : data.sellersReadyForSplit === data.sellersConfiguredForSplit
            }
          />
          <p className="mt-2 text-xs text-muted-foreground">
            Checkout sends per-order flat shares. Subaccount percentage settings are a fallback, not the live order split rule.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Reconciliation links only unique active Paystack wallets that match the seller’s saved number and network. Orphaned KiyuMart subaccounts may be disabled.
          </p>
          {data.lastPaystackRefusal ? (
            <p className="text-xs text-muted-foreground mt-2">
              Last Paystack refusal ({new Date(data.lastPaystackRefusal.at).toLocaleString()}): {data.lastPaystackRefusal.message}
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
