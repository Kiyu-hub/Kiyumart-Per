/**
 * Small shared pieces for the phone admin pages (approved designs, 6 Dec 2026).
 * Same look as the seller phone pages: white, thin lines, teal for actions.
 */
import { useEffect, useRef, useState as useStateAP, type CSSProperties, type ReactNode } from "react";
import { Ico, MI, MTEAL, MF, sellerPalette } from "@/components/mobile/MobileSellerShell";
import MediaRotationButton from "@/components/MediaRotationButton";

export const ghs = (n?: number | string | null) =>
  `GH₵${(Number(n) || 0).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const shortDate = (v?: string | Date | null) => {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

export function PhoneSearch({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const p = sellerPalette();
  return (
    <div style={{ margin: "10px 24px 0", height: 44, borderRadius: 22, background: p.chip, display: "flex", alignItems: "center", gap: 10, padding: "0 16px" }}>
      <Ico d={MI.search} size={18} color={p.faint} />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        style={{ flex: 1, minWidth: 0, border: "none", background: "transparent", color: p.ink, fontSize: 16, outline: "none", fontFamily: "inherit" }} />
    </div>
  );
}

export function StatRow({ items }: { items: { value: string | number; label: string }[] }) {
  const p = sellerPalette();
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${items.length}, 1fr)`, gap: 8, padding: "6px 24px 0" }}>
      {items.map((it) => {
        const v = String(it.value);
        return (
          <div key={it.label} style={{ padding: 12, border: `1px solid ${p.line}`, borderRadius: 14, minWidth: 0 }}>
            <div style={{ fontSize: v.length > 8 ? 15 : 18, lineHeight: "22px", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{v}</div>
            <div style={{ fontSize: 12, color: p.soft, marginTop: 2 }}>{it.label}</div>
          </div>
        );
      })}
    </div>
  );
}

export function StatCards({ items }: { items: { label: string; value: string; sub?: string; icon?: any }[] }) {
  const p = sellerPalette();
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, padding: "14px 24px 0" }}>
      {items.map((c) => (
        <div key={c.label} style={{ border: `1px solid ${p.line}`, borderRadius: 16, padding: 14, minHeight: 96, boxSizing: "border-box" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
            <span style={{ fontSize: 12.5, color: p.soft, fontWeight: 600 }}>{c.label}</span>
            {c.icon && <Ico d={c.icon} size={17} color={MTEAL} />}
          </div>
          <div style={{ fontSize: c.value.length > 11 ? 17 : 20, fontWeight: 800, marginTop: 8 }}>{c.value}</div>
          {c.sub && <div style={{ fontSize: 12, color: p.faint, marginTop: 2 }}>{c.sub}</div>}
        </div>
      ))}
    </div>
  );
}

/** One list row: optional lead (icon/picture), title, sub line, right side. */
export function ListRow({ lead, title, sub, right, onClick, last, testId }: {
  lead?: ReactNode; title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void; last?: boolean; testId?: string;
}) {
  const p = sellerPalette();
  const style: CSSProperties = { width: "100%", display: "flex", gap: 14, alignItems: "center", padding: "12px 0", border: "none", borderBottom: last ? "none" : `1px solid ${p.line}`, background: "transparent", color: p.ink, textAlign: "left", font: "inherit", cursor: onClick ? "pointer" : "default" };
  const inner = (
    <>
      {lead}
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 15, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</span>
        {sub && <span style={{ display: "block", fontSize: 13, color: p.soft, marginTop: 2, lineHeight: 1.4 }}>{sub}</span>}
      </span>
      {right}
    </>
  );
  return onClick
    ? <button type="button" onClick={onClick} style={style} data-testid={testId}>{inner}</button>
    : <div style={style} data-testid={testId}>{inner}</div>;
}

export function Thumb({ src, size = 48, round }: { src?: string | null; size?: number; round?: boolean }) {
  const p = sellerPalette();
  const r = round ? size / 2 : 12;
  return src
    ? <img src={src} alt="" style={{ width: size, height: size, borderRadius: r, objectFit: "cover", flexShrink: 0 }} />
    : <span style={{ width: size, height: size, borderRadius: r, background: p.chip, flexShrink: 0, display: "block" }} />;
}

export function Initial({ name, size = 42 }: { name?: string | null; size?: number }) {
  const p = sellerPalette();
  return <span style={{ width: size, height: size, borderRadius: size / 2, border: `1px solid ${p.line}`, display: "grid", placeItems: "center", fontWeight: 700, flexShrink: 0 }}>{String(name || "?").trim().charAt(0).toUpperCase()}</span>;
}

