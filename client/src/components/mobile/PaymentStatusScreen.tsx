import type { ReactNode } from "react";
import { Loader2, AlertCircle, ShieldCheck } from "lucide-react";
import { SUB_F, SUB_TEAL } from "@/components/mobile/MobileSubpage";

/**
 * Phone payment states, kept deliberately simple: a clean full screen while the
 * secure payment opens or the payment is confirmed, and a small sheet when a
 * payment wasn't completed. No technical detail is shown to the buyer.
 */

/**
 * "Confirming your payment" (approved design V2 · Ring, 5 Dec 2026): the amount held
 * inside a slow teal ring that draws and turns, a calm line underneath and
 * "Secured by Paystack" at the bottom. Plain white (or black), teal only.
 */
export function ConfirmingRing({ isDark, amountLabel, methodLabel, kicker = "CONFIRMING", title, text, children, testId = "payment-confirming" }: {
  isDark?: boolean;
  amountLabel?: string;
  methodLabel?: string;
  kicker?: string;
  title?: string;
  text?: ReactNode;
  children?: ReactNode;
  testId?: string;
}) {
  const dark = Boolean(isDark);
  const bg = dark ? "#000000" : "#FFFFFF";
  const ink = dark ? "#F5F5F5" : "#1A1A1A";
  const soft = dark ? "#A3A3A3" : "#6B6B6B";
  const track = dark ? "#262626" : "#EFEFEF";
  const amountSize = !amountLabel ? 0 : amountLabel.length > 12 ? 24 : amountLabel.length > 10 ? 27 : 30;
  return (
    <div role="status" aria-live="polite" data-testid={testId} data-fullscreen=""
      style={{ position: "fixed", inset: 0, zIndex: 9000, background: bg, color: ink, fontFamily: SUB_F, display: "flex", flexDirection: "column", alignItems: "center", overflowY: "auto",
        padding: "max(24px, env(safe-area-inset-top, 0px)) 28px calc(28px + env(safe-area-inset-bottom, 0px))", boxSizing: "border-box" }}>
      <style>{`
        @keyframes kmRingTurn { to { transform: rotate(360deg) } }
        @keyframes kmRingDraw { 0% { stroke-dashoffset: 600 } 50% { stroke-dashoffset: 160 } 100% { stroke-dashoffset: 600 } }
        @media (prefers-reduced-motion: reduce) { .km-ring-arc { animation-duration: 6s !important } }
      `}</style>
      <div style={{ flex: "1 1 0", minHeight: 24, maxHeight: 130 }} />
      <div style={{ position: "relative", width: 236, height: 236, flexShrink: 0 }}>
        <svg width="236" height="236" viewBox="0 0 236 236" aria-hidden="true" style={{ position: "absolute", inset: 0 }}>
          <circle cx="118" cy="118" r="108" fill="none" stroke={track} strokeWidth="3" />
          <circle className="km-ring-arc" cx="118" cy="118" r="108" fill="none" stroke={SUB_TEAL} strokeWidth="3" strokeLinecap="round" strokeDasharray="679"
            style={{ transformOrigin: "118px 118px", animation: "kmRingTurn 2.4s linear infinite, kmRingDraw 2.4s ease-in-out infinite" }} />
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: "0 26px" }}>
          <div style={{ fontSize: 12, color: soft, letterSpacing: "0.06em", fontWeight: 600 }}>{kicker}</div>
          {amountLabel
            ? <div style={{ fontSize: amountSize, fontWeight: 800, marginTop: 6, letterSpacing: -0.4, whiteSpace: "nowrap" }}>{amountLabel}</div>
            : <div style={{ fontSize: 22, fontWeight: 800, marginTop: 6 }}>KiyuMart</div>}
          {methodLabel && <div style={{ fontSize: 13, color: soft, marginTop: 6 }}>{methodLabel}</div>}
        </div>
      </div>
      <div style={{ textAlign: "center", paddingTop: 40, maxWidth: 340 }}>
        <div style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.3 }}>{title || "Hold on, we're confirming your payment"}</div>
        <div style={{ fontSize: 15, color: soft, marginTop: 8, lineHeight: 1.5 }}>
          {text ?? <>This usually takes a few seconds.<br />Please keep this screen open.</>}
        </div>
      </div>
      {children}
      <div style={{ flex: "1 1 0", minHeight: 24 }} />
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: soft }}>
        <ShieldCheck size={15} color={soft} strokeWidth={1.8} aria-hidden="true" /> Secured by Paystack
      </div>
    </div>
  );
}

type Props =
  | { state: "opening"; isDark?: boolean }
  | { state: "confirming"; isDark?: boolean; amountLabel?: string; methodLabel?: string }
  | {
      state: "failed";
      isDark?: boolean;
      amountLabel: string;
      failureMessage?: string;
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
          <div style={{ fontSize: 15, color: soft, marginTop: 6 }}>{props.failureMessage || "No money was taken. You can try again."}</div>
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

  if (props.state === "confirming") {
    return <ConfirmingRing isDark={dark} amountLabel={props.amountLabel} methodLabel={props.methodLabel} />;
  }

  const title = "Opening secure payment";
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid={`payment-${props.state}`}
      style={{ position: "fixed", inset: 0, zIndex: 9000, background: bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18, fontFamily: SUB_F, padding: 32, textAlign: "center" }}
    >
      <Loader2 size={44} color={SUB_TEAL} className="animate-spin" />
      <div style={{ fontSize: 19, fontWeight: 700, color: ink }}>{title}</div>
    </div>
  );
}
