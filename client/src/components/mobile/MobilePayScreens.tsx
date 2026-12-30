import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, CreditCard, Lock, Smartphone } from "lucide-react";
import { SUB_F, SUB_TEAL } from "@/components/mobile/MobileSubpage";
import { fetchSameOriginJson } from "@/lib/queryClient";
import { ConfirmingRing } from "@/components/mobile/PaymentStatusScreen";
import { isInsufficientFundsReason } from "@/lib/paymentFailure";

/**
 * Paying on KiyuMart's own screens (approved proposal 2, 5 Dec 2026):
 *   B1 choose Mobile Money or card → B2 network + number → B3 "Check your phone"
 *   (polls until approved, 3-minute window) → B4 code, only if the network asks.
 * Card goes on to Paystack's secure card window (handled by the caller).
 */

export type MomoProvider = "mtn" | "vod" | "atl";

const NETWORKS: Array<{ value: MomoProvider; label: string; prefixes: string[] }> = [
  { value: "mtn", label: "MTN", prefixes: ["024", "025", "053", "054", "055", "059"] },
  { value: "vod", label: "Telecel", prefixes: ["020", "050"] },
  { value: "atl", label: "AirtelTigo", prefixes: ["026", "027", "056", "057"] },
];

export function normalizeMomoNumber(raw: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 9) return `0${digits}`;
  if (digits.length === 12 && digits.startsWith("233")) return `0${digits.slice(3)}`;
  return digits;
}

export function guessNetwork(number: string): MomoProvider | "" {
  const n = normalizeMomoNumber(number);
  return NETWORKS.find((net) => net.prefixes.some((p) => n.startsWith(p)))?.value || "";
}

function formatNumber(n: string) {
  const d = normalizeMomoNumber(n);
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : n;
}

function colors(dark: boolean) {
  return {
    bg: dark ? "#000000" : "#FFFFFF",
    ink: dark ? "#F5F5F5" : "#1A1A1A",
    soft: dark ? "#A3A3A3" : "#6B6B6B",
    line: dark ? "#2A2A2A" : "#D6D6D6",
    tint: dark ? "#10302C" : "#E6F2F0",
    panel: dark ? "#141414" : "#FAFAFA",
    chip: dark ? "#1C1C1C" : "#F4F4F4",
  };
}

const primaryStyle = (enabled = true): React.CSSProperties => ({
  width: "100%", height: 52, border: 0, borderRadius: 26, background: SUB_TEAL, color: "#FFFFFF",
  fontSize: 16, fontWeight: 700, fontFamily: SUB_F, cursor: enabled ? "pointer" : "default", opacity: enabled ? 1 : 0.5,
});

function Header({ title, onBack, c }: { title: string; onBack: () => void; c: ReturnType<typeof colors> }) {
  return (
    <header style={{ display: "flex", alignItems: "center", height: 56, padding: "0 8px", paddingTop: "env(safe-area-inset-top, 0px)" }}>
      <button type="button" aria-label="Back" onClick={onBack} style={{ width: 44, height: 44, border: 0, background: "transparent", display: "grid", placeItems: "center", cursor: "pointer" }}>
        <ChevronLeft size={24} color={c.ink} strokeWidth={2} />
      </button>
      <div style={{ flex: 1, textAlign: "center", fontSize: 17, fontWeight: 700, color: c.ink }}>{title}</div>
      <div style={{ width: 44 }} />
    </header>
  );
}

const fullScreen = (c: ReturnType<typeof colors>): React.CSSProperties => ({
  position: "fixed", inset: 0, zIndex: 9000, background: c.bg, color: c.ink, fontFamily: SUB_F, overflowY: "auto",
});