export function Switch({ on, onChange, label, disabled, color = MTEAL }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; color?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled}
      onClick={(e) => { e.stopPropagation(); onChange(!on); }}
      style={{ width: 50, height: 30, borderRadius: 15, border: "none", padding: 3, background: on ? color : "#D6D6D6", cursor: "pointer", flexShrink: 0, opacity: disabled ? 0.6 : 1 }}>
      <span style={{ display: "block", width: 24, height: 24, borderRadius: 12, background: "#fff", transform: on ? "translateX(20px)" : "none", transition: "transform .15s" }} />
    </button>
  );
}

export function SmallButton({ children, onClick, tone = "outline", disabled }: { children: ReactNode; onClick?: () => void; tone?: "teal" | "outline" | "danger"; disabled?: boolean }) {
  const p = sellerPalette();
  const s: CSSProperties = tone === "teal"
    ? { background: MTEAL, color: "#fff", border: "none" }
    : tone === "danger" ? { background: "transparent", color: "#B3261E", border: "1.5px solid rgba(179,38,30,.4)" }
    : { background: "transparent", color: p.ink, border: `1.5px solid ${p.line}` };
  return (
    <button type="button" disabled={disabled} onClick={(e) => { e.stopPropagation(); onClick?.(); }}
      style={{ height: 36, padding: "0 14px", borderRadius: 18, fontSize: 13.5, fontWeight: 700, cursor: "pointer", fontFamily: MF, opacity: disabled ? 0.6 : 1, ...s }}>
      {children}
    </button>
  );
}

/** Bottom sheet for actions and short forms. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode }) {
  const p = sellerPalette();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div onClick={onClose} aria-hidden="true" style={{ position: "fixed", inset: 0, zIndex: 10010, background: "rgba(0,0,0,.42)" }} />
      <div role="dialog" data-fullscreen="" aria-modal="true" style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 10011, maxHeight: "88dvh", overflowY: "auto", background: p.bg, color: p.ink, borderRadius: "22px 22px 0 0", padding: "8px 20px calc(18px + env(safe-area-inset-bottom, 0px))", fontFamily: MF, boxShadow: "0 -6px 24px rgba(0,0,0,.14)" }}>
        <div style={{ width: 40, height: 4, borderRadius: 2, background: "#D6D6D6", margin: "4px auto 12px" }} />
        {title && <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 8 }}>{title}</div>}
        {children}
      </div>
    </>
  );
}

export function TextArea({ value, onChange, placeholder, rows = 4 }: { value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  const p = sellerPalette();
  return (
    <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={rows}
      style={{ width: "100%", boxSizing: "border-box", border: `1px solid ${p.line}`, borderRadius: 12, padding: "10px 12px", fontSize: 16, fontFamily: "inherit", color: p.ink, background: p.bg, resize: "vertical" }} />
  );
}

export function TextInput({ value, onChange, placeholder, type = "text", label }: { value: string; onChange: (v: string) => void; placeholder?: string; type?: string; label?: string }) {
  const p = sellerPalette();
  return (
    <label style={{ display: "block", marginTop: 12 }}>
      {label && <span style={{ display: "block", fontSize: 13, color: p.soft, marginBottom: 6 }}>{label}</span>}
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        style={{ width: "100%", boxSizing: "border-box", height: 48, border: `1px solid ${p.line}`, borderRadius: 12, padding: "0 12px", fontSize: 16, fontFamily: "inherit", color: p.ink, background: p.bg }} />
    </label>
  );
}

export function Muted({ children }: { children: ReactNode }) {
  const p = sellerPalette();
  return <div style={{ padding: "10px 24px 0", fontSize: 13, color: p.soft, lineHeight: 1.45 }}>{children}</div>;
}

/**
 * Full-screen phone chat (support tickets, direct messages). Sits above the
 * bottom bar so the message box is never covered.
 */
