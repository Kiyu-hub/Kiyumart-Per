/**
 * Phone menu for admins, the super admin, support agents and pickup agents
 * (approved designs, 6 Dec 2026).
 * Items, permission gates, rider-mode rules and badges come from the desktop
 * sidebar (useDashboardMenu), grouped for the phone.
 */
import { useEffect } from "react";
import { useLocation } from "wouter";
import { Store, X, UserRound } from "lucide-react";
import { useDashboardMenu } from "@/components/DashboardSidebar";
import { dashboardPathFor, menuIdForPath } from "@/components/DashboardLayout";
import { SellerIcon, SELLER_TEAL } from "@/components/mobile/MobileSellerDrawer";

const F = '-apple-system,"SF Pro Text","SF Pro",system-ui,"Segoe UI",Roboto,sans-serif';

type Group = { title: string; ids: string[] };
const ADMIN_GROUPS: Group[] = [
  { title: "", ids: ["dashboard"] },
  { title: "Marketplace", ids: ["orders", "products", "categories", "media-library", "promotions", "pickup-verify", "pickup-stations", "zones", "delivery-tracking", "manual-rider-assignment"] },
  { title: "People", ids: ["sellers", "applications", "users", "riders", "permissions"] },
  { title: "Money", ids: ["platform-earnings", "sellers-payouts", "riders-payouts"] },
  { title: "Support", ids: ["notifications", "messages", "staff-chat", "seller-chat", "rider-chat", "live-support", "support", "reported-cases", "admin-suggestions"] },
  { title: "Insights & system", ids: ["analytics", "platform-analytics", "system-activities", "sentry", "platform-health", "settings"] },
  { title: "My shopping", ids: ["my-cart", "my-purchases", "my-wishlist"] },
];
// Support agents and pickup agents use the same phone menu (approved 6 Dec 2026).
const AGENT_GROUPS: Group[] = [
  { title: "", ids: ["dashboard"] },
  { title: "Support", ids: ["tickets", "messages", "direct-messages", "staff-chat", "customers"] },
  { title: "Report", ids: ["report-case", "suggestions"] },
  { title: "Account", ids: ["notifications", "settings"] },
  { title: "My shopping", ids: ["my-cart", "my-purchases", "my-wishlist"] },
];
const PICKUP_GROUPS: Group[] = [
  { title: "", ids: ["dashboard", "verify", "earnings", "shift"] },
  { title: "Account", ids: ["notifications", "support", "report-case", "suggestions", "settings"] },
];
const GROUPS_FOR: Record<string, Group[]> = { admin: ADMIN_GROUPS, super_admin: ADMIN_GROUPS, agent: AGENT_GROUPS, pickup_agent: PICKUP_GROUPS };
const ROLE_LABEL: Record<string, string> = { super_admin: "Super admin", admin: "Admin", agent: "Support agent", pickup_agent: "Pickup agent", rider: "Rider" };

function palette(dark: boolean) {
  return dark
    ? { bg: "#151515", ink: "#F2F2F2", soft: "#A8A8A8", faint: "#7A7A7A", line: "#262626" }
    : { bg: "#FFFFFF", ink: "#1A1A1A", soft: "#6B6B6B", faint: "#8A8A8A", line: "#EFEFEF" };
}

