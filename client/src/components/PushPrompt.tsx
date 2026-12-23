import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { enablePush, pushState, refreshPushIfAllowed, testPushDelivery } from "@/lib/pushNotifications";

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
    const t = window.setTimeout(() => setShow(true), 4000);
    return () => window.clearTimeout(t);
  }, [user]);

  if (!show) return null;

  const turnOn = async () => {
    setBusy(true);
    const result = await enablePush().catch(() => ({ ok: false, reason: "Please try again." }));
    if (result.ok) {
      const test = await testPushDelivery();
      if (test.ok) {
        setShow(false);
      } else {
        setNote(test.reason || "Notifications could not be verified.");
      }
    } else {
      setNote(result.reason || "Please try again.");
    }
    setBusy(false);
  };

  return (
    <div
      role="dialog"
      aria-label="Turn on notifications"
      data-testid="push-prompt"
      style={{
        position: "fixed", left: 12, right: 12, bottom: "calc(84px + env(safe-area-inset-bottom))", zIndex: 60,
        maxWidth: 420, margin: "0 auto", background: "hsl(var(--background))", color: "hsl(var(--foreground))",
        border: "1px solid rgba(127,127,127,.25)", borderRadius: 16, padding: 16, boxShadow: "0 10px 30px rgba(0,0,0,.12)",
      }}
    >
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
        <BellRing size={22} color="#00796B" style={{ flexShrink: 0, marginTop: 2 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>Get messages and calls on your phone</div>
          <div style={{ fontSize: 13.5, color: "hsl(var(--muted-foreground))", marginTop: 4, lineHeight: 1.4 }}>
            {note || "Turn on notifications so you see new messages and hear calls even when KiyuMart is closed."}
          </div>
          <button type="button" onClick={() => void turnOn()} disabled={busy} data-testid="push-turn-on"
            style={{ height: 40, marginTop: 12, padding: "0 18px", borderRadius: 999, border: 0, background: "#00796B", color: "#fff", fontWeight: 700, cursor: "pointer" }}>
            {busy ? "Turning on…" : "Enable notifications"}
          </button>
        </div>
      </div>
    </div>
  );
}
