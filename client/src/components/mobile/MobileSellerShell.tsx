/**
 * Phone shell for seller pages (approved design, 5 Dec 2026): a plain header with the
 * seller menu (or a back arrow), the page title, and white content with thin lines.
 * Shared building blocks for the phone seller pages live here too.
 */
import { useAuth } from "@/lib/auth";
import { useState, type CSSProperties, type ReactNode } from "react";
import { useLocation } from "wouter";
import { MobileAdminDrawer } from "@/components/mobile/MobileAdminDrawer";
import { MobileSellerDrawer, SELLER_ICONS, SELLER_TEAL, SellerIcon, type IconSource } from "@/components/mobile/MobileSellerDrawer";
import {
  ChevronLeft, Search, Phone, Smartphone, Check, CheckCircle2, Clock, Percent, Link as LinkIcon, Palette, Share2, Layers,
  ShieldCheck, Trash2, Paperclip, Send, Mic, Wallet,
} from "lucide-react";
import { useSellerProfileGuard } from "@/hooks/useSellerProfileGuard";
import { goBack } from "@/lib/navigation";

export const MF = '-apple-system,"SF Pro Text","SF Pro",system-ui,"Segoe UI",Roboto,sans-serif';
export const MTEAL = SELLER_TEAL;

export function sellerPalette() {
  const dark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  return dark
    ? { dark, bg: "#121212", card: "#181818", ink: "#F2F2F2", soft: "#A8A8A8", faint: "#7A7A7A", line: "#262626", border: "#333333", chip: "#222222" }
    : { dark, bg: "#FFFFFF", card: "#FFFFFF", ink: "#1A1A1A", soft: "#6B6B6B", faint: "#8A8A8A", line: "#EFEFEF", border: "#D6D6D6", chip: "#F4F4F4" };
}
export type SellerPalette = ReturnType<typeof sellerPalette>;

/** Lucide icons, the same set the desktop dashboard uses. */
export const MI = {
  ...SELLER_ICONS,
  back: ChevronLeft,
  search: Search,
  phone: Phone,
  smartphone: Smartphone,
  check: Check,
  circlecheck: CheckCircle2,
  clock: Clock,
  percent: Percent,
  link: LinkIcon,
  palette: Palette,
  share: Share2,
  layers: Layers,
  filecheck: ShieldCheck,
  trash: Trash2,
  paperclip: Paperclip,
  send: Send,
  mic: Mic,
  wallet: Wallet,
};

export function Ico({ d, size = 22, color = "currentColor", w = 1.8 }: { d: IconSource; size?: number; color?: string; w?: number }) {
  return <SellerIcon d={d} size={size} color={color} w={w} />;
}