/* B1 — How would you like to pay? */
export function PayMethodSheet({ isDark, amountLabel, onMobileMoney, onCard, onClose }: {
  isDark?: boolean; amountLabel: string; onMobileMoney: () => void; onCard: () => void; onClose: () => void;
}) {
  const c = colors(Boolean(isDark));
  const [choice, setChoice] = useState<"momo" | "card">("momo");
  const option = (value: "momo" | "card", Icon: typeof Smartphone, title: string, sub: string) => {
    const on = choice === value;
    return (
      <button
        type="button"
        onClick={() => setChoice(value)}
        data-testid={`pay-method-${value}`}
        aria-pressed={on}
        style={{ width: "100%", display: "flex", alignItems: "center", gap: 14, minHeight: 64, padding: "0 16px", marginBottom: 10, border: on ? `2px solid ${SUB_TEAL}` : `1px solid ${c.line}`, borderRadius: 16, background: c.bg, color: c.ink, textAlign: "left", cursor: "pointer", fontFamily: SUB_F }}
      >
        <Icon size={24} color={c.ink} strokeWidth={1.75} />
        <span style={{ flex: 1 }}>
          <span style={{ display: "block", fontSize: 16, fontWeight: 600 }}>{title}</span>
          <span style={{ display: "block", fontSize: 13, color: c.soft, marginTop: 2 }}>{sub}</span>
        </span>
        <span style={{ width: 22, height: 22, borderRadius: 11, border: `2px solid ${on ? SUB_TEAL : c.line}`, display: "grid", placeItems: "center" }}>
          {on && <span style={{ width: 10, height: 10, borderRadius: 5, background: SUB_TEAL }} />}
        </span>
      </button>
    );
  };
  return (
    <div role="dialog"
        data-fullscreen="" aria-modal="true" aria-labelledby="pay-method-title" onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 9000, background: "rgba(0,0,0,.42)", display: "flex", alignItems: "flex-end", fontFamily: SUB_F }}>
      <div onClick={(e) => e.stopPropagation()} data-testid="pay-method-sheet"
        style={{ width: "100%", background: c.bg, borderRadius: "24px 24px 0 0", padding: "10px 24px calc(24px + env(safe-area-inset-bottom, 0px))" }}>
        <div style={{ width: 40, height: 4, borderRadius: 2, background: c.line, margin: "0 auto 14px" }} />
        <div id="pay-method-title" style={{ fontSize: 20, fontWeight: 700, color: c.ink }}>How would you like to pay?</div>
        <div style={{ fontSize: 14, color: c.soft, margin: "4px 0 16px" }}>{amountLabel}</div>
        {option("momo", Smartphone, "Mobile Money", "MTN · Telecel · AirtelTigo")}
        {option("card", CreditCard, "Card", "Visa · Mastercard")}
        <button type="button" data-testid="pay-method-continue" onClick={choice === "momo" ? onMobileMoney : onCard} style={{ ...primaryStyle(), marginTop: 8 }}>
          Continue
        </button>
      </div>
    </div>
  );
}

