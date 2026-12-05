/**
 * Phone shell for seller pages (approved design, 5 Dec 2026): a plain header with the
 * seller menu (or a back arrow), the page title, and white content with thin lines.
 * Shared building blocks for the phone seller pages live here too.
 */
import { useState, type CSSProperties, type ReactNode } from "react";
import { useLocation } from "wouter";
import { MobileSellerDrawer, SELLER_ICONS, SELLER_TEAL, SellerIcon } from "@/components/mobile/MobileSellerDrawer";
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

/** Extra stroke icons used by the phone seller pages (24px grid, lucide shapes). */
export const MI = {
  ...SELLER_ICONS,
  back: <path d="m15 18-6-6 6-6" />,
  search: <><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></>,
  phone: <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />,
  smartphone: <><rect width="14" height="20" x="5" y="2" rx="2" ry="2" /><path d="M12 18h.01" /></>,
  check: <path d="M20 6 9 17l-5-5" />,
  circlecheck: <><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></>,
  clock: <><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></>,
  percent: <><line x1="19" x2="5" y1="5" y2="19" /><circle cx="6.5" cy="6.5" r="2.5" /><circle cx="17.5" cy="17.5" r="2.5" /></>,
  link: <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>,
  palette: <><circle cx="13.5" cy="6.5" r=".5" /><circle cx="17.5" cy="10.5" r=".5" /><circle cx="8.5" cy="7.5" r=".5" /><circle cx="6.5" cy="12.5" r=".5" /><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 11.995 2z" /></>,
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><line x1="8.59" x2="15.42" y1="13.51" y2="17.49" /><line x1="15.41" x2="8.59" y1="6.51" y2="10.49" /></>,
  layers: <><path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" /><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" /><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" /></>,
  filecheck: <><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" /><path d="M14 2v4a2 2 0 0 0 2 2h4" /><path d="m9 15 2 2 4-4" /></>,
  trash: <><path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /></>,
  paperclip: <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />,
  send: <><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>,
  mic: <><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" x2="12" y1="19" y2="22" /></>,
};

export function Ico({ d, size = 22, color = "currentColor", w = 1.8 }: { d: ReactNode; size?: number; color?: string; w?: number }) {
  return <SellerIcon d={d} size={size} color={color} w={w} />;
}

export function MobileSellerShell({ title, back, right, children, testId, bottom, noPadBottom }: {
  title: string;
  /** Show a back arrow instead of the menu; string = fallback path. */
  back?: string | boolean;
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
  const p = sellerPalette();
  const btn: CSSProperties = { width: 44, height: 44, border: "none", background: "transparent", color: p.ink, display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 };
  return (
    <div data-testid={testId} style={{ minHeight: "100dvh", background: p.bg, color: p.ink, fontFamily: MF, paddingBottom: noPadBottom ? 0 : "calc(110px + env(safe-area-inset-bottom, 0px))" }}>
      <header style={{ position: "sticky", top: 0, zIndex: 30, background: p.bg, display: "flex", alignItems: "center", height: 56, padding: "max(6px, env(safe-area-inset-top, 0px)) 8px 0", boxSizing: "content-box" }}>
        {back ? (
          <button type="button" aria-label="Back" style={btn} data-testid="m-seller-back"
            onClick={() => goBack(typeof back === "string" ? back : "/seller")}>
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
      {!back && <MobileSellerDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />}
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
  const c: Record<BadgeTone, [string, string]> = {
    act: ["#FFF1E0", "#A35A00"], ok: ["#E6F4EA", "#1E7E34"], wait: ["#F1F1F1", "#5F5F5F"], info: ["#E6F2F0", MTEAL], no: ["#FDECEA", "#B3261E"],
  };
  return <span style={{ display: "inline-block", padding: "3px 10px", borderRadius: 10, background: c[tone][0], color: c[tone][1], fontSize: 12, fontWeight: 700, whiteSpace: "nowrap" }}>{children}</span>;
}

export function NavRow({ icon, title, sub, right, onClick, last, testId }: { icon: ReactNode; title: string; sub?: string; right?: ReactNode; onClick?: () => void; last?: boolean; testId?: string }) {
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

export function EmptyState({ icon, title, text }: { icon: ReactNode; title: string; text?: string }) {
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
