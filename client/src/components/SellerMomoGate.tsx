import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2, Smartphone, ShieldCheck } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { apiRequest, queryClient } from "@/lib/queryClient";

/**
 * First thing an approved seller sees: a centred card over a see-through
 * backdrop asking for their Mobile Money number. KiyuMart pays every seller's
 * share through a Paystack split to Mobile Money (bank payouts are off), so the
 * dashboard stays locked until the number is saved and Paystack accepts it.
 */

const TEAL = "#00796B";

const NETWORKS = [
  { value: "mtn", label: "MTN MoMo", prefixes: ["024", "025", "053", "054", "055", "059"] },
  { value: "vod", label: "Telecel Cash", prefixes: ["020", "050"] },
  { value: "atl", label: "AirtelTigo Money", prefixes: ["026", "027", "056", "057"] },
] as const;

type NetworkValue = (typeof NETWORKS)[number]["value"];

function normalizeNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 9) return `0${digits}`;
  if (digits.length === 12 && digits.startsWith("233")) return `0${digits.slice(3)}`;
  return digits;
}

export function hasMomoPayoutReady(store: any): boolean {
  return Boolean(
    store?.paystackSubaccountId &&
      store?.isPayoutVerified &&
      store?.payoutType === "mobile_money" &&
      store?.payoutDetails?.provider &&
      store?.payoutDetails?.mobileNumber,
  );
}

export default function SellerMomoGate() {
  const [location] = useLocation();
  const { user, isAuthenticated, logout } = useAuth() as any;

  const isApprovedSeller =
    isAuthenticated && user?.role === "seller" && user?.isApproved === true && user?.isActive !== false;
  const onSellerPage = location === "/seller" || location.startsWith("/seller/");

  const { data: store, isLoading } = useQuery<any>({
    queryKey: ["/api/stores/my-store"],
    enabled: isApprovedSeller && onSellerPage,
    retry: 1,
  });

  const [network, setNetwork] = useState<NetworkValue | "">("");
  const [number, setNumber] = useState("");
  const [confirmNumber, setConfirmNumber] = useState("");
  const [serverError, setServerError] = useState("");

  const normalized = normalizeNumber(number);
  const normalizedConfirm = normalizeNumber(confirmNumber);
  const chosen = NETWORKS.find((n) => n.value === network);

  const problem = useMemo(() => {
    if (!network) return "Choose your Mobile Money network.";
    if (normalized.length !== 10) return "Enter your 10-digit Mobile Money number, e.g. 024 123 4567.";
    if (chosen && !chosen.prefixes.some((p) => normalized.startsWith(p))) {
      return `That number doesn't look like ${chosen.label}. Check the network or the number.`;
    }
    if (normalizedConfirm !== normalized) return "The two numbers don't match.";
    return "";
  }, [network, normalized, normalizedConfirm, chosen]);

  const save = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/stores/${store.id}/setup-paystack`, {
        payoutType: "mobile_money",
        payoutDetails: { provider: network, mobileNumber: normalized },
      });
      return res.json();
    },
    onSuccess: async () => {
      setServerError("");
      await queryClient.invalidateQueries({ queryKey: ["/api/stores/my-store"] });
    },
    onError: (error: any) => {
      setServerError(
        error?.userMessage || error?.error || error?.message || "We couldn't save your Mobile Money number. Please try again.",
      );
    },
  });

  if (!isApprovedSeller || !onSellerPage || isLoading || !store?.id) return null;
  if (hasMomoPayoutReady(store)) return null;

  const showProblem = (number.length > 0 || confirmNumber.length > 0) && problem;

  return (
    <div
      className="fixed inset-0 z-[11000] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="momo-gate-title"
      data-testid="seller-momo-gate"
    >
      <div className="w-full max-w-md rounded-2xl border border-border bg-background p-6 shadow-2xl">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full" style={{ backgroundColor: TEAL }}>
          <Smartphone className="h-6 w-6 text-white" aria-hidden />
        </div>
        <h2 id="momo-gate-title" className="text-center text-xl font-semibold text-foreground">
          Add your Mobile Money number
        </h2>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          KiyuMart pays your share of every sale straight to this Mobile Money wallet through Paystack. Bank accounts
          aren't available. You'll reach your dashboard as soon as it's saved.
        </p>

        <form
          className="mt-5 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (problem || save.isPending) return;
            save.mutate();
          }}
        >
          <div>
            <p className="mb-2 text-sm font-medium text-foreground">Network</p>
            <div className="grid grid-cols-3 gap-2">
              {NETWORKS.map((n) => {
                const active = network === n.value;
                return (
                  <button
                    key={n.value}
                    type="button"
                    onClick={() => setNetwork(n.value)}
                    className="rounded-lg border px-2 py-2.5 text-xs font-semibold transition-colors"
                    style={
                      active
                        ? { backgroundColor: TEAL, borderColor: TEAL, color: "#fff" }
                        : undefined
                    }
                    aria-pressed={active}
                    data-testid={`momo-network-${n.value}`}
                  >
                    {n.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-foreground">Mobile Money number</span>
            <input
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              placeholder="024 123 4567"
              className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base text-foreground outline-none focus:border-[#00796B]"
              data-testid="momo-number"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-foreground">Type it again</span>
            <input
              type="tel"
              inputMode="numeric"
              value={confirmNumber}
              onChange={(e) => setConfirmNumber(e.target.value)}
              placeholder="024 123 4567"
              className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base text-foreground outline-none focus:border-[#00796B]"
              data-testid="momo-number-confirm"
            />
          </label>

          {showProblem ? <p className="text-sm text-red-600">{problem}</p> : null}
          {serverError ? <p className="text-sm text-red-600" data-testid="momo-error">{serverError}</p> : null}

          <button
            type="submit"
            disabled={Boolean(problem) || save.isPending}
            className="flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
            style={{ backgroundColor: TEAL }}
            data-testid="momo-save"
          >
            {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {save.isPending ? "Checking with Paystack…" : "Save and continue"}
          </button>
        </form>

        <div className="mt-4 flex items-start gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" style={{ color: TEAL }} aria-hidden />
          <span>Use a wallet registered in your name or your business name, so your payouts reach you. You can change it later in Payment setup.</span>
        </div>

        {typeof logout === "function" ? (
          <button
            type="button"
            onClick={() => logout()}
            className="mt-4 w-full text-center text-xs text-muted-foreground underline"
          >
            Log out
          </button>
        ) : null}
      </div>
    </div>
  );
}