export function PhoneChat({ title, sub, onBack, right, banner, children, footer, testId, scrollKey }: {
  title: ReactNode; sub?: ReactNode; onBack: () => void; right?: ReactNode; banner?: ReactNode;
  children: ReactNode; footer?: ReactNode; testId?: string; scrollKey?: unknown;
}) {
  const p = sellerPalette();
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [scrollKey]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  return (
    <div data-testid={testId} style={{ position: "fixed", inset: 0, zIndex: 60, background: p.bg, color: p.ink, fontFamily: MF, display: "flex", flexDirection: "column" }}>
      <header style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 56, padding: "max(6px, env(safe-area-inset-top, 0px)) 8px 6px", borderBottom: `1px solid ${p.line}`, flexShrink: 0 }}>
        <button type="button" aria-label="Back" onClick={onBack} data-testid="m-chat-back"
          style={{ width: 44, height: 44, border: "none", background: "transparent", color: p.ink, display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}>
          <Ico d={MI.back} size={24} w={2} />
        </button>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 16, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</span>
          {sub && <span style={{ display: "block", fontSize: 12.5, color: p.soft, marginTop: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sub}</span>}
        </span>
        {right}
      </header>
      {banner}
      <div style={{ flex: 1, minHeight: 0, minWidth: 0, overflowY: "auto", overscrollBehavior: "contain", padding: "10px 0 12px" }}>
        {children}
        <div ref={endRef} />
      </div>
      {footer && <div style={{ flexShrink: 0, borderTop: `1px solid ${p.line}`, padding: "8px 10px calc(8px + env(safe-area-inset-bottom, 0px))", background: p.bg }}>{footer}</div>}
    </div>
  );
}

export function ChatBubble({ mine, name, when, ticks, neutral = false, children }: { mine: boolean; name?: string | null; when?: string; ticks?: ReactNode; neutral?: boolean; children: ReactNode }) {
  const p = sellerPalette();
  return (
    <div style={{ display: "flex", justifyContent: mine ? "flex-end" : "flex-start", padding: "3px 14px" }}>
      <div style={{ maxWidth: "min(86%, 520px)", minWidth: 0, boxSizing: "border-box", overflowWrap: "anywhere", background: neutral ? p.bg : mine ? MTEAL : p.chip, border: neutral || !mine ? `1px solid ${p.line}` : "none", color: neutral ? p.ink : mine ? "#fff" : p.ink, borderRadius: mine ? "18px 18px 4px 18px" : "18px 18px 18px 4px", padding: "10px 14px", fontSize: 15, lineHeight: 1.5, wordBreak: "break-word" }}>
        {!mine && name && <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.75, marginBottom: 2 }}>{name}</div>}
        {children}
        <div style={{ display: "flex", gap: 4, alignItems: "center", justifyContent: "flex-end", fontSize: 11, opacity: 0.75, marginTop: 3 }}>{when}{ticks}</div>
      </div>
    </div>
  );
}

/** Message box row for phone chats: optional attach button, text box, send (or the voice button when empty). */
export function ChatComposer({ value, onChange, onSend, sending, placeholder = "Type a message…", left, whenEmpty, onBlur }: {
  value: string; onChange: (v: string) => void; onSend: () => void; sending?: boolean; placeholder?: string; left?: ReactNode; whenEmpty?: ReactNode; onBlur?: () => void;
}) {
  const p = sellerPalette();
  const has = value.trim().length > 0;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      {left}
      <input value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} placeholder={placeholder} aria-label="Message" data-testid="m-chat-input"
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (has) onSend(); } }}
        style={{ flex: 1, minWidth: 0, height: 44, borderRadius: 22, border: "none", background: p.chip, padding: "0 16px", fontSize: 16, outline: "none", fontFamily: "inherit", color: p.ink }} />
      {has || !whenEmpty ? (
        <button type="button" onClick={onSend} disabled={!has || sending} aria-label="Send" data-testid="m-chat-send"
          style={{ width: 44, height: 44, borderRadius: 22, border: "none", background: MTEAL, color: "#fff", display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0, opacity: has && !sending ? 1 : 0.5 }}>
          <Ico d={MI.send} size={19} color="#fff" />
        </button>
      ) : whenEmpty}
    </div>
  );
}

/* ── Phone form pieces (admin batch 3) ─────────────────────────────── */

/** A labelled form row with the page's side padding. */
export function FormRow({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode }) {
  const p = sellerPalette();
  return (
    <div style={{ padding: "14px 24px 0" }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: p.soft, marginBottom: 6 }}>{label}</div>
      {children}
      {error ? <div style={{ fontSize: 12.5, color: "#B3261E", marginTop: 6 }}>{error}</div>
        : hint ? <div style={{ fontSize: 12.5, color: p.faint, marginTop: 6, lineHeight: 1.45 }}>{hint}</div> : null}
    </div>
  );
}

