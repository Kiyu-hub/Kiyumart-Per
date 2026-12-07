import { useEffect, useState } from "react";
import { BellRing, X } from "lucide-react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { enablePush, pushState, refreshPushIfAllowed } from "@/lib/pushNotifications";

const DISMISS_KEY = "kiyumart:pushPromptDismissedAt";
const DISMISS_DAYS = 7;

/**
 * Asks signed-in people once to turn on notifications so messages and calls
 * reach their phone even when KiyuMart is closed. Also opens the page a tapped
 * notification points to.
 */
export default function PushPrompt() {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "kiyumart:open" && typeof event.data.url === "string") {
        try {
          const target = new URL(event.data.url);
          if (target.origin === window.location.origin) navigate(target.pathname + target.search);
        } catch { /* ignore */ }
      }
    };
    navigator.serviceWorker?.addEventListener?.("message", onMessage);
    return () => navigator.serviceWorker?.removeEventListener?.("message", onMessage);
  }, [navigate]);

  useEffect(() => {
    if (!user) { setShow(false); return; }
    void refreshPushIfAllowed();
    const state = pushState();
    if (state !== "default" && state !== "needs-install") return;
    let dismissedAt = 0;
    try { dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || 0); } catch { /* ignore */ }
    if (Date.now() - dismissedAt < DISMISS_DAYS * 86400000) return;
    const t = window.setTimeout(() => setShow(true), 4000);
    return () => window.clearTimeout(t);
  }, [user]);

  if (!show) return null;

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* ignore */ }
    setShow(false);
  };

  const turnOn = async () => {
    setBusy(true);
    const result = await enablePush().catch(() => ({ ok: false, reason: "Please try again." }));
    setBusy(false);
    if (result.ok) {
      setShow(false);
      void fetch("/api/push/test", { method: "POST", credentials: "include" }).catch(() => undefined);
    } else {
      setNote(result.reason || "Please try again.");
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Turn on notifications"
      data-testid="push-prompt"
      style={{
        position: "fixed", left: 12, right: 12, bottom: "calc(84px + env(safe-area-inset-bottom))", zIndex: 60,
        maxWidth: 420, margin: "0 auto", background: "var(--background, #fff)", color: "inherit",
        border: "1px solid rgba(127,127,127,.25)", borderRadius: 16, padding: 16, boxShadow: "0 10px 30px rgba(0,0,0,.12)",
      }}
    >
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
        <BellRing size={22} color="#00796B" style={{ flexShrink: 0, marginTop: 2 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>Get messages and calls on your phone</div>
          <div style={{ fontSize: 13.5, color: "#6B6B6B", marginTop: 4, lineHeight: 1.4 }}>
            {note || "Turn on notifications so you see new messages and hear calls even when KiyuMart is closed."}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button type="button" onClick={() => void turnOn()} disabled={busy} data-testid="push-turn-on"
              style={{ height: 40, padding: "0 18px", borderRadius: 999, border: 0, background: "#00796B", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
              {busy ? "Turning on…" : "Turn on"}
            </button>
            <button type="button" onClick={dismiss}
              style={{ height: 40, padding: "0 16px", borderRadius: 999, border: "1px solid rgba(127,127,127,.35)", background: "transparent", color: "inherit", fontWeight: 600, cursor: "pointer" }}>
              Not now
            </button>
          </div>
        </div>
        <button type="button" aria-label="Close" onClick={dismiss} style={{ border: 0, background: "transparent", color: "#8A8A8A", cursor: "pointer", padding: 2 }}>
          <X size={18} />
        </button>
      </div>
    </div>
  );
}
