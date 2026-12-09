import { useState } from "react";
import { displayOrderNumber } from "@/lib/orderNumber";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, MessageSquare } from "lucide-react";
import { SubpageShell, SubpagePrimary, subFieldStyle, subLabelStyle, subpageColors, useSubpageDark } from "@/components/mobile/MobileSubpage";

/*
 * Phone "Support" (approved 28 Nov 2026): tickets list + New ticket form.
 * Uses CustomerSupport's own data and create action; opening a ticket shows the
 * existing conversation screen. Photos can be sent inside the conversation.
 */
interface Conversation { id: string; subject: string; lastMessage?: string | null; status: string; updatedAt?: string; createdAt?: string; unreadCount?: number }

interface Props {
  conversations: Conversation[];
  isLoading: boolean;
  hasOpenTicket: boolean;
  isCreating: boolean;
  onOpen: (id: string) => void;
  onCreate: (subject: string, message: string) => void;
}

const isClosed = (s: string) => ["resolved", "closed"].includes(String(s || "").toLowerCase());
const when = (v?: string) => {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (days <= 0) return d.toLocaleTimeString("en-GH", { hour: "numeric", minute: "2-digit" });
  if (days === 1) return "Yesterday";
  return d.toLocaleDateString("en-GH", { day: "numeric", month: "short" });
};

