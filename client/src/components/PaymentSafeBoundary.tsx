import React from "react";
import { isStaleChunkError, reloadForStaleChunk } from "@/lib/staleChunkReload";
import { getPendingPayment } from "@/lib/pendingPayment";

/**
 * Wraps checkout and payment pages. If anything on these pages breaks, the buyer
 * never sees a crash: when a payment was open we send them to the check page for
 * that payment (it confirms with Paystack and shows the order); otherwise they get
 * a calm screen with "Try again" and "My orders".
 */
interface State { hasError: boolean; reference: string | null }

function report(error: unknown) {
  try {
    const body = JSON.stringify({
      message: `[payment] ${String((error as any)?.message || error || "").slice(0, 280)}`,
      stack: String((error as any)?.stack || "").slice(0, 1500),
      path: window.location.pathname,
      width: window.innerWidth,
    });
    void fetch("/api/client-errors", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => undefined);
  } catch { /* ignore */ }
}

const primary: React.CSSProperties = { height: 46, padding: "0 22px", borderRadius: 999, border: 0, background: "#00796B", color: "#fff", fontWeight: 700, cursor: "pointer", width: "100%" };
const ghost: React.CSSProperties = { height: 46, padding: "0 22px", borderRadius: 999, border: "1px solid #d4d4d4", background: "transparent", color: "inherit", fontWeight: 600, cursor: "pointer", width: "100%" };

export default class PaymentSafeBoundary extends React.Component<React.PropsWithChildren<{}>, State> {
  private timer: number | null = null;
  state: State = { hasError: false, reference: null };

  static getDerivedStateFromError(): Partial<State> {
    return { hasError: true, reference: getPendingPayment() };
  }

  componentDidCatch(error: Error) {
    if (isStaleChunkError(error)) {
      reloadForStaleChunk();
      return;
    }
    console.error("Payment page problem:", error);
    report(error);
    const reference = getPendingPayment();
    if (reference && !window.location.pathname.startsWith("/payment/verify")) {
      this.timer = window.setTimeout(() => this.checkPayment(reference), 1200);
    }
  }

  componentWillUnmount() {
    if (this.timer) window.clearTimeout(this.timer);
  }

  checkPayment = (reference: string) => {
    window.location.assign(`/payment/verify?reference=${encodeURIComponent(reference)}`);
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    const { reference } = this.state;
    return (
      <div style={{ minHeight: "70vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
        <div style={{ maxWidth: 380, width: "100%", textAlign: "center", display: "grid", gap: 12 }}>
          <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>
            {reference ? "Checking your payment…" : "This page didn't load properly"}
          </h1>
          <p style={{ margin: 0, color: "#666", fontSize: 14, lineHeight: 1.5 }}>
            {reference
              ? "We're confirming your payment with Paystack. You won't be charged twice."
              : "Nothing was lost. Try again, or open your orders to see where things stand."}
          </p>
          {reference ? (
            <button type="button" style={primary} onClick={() => this.checkPayment(reference)}>Check my payment</button>
          ) : (
            <button type="button" style={primary} onClick={() => window.location.reload()}>Try again</button>
          )}
          <button type="button" style={ghost} onClick={() => window.location.assign("/orders")}>My orders</button>
        </div>
      </div>
    );
  }
}