export function MobileSellerShell({ title, back, right, children, testId, bottom, noPadBottom }: {
  title: string;
  /** Show a back arrow instead of the menu; string = fallback path. */
  /** A path, true (go back), or a function for in-page screens (close the editor). */
  back?: string | boolean | (() => void);
  right?: ReactNode;
  children: ReactNode;
  testId?: string;
  /** Fixed footer (e.g. chat composer). */
  bottom?: ReactNode;
  noPadBottom?: boolean;
}) {
  const [location] = useLocation();
  useSellerProfileGuard(location);
  const [menuOpen, setMenuOpen] = useState(false);
  const { user } = useAuth();
  // The same phone shell serves staff pages; admins and agents get their own menu.
  const staffRole = ["admin", "super_admin", "agent", "pickup_agent"].includes(String(user?.role)) ? String(user?.role) : "";
  const isAdminViewer = !!staffRole;
  const staffHome = staffRole === "agent" ? "/agent" : staffRole === "pickup_agent" ? "/pickup-agent" : "/admin";
  const p = sellerPalette();
  const btn: CSSProperties = { width: 44, height: 44, border: "none", background: "transparent", color: p.ink, display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 };
  return (
    <div data-testid={testId} style={{ minHeight: "100dvh", background: p.bg, color: p.ink, fontFamily: MF, paddingBottom: noPadBottom ? 0 : "calc(110px + env(safe-area-inset-bottom, 0px))" }}>
      <header style={{ position: "sticky", top: 0, zIndex: 30, background: p.bg, display: "flex", alignItems: "center", height: 56, padding: "max(6px, env(safe-area-inset-top, 0px)) 8px 0", boxSizing: "content-box" }}>
        {back ? (
          <button type="button" aria-label="Back" style={btn} data-testid="m-seller-back"
            onClick={() => (typeof back === "function" ? back() : goBack(typeof back === "string" ? back : isAdminViewer ? staffHome : "/seller"))}>
            <Ico d={MI.back} size={24} w={2} />
          </button>
        ) : (
          <button type="button" aria-label="Open menu" aria-expanded={menuOpen} style={btn} data-testid="m-seller-menu" onClick={() => setMenuOpen(true)}>
            <Ico d={MI.menu} size={22} w={2} />
          </button>
        )}
        <h1 style={{ flex: 1, margin: 0, textAlign: "center", fontSize: 17, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</h1>
        <div style={{ minWidth: 44, display: "flex", justifyContent: "flex-end" }}>{right}</div>
      </header>
      {children}
      {bottom}
      {!back && (isAdminViewer
        ? <MobileAdminDrawer open={menuOpen} onClose={() => setMenuOpen(false)} role={String(user?.role)} />
        : <MobileSellerDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />)}
    </div>
  );
}

/* ── shared pieces ── */
export function SectionLabel({ children }: { children: ReactNode }) {
  const p = sellerPalette();
  return <div style={{ padding: "22px 24px 4px", fontSize: 13, fontWeight: 600, color: p.faint }}>{children}</div>;
}

export function Pills<T extends string>({ items, value, onChange }: { items: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  const p = sellerPalette();
  return (
    <div role="tablist" style={{ display: "flex", gap: 8, padding: "10px 24px 2px", overflowX: "auto", scrollbarWidth: "none" } as CSSProperties}>
      {items.map((it) => {
        const on = it.value === value;
        return (
          <button key={it.value} type="button" role="tab" aria-selected={on} onClick={() => onChange(it.value)} data-testid={`m-pill-${it.value}`}
            style={{ flexShrink: 0, height: 36, padding: "0 14px", borderRadius: 18, display: "inline-flex", alignItems: "center", gap: 6, font: `${on ? 700 : 500} 14px ${MF}`, cursor: "pointer",
              background: on ? p.ink : p.bg, color: on ? p.bg : p.ink, border: on ? `1px solid ${p.ink}` : `1px solid ${p.border}` }}>
            {it.label}{typeof it.count === "number" && <span style={{ fontSize: 12, opacity: 0.7 }}>{it.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export type BadgeTone = "act" | "ok" | "wait" | "info" | "no";
export function StatusBadge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  // Coloured text only, no background behind it (owner, 6 Dec 2026).
  const c: Record<BadgeTone, string> = { act: "#B25E00", ok: "#1E7E34", wait: "#6B6B6B", info: MTEAL, no: "#B3261E" };
  return <span style={{ display: "inline-block", color: c[tone], fontSize: 13, fontWeight: 700, whiteSpace: "nowrap" }}>{children}</span>;
}

export function NavRow({ icon, title, sub, right, onClick, last, testId }: { icon: IconSource; title: string; sub?: string; right?: ReactNode; onClick?: () => void; last?: boolean; testId?: string }) {
  const p = sellerPalette();
  return (
    <button type="button" onClick={onClick} disabled={!onClick} data-testid={testId}
      style={{ width: "100%", display: "flex", alignItems: "center", gap: 16, minHeight: 56, padding: 0, border: "none", background: "transparent", textAlign: "left", color: p.ink, cursor: onClick ? "pointer" : "default", fontFamily: MF }}>
      <Ico d={icon} />
      <span style={{ flex: 1, minHeight: 56, display: "flex", alignItems: "center", gap: 8, borderBottom: last ? "none" : `1px solid ${p.line}`, padding: "8px 0", boxSizing: "border-box" }}>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 16 }}>{title}</span>
          {sub && <span style={{ display: "block", fontSize: 13, color: p.soft, marginTop: 2, lineHeight: 1.4 }}>{sub}</span>}
        </span>
        {right !== undefined && right !== null && right !== "" && <span style={{ fontSize: 14, color: p.faint }}>{right}</span>}
        {onClick && <Ico d={MI.chev} size={18} color="#BDBDBD" w={2} />}
      </span>
    </button>
  );
}

export function PrimaryButton({ children, onClick, disabled, testId, outline }: { children: ReactNode; onClick?: () => void; disabled?: boolean; testId?: string; outline?: boolean }) {
  const p = sellerPalette();
  return (
    <button type="button" onClick={onClick} disabled={disabled} data-testid={testId}
      style={{ width: "100%", height: outline ? 48 : 52, borderRadius: 26, border: outline ? `1.5px solid ${MTEAL}` : "none", background: outline ? p.bg : MTEAL, color: outline ? MTEAL : "#FFFFFF",
        font: `700 ${outline ? 15 : 16}px ${MF}`, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.5 : 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
      {children}
    </button>
  );
}

export function EmptyState({ icon, title, text }: { icon: IconSource; title: string; text?: string }) {
  const p = sellerPalette();
  return (
    <div style={{ padding: "64px 32px", textAlign: "center", color: p.ink }}>
      <div style={{ display: "grid", placeItems: "center" }}><Ico d={icon} size={40} color={p.faint} w={1.5} /></div>
      <div style={{ fontSize: 17, fontWeight: 700, marginTop: 14 }}>{title}</div>
      {text && <div style={{ fontSize: 14, color: p.soft, marginTop: 6, lineHeight: 1.5 }}>{text}</div>}
    </div>
  );
}

export function Spinner() {
  return (
    <div style={{ display: "grid", placeItems: "center", padding: "64px 0" }} aria-label="Loading">
      <span style={{ width: 28, height: 28, borderRadius: 14, border: `3px solid #E3E3E3`, borderTopColor: MTEAL, animation: "kmSpin .8s linear infinite" }} />
      <style>{"@keyframes kmSpin{to{transform:rotate(360deg)}}"}</style>
    </div>
  );
}

export function shortWhen(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
