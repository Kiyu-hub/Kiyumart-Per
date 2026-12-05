import { Loader2, AlertCircle } from "lucide-react";
import { SUB_F, SUB_TEAL } from "@/components/mobile/MobileSubpage";

/**
 * Phone payment states, kept deliberately simple: a clean full screen while the
 * secure payment opens or the payment is confirmed, and a small sheet when a
 * payment wasn't completed. No technical detail is shown to the buyer.
 */

type Props =
  | { state: "opening" | "confirming"; isDark?: boolean }
  | {
      state: "failed";
      isDark?: boolean;
      amountLabel: string;
      onRetry: () => void;
      onClose: () => void;
    };

export default function PaymentStatusScreen(props: Props) {
  const dark = Boolean(props.isDark);
  const bg = dark ? "#000000" : "#FFFFFF";
  const ink = dark ? "#F5F5F5" : "#1A1A1A";
  const soft = dark ? "#A3A3A3" : "#6B6B6B";

  if (props.state === "failed") {
    return (
      <div
        role="dialog"
        data-fullscreen=""
        aria-modal="true"
        aria-labelledby="pay-failed-title"
        data-testid="payment-not-completed"
        style={{ position: "fixed", inset: 0, zIndex: 9000, background: "rgba(0,0,0,.4)", display: "flex", alignItems: "flex-end", fontFamily: SUB_F }}
        onClick={props.onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ width: "100%", background: bg, borderRadius: "24px 24px 0 0", padding: "12px 24px calc(24px + env(safe-area-inset-bottom, 0px))", textAlign: "center" }}
        >
          <div style={{ width: 40, height: 4, borderRadius: 2, background: dark ? "#333" : "#DADADA", margin: "0 auto 18px" }} />
          <AlertCircle size={40} color="#B26A00" strokeWidth={1.75} style={{ margin: "0 auto" }} />
          <div id="pay-failed-title" style={{ fontSize: 20, fontWeight: 700, color: ink, marginTop: 12 }}>Payment not completed</div>
          <div style={{ fontSize: 15, color: soft, marginTop: 6 }}>No money was taken. You can try again.</div>
          <button
            type="button"
            onClick={props.onRetry}
            data-testid="payment-try-again"
            style={{ width: "100%", height: 52, marginTop: 22, border: 0, borderRadius: 26, background: SUB_TEAL, color: "#FFFFFF", fontSize: 16, fontWeight: 700, fontFamily: SUB_F, cursor: "pointer" }}
          >
            Try again · {props.amountLabel}
          </button>
          <button
            type="button"
            onClick={props.onClose}
            style={{ width: "100%", height: 46, marginTop: 6, border: 0, background: "transparent", color: ink, fontSize: 15, fontWeight: 600, fontFamily: SUB_F, cursor: "pointer" }}
          >
            Not now
          </button>
        </div>
      </div>
    );
  }

  const title = props.state === "opening" ? "Opening secure payment" : "Confirming your payment";
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid={`payment-${props.state}`}
      style={{ position: "fixed", inset: 0, zIndex: 9000, background: bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18, fontFamily: SUB_F, padding: 32, textAlign: "center" }}
    >
      <Loader2 size={44} color={SUB_TEAL} className="animate-spin" />
      <div style={{ fontSize: 19, fontWeight: 700, color: ink }}>{title}</div>
      {props.state === "confirming" && <div style={{ fontSize: 14, color: soft, marginTop: -10 }}>Please keep the app open.</div>}
    </div>
  );
}
