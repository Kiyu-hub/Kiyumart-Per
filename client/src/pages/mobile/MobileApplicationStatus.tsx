/**
 * Phone seller application status — shown right after submitting, and whenever a
 * seller with a pending (or interview-scheduled) application opens "Become a seller".
 * Plain white, Type 1 styling: teal only for icons, the timeline and the main button.
 */
import type { CSSProperties } from "react";
import { useLocation } from "wouter";
import { goBack } from "@/lib/navigation";

const F = '-apple-system,"SF Pro Text","SF Pro",system-ui,"Segoe UI",Roboto,sans-serif';
const TEAL = "#00796B";

export interface ApplicationStatusInfo {
  firstName: string;
  shopName: string;
  phone?: string | null;
  preferredContact?: string | null;
  status: "pending" | "interview_scheduled";
  interviewAt?: string | null;
  justSubmitted?: boolean;
}

function palette(dark: boolean) {
  return dark
    ? { bg: "#121212", ink: "#F2F2F2", soft: "#A8A8A8", line: "#2A2A2A", border: "#3A3A3A", track: "#3A3A3A" }
    : { bg: "#FFFFFF", ink: "#1A1A1A", soft: "#6B6B6B", line: "#EFEFEF", border: "#D6D6D6", track: "#D6D6D6" };
}

function formatWhen(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export default function MobileApplicationStatus({ info }: { info: ApplicationStatusInfo }) {
  const [, navigate] = useLocation();
  const dark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  const p = palette(dark);
  const interview = info.status === "interview_scheduled";
  const how = info.preferredContact === "WhatsApp" ? "WhatsApp" : info.preferredContact === "Email" ? "email" : "a call";
  const contactLine = interview
    ? `Your interview is set for ${formatWhen(info.interviewAt) || "a time our team shared with you"}. Please keep your phone close.`
    : `We may reach you by ${how}${info.phone ? ` on ${info.phone}` : ""} for a short chat or extra checks, such as more photos or a video call.`;

  // done = finished, now = in progress, next = not started
  const steps: { title: string; text: string; state: "done" | "now" | "next" }[] = [
    { title: "Application received", text: info.justSubmitted ? "Just now" : "We have your details and Ghana Card.", state: "done" },
    { title: "Review", text: "Our team checks your shop details and identity.", state: interview ? "done" : "now" },
    { title: interview ? "Interview" : "We may contact you", text: contactLine, state: interview ? "now" : "next" },
    { title: "Decision", text: "You'll get an email and a notification. Most decisions take up to 72 hours.", state: "next" },
  ];

  const page: CSSProperties = { minHeight: "100dvh", background: p.bg, color: p.ink, fontFamily: F, paddingBottom: "calc(32px + env(safe-area-inset-bottom, 0px))" };
  return (
    <div style={page}>
      <header style={{ display: "flex", alignItems: "center", height: 56, padding: "max(8px, env(safe-area-inset-top, 0px)) 8px 0" }}>
        <button type="button" aria-label="Back" onClick={() => goBack("/")} style={{ width: 44, height: 44, border: "none", background: "transparent", display: "grid", placeItems: "center", cursor: "pointer", color: p.ink }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <div style={{ flex: 1, textAlign: "center", fontSize: 17, fontWeight: 700 }}>Seller application</div>
        <div style={{ width: 44 }} />
      </header>

      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", padding: "36px 28px 0" }}>
        <span aria-hidden="true" style={{ width: 72, height: 72, borderRadius: 36, border: `2px solid ${TEAL}`, display: "grid", placeItems: "center" }}>
          {interview ? (
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke={TEAL} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
          ) : (
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke={TEAL} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>
          )}
        </span>
        <div style={{ fontSize: 24, fontWeight: 700, marginTop: 18 }}>{info.justSubmitted ? "Application sent" : interview ? "Interview scheduled" : "Application received"}</div>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, marginTop: 10, padding: "6px 14px", borderRadius: 16, border: `1px solid ${p.border}`, fontSize: 13, fontWeight: 600 }}>
          <span style={{ width: 8, height: 8, borderRadius: 4, background: "#E8A317" }} />
          Status: {interview ? "Interview scheduled" : "Pending review"}
        </div>
        <div style={{ fontSize: 15, color: p.soft, marginTop: 14, lineHeight: 1.55 }}>
          Thanks, {info.firstName || "there"}. {info.shopName ? <>Your application for <b style={{ color: p.ink }}>{info.shopName}</b></> : "Your application"} is with our team.
          We'll get in touch to confirm a few things before we make a decision.
        </div>
      </div>

      <div style={{ padding: "28px 24px 0" }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: p.soft, marginBottom: 12 }}>What happens next</div>
        <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {steps.map((s, i) => {
            const last = i === steps.length - 1;
            return (
              <li key={s.title} style={{ display: "flex", gap: 14 }}>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 24 }}>
                  {s.state === "done" ? (
                    <span style={{ width: 24, height: 24, borderRadius: 12, background: TEAL, display: "grid", placeItems: "center" }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                    </span>
                  ) : (
                    <span style={{ width: 24, height: 24, borderRadius: 12, border: `2px solid ${s.state === "now" ? TEAL : p.track}`, boxSizing: "border-box", display: "grid", placeItems: "center" }}>
                      {s.state === "now" && <span style={{ width: 10, height: 10, borderRadius: 5, background: TEAL }} />}
                    </span>
                  )}
                  {!last && <span style={{ flex: 1, width: 2, minHeight: 28, background: s.state === "done" ? TEAL : p.track, margin: "4px 0" }} />}
                </div>
                <div style={{ flex: 1, paddingBottom: last ? 0 : 18 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, color: s.state === "next" ? p.soft : p.ink }}>{s.title}</div>
                  <div style={{ fontSize: 13, color: p.soft, marginTop: 3, lineHeight: 1.5 }}>{s.text}</div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      <div style={{ margin: "22px 24px 0", paddingTop: 16, borderTop: `1px solid ${p.line}`, fontSize: 13, color: p.soft, lineHeight: 1.5 }}>
        Stay safe: KiyuMart will never ask for your password, or for money to approve your shop.
      </div>

      <div style={{ padding: "24px 24px 0", display: "flex", flexDirection: "column", gap: 10 }}>
        <button type="button" onClick={() => navigate("/")} style={{ width: "100%", height: 52, border: "none", borderRadius: 26, background: TEAL, color: "#fff", font: `700 16px ${F}`, cursor: "pointer" }}>Back to home</button>
        <button type="button" onClick={() => navigate("/notifications")} style={{ width: "100%", height: 48, border: `1.5px solid ${p.ink}`, borderRadius: 24, background: p.bg, color: p.ink, font: `700 15px ${F}`, cursor: "pointer" }}>View notifications</button>
      </div>
    </div>
  );
}