export function MobileAdminDrawer({ open, onClose, role }: { open: boolean; onClose: () => void; role: string }) {
  const [location, navigate] = useLocation();
  const { normalizedRole, visibleItems, badgeFor, currentUser } = useDashboardMenu(role);
  const dark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  const p = palette(dark);
  const activeId = menuIdForPath(location, normalizedRole);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);

  const byId = new Map(visibleItems.map((it) => [it.id, it]));
  const placed = new Set<string>();
  const GROUPS = GROUPS_FOR[normalizedRole] || [{ title: "", ids: visibleItems.map((it) => it.id) }];
  const groups = GROUPS.map((g) => ({ title: g.title, items: g.ids.map((id) => byId.get(id)).filter(Boolean) as typeof visibleItems }))
    .map((g) => { g.items.forEach((it) => placed.add(it.id)); return g; });
  // Anything new on desktop that is not grouped yet still shows, at the end.
  const rest = visibleItems.filter((it) => !placed.has(it.id));
  if (rest.length) groups.push({ title: "More", items: rest });

  const roleLabel = ROLE_LABEL[normalizedRole] || "Staff";
  const name = currentUser?.name || roleLabel;
  const showShop = normalizedRole !== "pickup_agent";
  const go = (to: string) => { onClose(); if (to !== location) navigate(to); };

  const row = (key: string, label: string, icon: any, active: boolean, onClick: () => void, badge?: string | null) => (
    <button key={key} type="button" aria-current={active ? "page" : undefined} data-testid={`m-admin-drawer-${key}`} onClick={onClick}
      style={{ position: "relative", width: "100%", display: "flex", alignItems: "center", gap: 14, height: 46, padding: "0 18px 0 20px", border: "none", background: "transparent", color: active ? SELLER_TEAL : p.ink, font: `${active ? 700 : 500} 15px ${F}`, cursor: "pointer", textAlign: "left" }}>
      {active && <span aria-hidden="true" style={{ position: "absolute", left: 0, top: 10, bottom: 10, width: 3, borderRadius: "0 3px 3px 0", background: SELLER_TEAL }} />}
      <SellerIcon d={icon} size={21} color={active ? SELLER_TEAL : "currentColor"} />
      <span style={{ flex: 1 }}>{label}</span>
      {badge && <span style={{ minWidth: 22, height: 22, padding: "0 7px", borderRadius: 11, border: `1px solid ${SELLER_TEAL}`, color: SELLER_TEAL, font: `700 12px ${F}`, display: "grid", placeItems: "center", boxSizing: "border-box" }}>{badge}</span>}
    </button>
  );

  return (
    <>
      <div onClick={onClose} aria-hidden="true"
        style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(0,0,0,.42)", opacity: open ? 1 : 0, pointerEvents: open ? "auto" : "none", transition: "opacity .22s ease" }} />
      <nav aria-label="Menu" aria-hidden={!open} data-testid="mobile-admin-drawer"
        style={{ position: "fixed", top: 0, bottom: 0, left: 0, zIndex: 10001, width: "min(320px, 86vw)", background: p.bg, color: p.ink, fontFamily: F,
          transform: open ? "translateX(0)" : "translateX(-102%)", transition: "transform .26s cubic-bezier(.25,.46,.45,.94)",
          boxShadow: open ? "0 0 40px rgba(0,0,0,.18)" : "none", display: "flex", flexDirection: "column", visibility: open ? "visible" : "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "max(16px, env(safe-area-inset-top, 0px)) 14px 16px 18px", borderBottom: `1px solid ${p.line}` }}>
          {currentUser?.profileImage
            ? <img src={currentUser.profileImage} alt="" style={{ width: 44, height: 44, borderRadius: 22, objectFit: "cover", border: `1px solid ${p.line}` }} />
            : <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 22, border: `1px solid ${p.line}`, display: "grid", placeItems: "center", font: `700 17px ${F}` }}>{String(name).charAt(0).toUpperCase()}</span>}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</div>
            <div style={{ fontSize: 12.5, color: p.soft, marginTop: 2 }}>{roleLabel}</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close menu"
            style={{ width: 40, height: 40, borderRadius: 20, border: "none", background: "transparent", color: p.ink, display: "grid", placeItems: "center", cursor: "pointer" }}>
            <SellerIcon d={X} size={22} w={2} />
          </button>
        </div>
        <div style={{ flex: 1, overflowY: "auto", overscrollBehavior: "contain", padding: "6px 0 16px" }}>
          {groups.filter((g) => g.items.length).map((g, gi) => (
            <div key={g.title || gi} style={{ paddingTop: g.title ? 12 : 2 }}>
              {g.title && <div style={{ fontSize: 12, fontWeight: 600, color: p.faint, padding: "0 20px 4px", letterSpacing: 0.2 }}>{g.title}</div>}
              {gi === 0 && showShop && row("shop", "Shop", Store, false, () => go("/"))}
              {g.items.map((it) => row(it.id, it.label, it.icon, it.id === activeId, () => go(dashboardPathFor(normalizedRole, it.id)), badgeFor(it)))}
            </div>
          ))}
        </div>
        <div style={{ borderTop: `1px solid ${p.line}`, padding: "8px 0 calc(8px + env(safe-area-inset-bottom, 0px))" }}>
          {row("profile", "My profile", UserRound, false, () => go("/profile"))}
        </div>
      </nav>
    </>
  );
}

export default MobileAdminDrawer;