/* B2 — Network + Mobile Money number */
export function MomoNumberScreen({ isDark, amountLabel, initialNumber, initialNetwork, busy, error, onPay, onBack }: {
  isDark?: boolean; amountLabel: string; initialNumber?: string; initialNetwork?: MomoProvider | "";
  busy?: boolean; error?: string; onPay: (provider: MomoProvider, phone: string) => void; onBack: () => void;
}) {
  const c = colors(Boolean(isDark));
  const [number, setNumber] = useState(initialNumber ? formatNumber(initialNumber) : "");
  const [network, setNetwork] = useState<MomoProvider | "">(initialNetwork || guessNetwork(initialNumber || ""));
  const normalized = normalizeMomoNumber(number);
  const chosen = NETWORKS.find((n) => n.value === network);
  const problem = useMemo(() => {
    if (!network) return "Choose your network.";
    if (normalized.length !== 10) return "Enter your 10-digit Mobile Money number.";
    if (chosen && !chosen.prefixes.some((p) => normalized.startsWith(p))) return `That number isn't ${chosen.label}. Check the network or the number.`;
    return "";
  }, [network, normalized, chosen]);
  const showProblem = normalized.length >= 10 && problem;
  return (
    <div style={fullScreen(c)} data-testid="momo-number-screen">
      <Header title="Mobile Money" onBack={onBack} c={c} />
      <div style={{ textAlign: "center", padding: "8px 24px 0" }}>
        <div style={{ fontSize: 13, color: c.soft }}>You're paying</div>
        <div style={{ fontSize: 34, fontWeight: 800, marginTop: 2 }}>{amountLabel}</div>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); if (!problem && !busy) onPay(network as MomoProvider, normalized); }} style={{ padding: "0 24px" }}>
        <div style={{ padding: "26px 0 8px", fontSize: 14, fontWeight: 600 }}>Network</div>
        <div style={{ display: "flex", gap: 8 }}>
          {NETWORKS.map((n) => {
            const on = network === n.value;
            return (
              <button key={n.value} type="button" onClick={() => setNetwork(n.value)} aria-pressed={on} data-testid={`momo-pay-network-${n.value}`}
                style={{ flex: 1, height: 44, borderRadius: 12, border: `1px solid ${on ? SUB_TEAL : c.line}`, background: on ? SUB_TEAL : c.bg, color: on ? "#FFFFFF" : c.ink, fontSize: 13, fontWeight: 700, fontFamily: SUB_F, cursor: "pointer" }}>
                {n.label}
              </button>
            );
          })}
        </div>
        <label style={{ display: "block", paddingTop: 20, fontSize: 14, fontWeight: 600 }}>
          Mobile Money number
          <input type="tel" inputMode="numeric" autoComplete="tel" value={number} data-testid="momo-pay-number"
            onChange={(e) => { setNumber(e.target.value); const g = guessNetwork(e.target.value); if (g && !network) setNetwork(g); }}
            placeholder="024 123 4567"
            style={{ display: "block", width: "100%", boxSizing: "border-box", height: 48, marginTop: 6, border: `1px solid ${c.line}`, borderRadius: 12, padding: "0 14px", fontSize: 16, color: c.ink, background: c.bg, fontFamily: SUB_F }} />
        </label>
        {(showProblem || error) && <div style={{ marginTop: 10, fontSize: 14, color: "#C62828" }} data-testid="momo-pay-error">{error || problem}</div>}
        <button type="submit" disabled={Boolean(problem) || busy} data-testid="momo-pay-submit" style={{ ...primaryStyle(!problem && !busy), marginTop: 26 }}>
          {busy ? "Sending request…" : `Pay ${amountLabel}`}
        </button>
      </form>
      <div style={{ display: "flex", gap: 8, justifyContent: "center", alignItems: "center", margin: "14px 24px 0", fontSize: 12, color: c.soft }}>
        <Lock size={14} color={c.soft} /> <span>You'll approve it on your phone with your MoMo PIN.</span>
      </div>
    </div>
  );
}

const MOMO_OTP_GRACE_MS = 3 * 60 * 1000;

