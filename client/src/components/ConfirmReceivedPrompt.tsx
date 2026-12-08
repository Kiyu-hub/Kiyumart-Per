import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { PackageCheck } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { displayOrderNumber } from "@/lib/orderNumber";

/**
 * Asks the buyer "Did you get your order?" once a shop-booked delivery is on
 * its way. "Yes" completes it; "Not yet" asks again in 12 hours; "Report a
 * problem" opens the report page. Sellers can't mark deliveries done.
 */
const SNOOZE_KEY = "kiyumart:receivedSnooze";
const SNOOZE_MS = 12 * 60 * 60 * 1000;

function snoozed(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(SNOOZE_KEY) || "{}") || {}; } catch { return {}; }
}

export default function ConfirmReceivedPrompt() {
  const { user } = useAuth();
  const [location, navigate] = useLocation();
  const [hidden, setHidden] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isBuyer = user?.role === "buyer";

  const { data: orders = [] } = useQuery<any[]>({
    queryKey: ["/api/orders", "buyer-orders"],
    queryFn: async () => {
      const r = await fetch("/api/orders?context=buyer", { credentials: "include" });
      if (!r.ok) return [];
      const d = await r.json();
      return Array.isArray(d) ? d : Array.isArray(d?.orders) ? d.orders : [];
    },
    enabled: isBuyer,
    refetchInterval: 120000,
    staleTime: 60000,
  });

  const order = useMemo(() => {
    const s = snoozed();
    return orders.find((o) =>
      ["en_route", "delivered"].includes(String(o?.status || "").toLowerCase()) &&
      o.paymentStatus === "completed" &&
      Date.now() - new Date(o.deliveredAt || o.updatedAt || o.createdAt).getTime() >= 60 * 60 * 1000 &&
      o.id !== hidden &&
      Date.now() - Number(s[o.id] || 0) > SNOOZE_MS,
    );
  }, [orders, hidden]);

  const confirm = useMutation({
    mutationFn: async (id: string) => {
      const r = await fetch(`/api/orders/${id}/confirm-received`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body?.error || "Couldn't save. Please try again.");
      return body;
    },
    onSuccess: (_d, id) => {
      setHidden(id);
      setError(null);
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
    },
    onError: (e: any) => setError(e?.message || "Couldn't save. Please try again."),
  });

  // Not on payment/checkout screens, and not for anyone but buyers.
  if (!isBuyer || !order || /^\/(payment|checkout|cart\/|p\/)/.test(location)) return null;

  const later = () => {
    const s = snoozed();
    s[order.id] = Date.now();
    try { localStorage.setItem(SNOOZE_KEY, JSON.stringify(s)); } catch { /* ignore */ }
    setHidden(order.id);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Did you get your order?" data-testid="confirm-received-prompt"
      style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(0,0,0,.4)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div style={{ width: "100%", maxWidth: 440, background: "var(--background, #fff)", color: "inherit", borderRadius: "20px 20px 0 0", padding: "22px 22px calc(22px + env(safe-area-inset-bottom))", textAlign: "center" }}>
        <PackageCheck size={30} color="#00796B" style={{ margin: "0 auto" }} />
        <div style={{ fontSize: 18, fontWeight: 700, marginTop: 10 }}>Did you get your order?</div>
        <div style={{ fontSize: 14, color: "#6B6B6B", marginTop: 6, lineHeight: 1.45 }}>
          Order {displayOrderNumber(order)}{order.sellerInfo?.storeName ? ` from ${order.sellerInfo.storeName}` : ""} is on its way to you.
        </div>
        {error && <div style={{ fontSize: 13, color: "#B3261E", marginTop: 8 }}>{error}</div>}
        <button type="button" data-testid="button-prompt-received" disabled={confirm.isPending} onClick={() => confirm.mutate(order.id)}
          style={{ marginTop: 16, width: "100%", height: 48, borderRadius: 24, border: 0, background: "#00796B", color: "#fff", fontSize: 15, fontWeight: 700, cursor: "pointer" }}>
          {confirm.isPending ? "Saving…" : "Yes, I've got it"}
        </button>
        <button type="button" onClick={later}
          style={{ marginTop: 10, width: "100%", height: 46, borderRadius: 24, border: "1px solid rgba(127,127,127,.35)", background: "transparent", color: "inherit", fontSize: 15, fontWeight: 600, cursor: "pointer" }}>
          Not yet
        </button>
        <button type="button" onClick={() => { later(); navigate(`/report-case?orderId=${encodeURIComponent(order.id)}`); }}
          style={{ marginTop: 6, width: "100%", height: 40, border: 0, background: "transparent", color: "#B3261E", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>
          Report a problem
        </button>
      </div>
    </div>
  );
}