export function MobileSupport({ conversations, isLoading, hasOpenTicket, isCreating, onOpen, onCreate }: Props) {
  const isDark = useSubpageDark();
  const c = subpageColors(isDark);
  // "Report a problem with this shop" opens a new ticket with the subject filled in.
  const presetSubject = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("subject") || "" : "";
  const [composing, setComposing] = useState(!!presetSubject && !hasOpenTicket);
  const [subject, setSubject] = useState(presetSubject.slice(0, 120));
  const [message, setMessage] = useState("");
  const [orderId, setOrderId] = useState("");

  const { data: orders = [] } = useQuery<any[]>({
    queryKey: ["/api/orders", "buyer-orders"],
    enabled: composing,
    queryFn: async () => {
      const r = await fetch("/api/orders?context=buyer", { credentials: "include" });
      return r.ok ? r.json() : [];
    },
  });

  if (composing) {
    const chosen = (orders as any[]).find((o) => String(o.id) === orderId);
    const submit = () => {
      if (!subject.trim() || !message.trim()) return;
      const orderLine = chosen ? `\n\nOrder: #${displayOrderNumber(chosen)}` : "";
      onCreate(subject.trim(), message.trim() + orderLine);
    };
    return (
      <SubpageShell title="New ticket" isDark={isDark} onBack={() => setComposing(false)} testId="mobile-support-new">
        <main style={{ width: "100%", maxWidth: 560, margin: "0 auto" }}>
          <div style={{ padding: "18px 20px 0" }}>
            <div style={{ padding: 18, border: `1px solid ${c.line}`, borderRadius: 18, background: c.fieldRO }}>
              <div style={{ fontSize: 18, fontWeight: 700 }}>Tell us how we can help</div>
              <div style={{ marginTop: 5, fontSize: 14, color: c.soft, lineHeight: 1.5 }}>Share the details and our team will reply in your support inbox. Photos can be added after the ticket is created.</div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 18, padding: "22px 20px 0" }}>
            <label style={subLabelStyle(isDark)}>Subject
              <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="What do you need help with?" maxLength={120} style={subFieldStyle(isDark)} />
            </label>
            <label style={subLabelStyle(isDark)}>Order (optional)
              <select value={orderId} onChange={(e) => setOrderId(e.target.value)} style={{ ...subFieldStyle(isDark), appearance: "auto" as any }}>
                <option value="">Choose an order</option>
                {(orders as any[]).slice(0, 30).map((o) => (
                  <option key={o.id} value={o.id}>#{displayOrderNumber(o)}</option>
                ))}
              </select>
            </label>
            <label style={subLabelStyle(isDark)}>Message
              <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Describe the issue and any steps you've tried…" style={{ width: "100%", minHeight: 170, boxSizing: "border-box", border: `1px solid ${c.border}`, borderRadius: 14, padding: "14px", fontSize: 16, resize: "vertical", color: c.ink, background: c.field, fontFamily: "inherit", outline: "none", lineHeight: 1.55 }} />
            </label>
          </div>
          <div style={{ maxWidth: 560, margin: "0 auto" }}>
            <SubpagePrimary onClick={submit} disabled={!subject.trim() || !message.trim() || isCreating} top={24}>{isCreating ? "Creating ticket…" : "Create support ticket"}</SubpagePrimary>
          </div>
        </main>
      </SubpageShell>
    );
  }

  return (
    <SubpageShell title="Support" isDark={isDark} testId="mobile-support">
      <main style={{ width: "100%", maxWidth: 600, margin: "0 auto" }}>
        <div style={{ padding: "18px 20px 0" }}>
          <div style={{ padding: 20, border: `1px solid ${c.line}`, borderRadius: 20, background: c.fieldRO }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
              <MessageSquare size={24} strokeWidth={1.8} color={c.link} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 20, fontWeight: 750 }}>How can we help?</div>
                <div style={{ fontSize: 14, color: c.soft, marginTop: 5, lineHeight: 1.55 }}>Get help with an order, delivery or account. Keep every reply together in one secure conversation.</div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 16, paddingTop: 13, borderTop: `1px solid ${c.line}`, fontSize: 13, color: c.soft, lineHeight: 1.4 }}>
              <span style={{ width: 7, height: 7, borderRadius: 4, background: c.link, flexShrink: 0 }} />
              Secure support, available right here
            </div>
          </div>
        </div>
        <div style={{ maxWidth: 552, margin: "0 auto" }}>
          <div style={{ padding: "22px 20px 10px", display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
            <div style={{ fontSize: 17, fontWeight: 700 }}>Your tickets</div>
            <div style={{ fontSize: 12, color: c.faint }}>{conversations.length} {conversations.length === 1 ? "ticket" : "tickets"}</div>
          </div>
          {hasOpenTicket && <p style={{ margin: "0 20px 14px", fontSize: 13, color: c.soft, lineHeight: 1.5 }}>You have an open ticket. Continue the conversation there and our team will follow up.</p>}
          <SubpagePrimary onClick={() => setComposing(true)} disabled={hasOpenTicket} top={8}>Create a support ticket</SubpagePrimary>
          {isLoading ? (
            <div style={{ display: "grid", gap: 12, padding: "20px 16px 0" }}>
              {[0, 1, 2].map((i) => <div key={i} style={{ height: 104, borderRadius: 18, background: c.fieldRO, border: `1px solid ${c.line}` }} />)}
            </div>
          ) : conversations.length === 0 ? (
            <div style={{ margin: "22px 16px 0", padding: "30px 24px", border: `1px dashed ${c.border}`, borderRadius: 18, textAlign: "center" }}>
              <MessageSquare size={28} strokeWidth={1.7} color={c.faint} aria-hidden="true" />
              <div style={{ marginTop: 10, fontSize: 16, fontWeight: 700 }}>No support tickets yet</div>
              <div style={{ marginTop: 5, fontSize: 14, color: c.soft, lineHeight: 1.5 }}>Create a ticket and our team will reply here.</div>
            </div>
          ) : (
            <div style={{ padding: "20px 16px 0" }}>
              {conversations.map((t) => {
                const closed = isClosed(t.status);
                return (
                  <button key={t.id} data-testid="support-ticket" onClick={() => onOpen(t.id)} style={{ width: "100%", boxSizing: "border-box", display: "flex", gap: 14, alignItems: "flex-start", padding: "16px", marginBottom: 12, border: `1px solid ${c.line}`, borderRadius: 18, background: c.bg, textAlign: "left", cursor: "pointer", color: c.ink, fontFamily: "inherit" }}>
                    <span style={{ width: 42, height: 42, display: "grid", placeItems: "center", flexShrink: 0, border: `1px solid ${c.line}`, borderRadius: 14, color: t.unreadCount ? c.link : c.soft }}>
                      <MessageSquare size={21} strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 16, fontWeight: t.unreadCount ? 700 : 600, lineHeight: 1.4, overflowWrap: "anywhere" }}>{t.subject || "Support request"}</span>
                      {t.lastMessage && <span style={{ display: "-webkit-box", fontSize: 14, color: c.soft, marginTop: 6, lineHeight: 1.45, WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere" }}>{t.lastMessage.startsWith("__SUPPORT_ATTACHMENT__:") ? "Photo attachment" : t.lastMessage}</span>}
                      <span style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: closed ? c.soft : c.link }}>{closed ? "Resolved" : "Open"}</span>
                        {!!t.unreadCount && <span style={{ fontSize: 12, fontWeight: 700, color: c.link }}>{t.unreadCount} new</span>}
                        <span style={{ marginLeft: "auto", fontSize: 12, color: c.faint }}>{when(t.updatedAt || t.createdAt)}</span>
                      </span>
                    </span>
                    <ChevronRight size={18} strokeWidth={2} color={c.chev} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </SubpageShell>
  );
}