/* B3 + B4 — Check your phone (polls), and the code screen when the network asks */
export function MomoApproveScreen({ isDark, reference, phone, amountLabel, initialStatus, provider, guestPaymentAccess, onPaid, onFailed, onChangeNumber }: {
  isDark?: boolean; reference: string; phone: string; amountLabel: string; initialStatus?: string; provider?: string;
  guestPaymentAccess?: { orderId: string; token: string };
  onPaid: (orderId: string) => void | boolean | Promise<void | boolean>; onFailed: (reason?: string) => void; onChangeNumber: () => void;
}) {
  const c = colors(Boolean(isDark));
  const WINDOW = 1800;
  const [left, setLeft] = useState(WINDOW);
  const [otpLeft, setOtpLeft] = useState(MOMO_OTP_GRACE_MS / 1000);
  const [needsCode, setNeedsCode] = useState(initialStatus === "send_otp");
  const [status, setStatus] = useState(String(initialStatus || ""));
  const [code, setCode] = useState("");
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeError, setCodeError] = useState("");
  const done = useRef(false);
  const needsCodeRef = useRef(initialStatus === "send_otp");
  const otpRequestedAtRef = useRef<number | null>(initialStatus === "send_otp" ? Date.now() : null);
  // Keep the latest callbacks without restarting the polling on every re-render.
  const onPaidRef = useRef(onPaid); onPaidRef.current = onPaid;
  const onFailedRef = useRef(onFailed); onFailedRef.current = onFailed;
  const guestHeaders = guestPaymentAccess
    ? {
        "X-Guest-Payment-Order": guestPaymentAccess.orderId,
        "X-Guest-Payment-Access": guestPaymentAccess.token,
      }
    : undefined;
  const statusUrl = guestPaymentAccess
    ? `/api/public/payments/momo/${encodeURIComponent(reference)}`
    : `/api/payments/momo/${encodeURIComponent(reference)}`;
  const otpUrl = guestPaymentAccess
    ? `/api/public/payments/momo/${encodeURIComponent(reference)}/otp`
    : `/api/payments/momo/${encodeURIComponent(reference)}/otp`;

  useEffect(() => {
    const tick = setInterval(() => {
      setLeft((s) => Math.max(0, s - 1));
      if (otpRequestedAtRef.current !== null) {
        setOtpLeft(Math.max(0, Math.ceil((otpRequestedAtRef.current + MOMO_OTP_GRACE_MS - Date.now()) / 1000)));
      }
    }, 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const started = Date.now();
    const poll = async () => {
      if (stopped || done.current) return;
      try {
        const r = await fetchSameOriginJson<{ status: string; orderId?: string; orderIds?: string[]; displayText?: string }>(
          statusUrl, { cache: "no-store", headers: guestHeaders },
          { timeoutMs: 30_000 },
        );
        if (stopped || done.current) return;
        if (r.status === "success" && (r.orderId || r.orderIds?.[0])) {
          const confirmed = await onPaidRef.current(String(r.orderId || r.orderIds![0]));
          if (stopped) return;
          if (confirmed === false) {
            setStatus("processing");
            timer = setTimeout(poll, 5000);
            return;
          }
          done.current = true;
          return;
        }
        if (r.status === "failed") {
          const waitingForOtp = otpRequestedAtRef.current !== null && Date.now() - otpRequestedAtRef.current < MOMO_OTP_GRACE_MS;
          if (!waitingForOtp || isInsufficientFundsReason(r.displayText)) {
            done.current = true;
            onFailedRef.current(r.displayText);
            return;
          }
          setStatus(needsCodeRef.current ? "send_otp" : "pending");
        }
        if (r.status === "send_otp") {
          if (!needsCodeRef.current || otpRequestedAtRef.current === null) {
            otpRequestedAtRef.current = Date.now();
            setOtpLeft(MOMO_OTP_GRACE_MS / 1000);
          }
          needsCodeRef.current = true;
          setNeedsCode(true);
        }
        if (r.status) setStatus(String(r.status));
      } catch { /* keep waiting; network blips are normal on phones */ }
      if (!needsCodeRef.current && Date.now() - started > (WINDOW + 30) * 1000) { done.current = true; onFailedRef.current(); return; }
      timer = setTimeout(poll, 5000);
    };
    timer = setTimeout(poll, 6000);
    return () => { stopped = true; clearTimeout(timer); };
  }, [reference, statusUrl, guestPaymentAccess?.orderId, guestPaymentAccess?.token]);

  const submitCode = async () => {
    setCodeBusy(true); setCodeError("");
    try {
      const r = await fetchSameOriginJson<{ status: string; displayText?: string }>(otpUrl, {
        method: "POST", headers: { "Content-Type": "application/json", ...(guestHeaders || {}) }, body: JSON.stringify({ otp: code }),
      }, { timeoutMs: 30_000 });
      if (r.status === "failed") {
        done.current = true;
        onFailedRef.current(r.displayText);
        return;
      }
      if (r.status !== "send_otp") {
        otpRequestedAtRef.current = Date.now();
        setOtpLeft(MOMO_OTP_GRACE_MS / 1000);
        setCode("");
        needsCodeRef.current = false;
        setNeedsCode(false);
        setStatus("pending");
      }
    } catch (e: any) {
      setCodeError(e?.userMessage || "That code didn't work. Check it and try again.");
    } finally {
      setCodeBusy(false);
    }
  };

  const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, "0");
  const otpMm = Math.floor(otpLeft / 60), otpSs = String(otpLeft % 60).padStart(2, "0");
  const networkName = ({ mtn: "MTN MoMo", vod: "Telecel Cash", atl: "AirtelTigo Money" } as Record<string, string>)[String(provider || guessNetwork(phone) || "")] || "";

  if (needsCode) {
    return (
      <div style={fullScreen(c)} data-testid="momo-code-screen">
        <Header title="Enter code" onBack={onChangeNumber} c={c} />
        <div style={{ padding: "40px 24px 0", textAlign: "center" }}>
          <div style={{ fontSize: 22, fontWeight: 800 }}>Enter the code you received</div>
          <div style={{ fontSize: 15, color: c.soft, marginTop: 8 }}>
            We sent it to {formatNumber(phone)}. The code can take up to 3 minutes to arrive.
            {otpLeft > 0 && ` Keep this screen open for at least ${otpMm}:${otpSs}.`}
          </div>
        </div>
        <div style={{ padding: "28px 24px 0" }}>
          <input type="tel" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            data-testid="momo-code-input" placeholder="Code"
            style={{ width: "100%", boxSizing: "border-box", height: 56, border: `1px solid ${c.line}`, borderRadius: 12, textAlign: "center", fontSize: 24, letterSpacing: 8, fontWeight: 700, color: c.ink, background: c.bg, fontFamily: SUB_F }} />
          {codeError && <div style={{ marginTop: 10, fontSize: 14, color: "#C62828", textAlign: "center" }}>{codeError}</div>}
          <button type="button" onClick={submitCode} disabled={code.length < 4 || codeBusy} data-testid="momo-code-submit" style={{ ...primaryStyle(code.length >= 4 && !codeBusy), marginTop: 22 }}>
            {codeBusy ? "Confirming…" : "Confirm payment"}
          </button>
        </div>
      </div>
    );
  }

  // While the request waits on the buyer's phone we say so; once there is nothing for
  // them to do (or the network needs no prompt), it is simply "confirming".
  const waitingOnPhone = status === "pay_offline" || status === "" || status === "pending";
  return (
    <ConfirmingRing
      isDark={isDark}
      testId="momo-approve-screen"
      amountLabel={amountLabel}
      methodLabel={`${networkName || "Mobile Money"} · ${formatNumber(phone)}`}
      kicker={waitingOnPhone ? "APPROVE" : "CONFIRMING"}
      title={waitingOnPhone ? "Approve on your phone" : undefined}
      text={waitingOnPhone
        ? <>Enter your MoMo PIN in the prompt on your phone.<br />{left > 0 ? `${mm}:${ss} left` : "Checking…"}</>
        : undefined}
    >
      {waitingOnPhone && (
        <div style={{ textAlign: "center", marginTop: 18 }}>
          <div style={{ fontSize: 13, color: c.soft, lineHeight: 1.5 }}>No prompt? Open your MoMo menu and look under <b style={{ color: c.ink }}>My Approvals</b>.</div>
          <button type="button" onClick={onChangeNumber} data-testid="momo-change-number" style={{ marginTop: 10, border: 0, background: "transparent", color: SUB_TEAL, fontSize: 15, fontWeight: 700, fontFamily: SUB_F, cursor: "pointer" }}>
            Change number
          </button>
        </div>
      )}
    </ConfirmingRing>
  );
}