export function PlainInput({ value, onChange, placeholder, type = "text", testId, disabled }: { value: string; onChange: (v: string) => void; placeholder?: string; type?: string; testId?: string; disabled?: boolean }) {
  const p = sellerPalette();
  return (
    <input value={value ?? ""} type={type} disabled={disabled} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} data-testid={testId}
      style={{ width: "100%", boxSizing: "border-box", height: 48, borderRadius: 12, border: `1px solid ${p.line}`, background: "transparent", color: p.ink, padding: "0 14px", fontSize: 16, fontFamily: "inherit", outline: "none", opacity: disabled ? 0.6 : 1 }} />
  );
}

/** Colour row: a round swatch that opens the colour picker, plus the code. */
export function ColourRow({ label, value, onChange, last }: { label: string; value: string; onChange: (v: string) => void; last?: boolean }) {
  const p = sellerPalette();
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 14, padding: "13px 0", borderBottom: last ? "none" : `1px solid ${p.line}`, cursor: "pointer" }}>
      <span style={{ position: "relative", width: 34, height: 34, borderRadius: 17, background: value || "#ffffff", boxShadow: "0 0 0 1px rgba(0,0,0,.12)", flexShrink: 0, overflow: "hidden" }}>
        <input type="color" aria-label={label} value={/^#[0-9a-f]{6}$/i.test(value || "") ? value : "#000000"} onChange={(e) => onChange(e.target.value)}
          style={{ position: "absolute", inset: 0, opacity: 0, width: "100%", height: "100%", cursor: "pointer" }} />
      </span>
      <span style={{ flex: 1, fontSize: 15 }}>{label}</span>
      <input value={value || ""} onChange={(e) => onChange(e.target.value)} aria-label={`${label} code`}
        style={{ width: 96, border: "none", background: "transparent", color: p.soft, fontSize: 14, fontFamily: "monospace", textAlign: "right", outline: "none" }} />
    </label>
  );
}

/** Switch row inside a padded list. */
export function SwitchRow({ title, sub, on, onChange, last, disabled }: { title: string; sub?: string; on: boolean; onChange: (v: boolean) => void; last?: boolean; disabled?: boolean }) {
  const p = sellerPalette();
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "13px 0", borderBottom: last ? "none" : `1px solid ${p.line}` }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 15 }}>{title}</span>
        {sub && <span style={{ display: "block", fontSize: 12.5, color: p.soft, marginTop: 2 }}>{sub}</span>}
      </span>
      <Switch on={on} onChange={onChange} label={title} disabled={disabled} />
    </div>
  );
}

/** Upload a picture to /api/upload/image (or keep a link). Shows a small preview. */
export function PictureField({ value, onChange, label = "Picture", round }: { value: string; onChange: (v: string) => void; label?: string; round?: boolean }) {
  const p = sellerPalette();
  const [busy, setBusy] = useStateAP(false);
  const [err, setErr] = useStateAP("");
  const upload = async (file: File) => {
    setBusy(true); setErr("");
    try {
      const fd = new FormData(); fd.append("file", file);
      const res = await fetch("/api/upload/image", { method: "POST", body: fd, credentials: "include" });
      if (!res.ok) throw new Error("Upload failed");
      const j = await res.json();
      if (j?.url) onChange(j.url); else throw new Error("Upload failed");
    } catch { setErr("Upload failed. Try again."); } finally { setBusy(false); }
  };
  return (
    <div>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        {value ? <img src={value} alt="" style={{ width: 64, height: 64, borderRadius: round ? 32 : 12, objectFit: "cover", border: `1px solid ${p.line}` }} />
          : <span style={{ width: 64, height: 64, borderRadius: round ? 32 : 12, border: `1px dashed ${p.line}`, display: "grid", placeItems: "center" }}><Ico d={MI.image} color={p.faint} /></span>}
        <label style={{ flex: 1, height: 44, borderRadius: 22, border: `1px solid ${p.line}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14.5, fontWeight: 600, cursor: "pointer" }}>
          {busy ? "Uploading…" : value ? `Change ${label.toLowerCase()}` : `Upload ${label.toLowerCase()}`}
          <input type="file" accept="image/*" style={{ display: "none" }} disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
        </label>
        {value && <SmallButton tone="danger" onClick={() => onChange("")}>Remove</SmallButton>}
      </div>
      {value ? <div style={{ marginTop: 8 }}><MediaRotationButton value={value} onChange={onChange} disabled={busy} /></div> : null}
      {err && <div style={{ fontSize: 12.5, color: "#B3261E", marginTop: 6 }}>{err}</div>}
    </div>
  );
}
