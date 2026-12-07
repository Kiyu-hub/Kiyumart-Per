/**
 * Phone admin / super admin dashboard (approved design, 6 Dec 2026).
 * Same numbers as the desktop dashboard: the six totals (super admin), what
 * needs attention, the money flow (super admin) and recent orders.
 */
import { useState } from "react";
import { useLocation } from "wouter";
import { ChevronRight, CreditCard, DollarSign, Package, Shield, Store, Tag, Ticket, Truck, Users, Wrench } from "lucide-react";
import { MobileSellerShell, SectionLabel, StatusBadge, Pills, Ico, MTEAL, sellerPalette } from "@/components/mobile/MobileSellerShell";
import { useDashboardMenu } from "@/components/DashboardSidebar";
import { displayOrderNumber } from "@/lib/orderNumber";
import { staffOrderStatus } from "@/lib/orderStatusText";
import NotificationPopover from "@/components/NotificationPopover";
import { AdminDashboardCharts } from "@/components/admin/AdminMobileOverview";

type Totals = { platformRevenue?: number; grossCollections?: number; orders?: number; users?: number; deliveries?: number; pickups?: number };

export interface MobileAdminDashboardProps {
  isSuperAdmin: boolean;
  allTime: Totals;
  last30?: Totals | null;
  money: { gross: number; sellerGross: number; serviceFee: number; processing: number; promotions: number; deliveryReserve: number; payoutsDone: number; payoutsPending: number };
  recentOrders: any[];
  /** All orders, for the sales chart. */
  orders?: any[];
  formatPrice?: (n: number) => string;
  internalRiders: boolean;
  maintenance?: { on: boolean; toggling: boolean; toggle: (enable: boolean) => void } | null;
}

const ghs = (n?: number) => `GH₵${(Number(n) || 0).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function MobileAdminDashboard(props: MobileAdminDashboardProps) {
  const { isSuperAdmin, allTime, last30, money, recentOrders, internalRiders, maintenance } = props;
  const [, navigate] = useLocation();
  const p = sellerPalette();
  const [range, setRange] = useState<"all" | "30">("all");
  const { visibleItems, badgeFor } = useDashboardMenu(isSuperAdmin ? "super_admin" : "admin");
  const has = (id: string) => visibleItems.some((it) => it.id === id);
  const badge = (id: string) => { const it = visibleItems.find((x) => x.id === id); return it ? badgeFor(it) : null; };
  const t = range === "30" && last30 ? last30 : allTime;

  const card = (label: string, value: string, sub: string, icon: any) => (
    <div style={{ border: `1px solid ${p.line}`, borderRadius: 16, padding: 14, minHeight: 104, boxSizing: "border-box" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
        <span style={{ fontSize: 12.5, color: p.soft, fontWeight: 600 }}>{label}</span>
        <Ico d={icon} size={17} color={MTEAL} />
      </div>
      <div style={{ fontSize: 20, fontWeight: 800, marginTop: 8, letterSpacing: "-0.01em" }}>{value}</div>
      <div style={{ fontSize: 12, color: p.faint, marginTop: 2 }}>{sub}</div>
    </div>
  );
  const attn = (icon: any, title: string, sub: string, n: string | null, to: string, last = false) => (
    <button key={title} type="button" onClick={() => navigate(to)}
      style={{ width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "13px 0", border: "none", borderBottom: last ? "none" : `1px solid ${p.line}`, background: "transparent", color: p.ink, textAlign: "left", cursor: "pointer", font: "inherit" }}>
      <Ico d={icon} size={21} />
      <span style={{ flex: 1 }}><span style={{ display: "block", fontSize: 15 }}>{title}</span><span style={{ display: "block", fontSize: 12.5, color: p.soft, marginTop: 1 }}>{sub}</span></span>
      {n && <span style={{ fontSize: 16, fontWeight: 800, color: "#B25E00" }}>{n}</span>}
      <Ico d={ChevronRight} size={18} color={p.faint} />
    </button>
  );
  const row = (a: string, b: string, bold = false) => (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", fontSize: bold ? 15.5 : 14.5, fontWeight: bold ? 700 : 400 }}>
      <span style={{ color: bold ? p.ink : p.soft }}>{a}</span><span>{b}</span>
    </div>
  );

  const attention = [
    has("applications") && { icon: Ticket, title: "Seller applications", sub: "Waiting for review", n: badge("applications"), to: "/admin/applications" },
    has("promotions") && { icon: Tag, title: "Promotions", sub: "Paid, waiting for approval", n: badge("promotions"), to: "/admin/promotions" },
    has("sellers-payouts") && { icon: CreditCard, title: "Seller payouts", sub: money.payoutsPending > 0 ? `${ghs(money.payoutsPending)} pending` : "Nothing pending", n: null, to: "/admin/sellers-payouts" },
    has("system-activities") && { icon: Shield, title: "System issues", sub: "Open issues", n: badge("system-activities"), to: "/admin/system-activities" },
  ].filter(Boolean) as { icon: any; title: string; sub: string; n: string | null; to: string }[];

  return (
    <MobileSellerShell title="Dashboard" testId="m-admin-dashboard" right={<NotificationPopover />}>
      {isSuperAdmin && maintenance && (
        <div style={{ margin: "4px 20px 0", display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", border: `1px solid ${maintenance.on ? "rgba(179,38,30,.35)" : p.line}`, borderRadius: 14 }}>
          <Ico d={Wrench} size={19} color={maintenance.on ? "#B3261E" : p.ink} />
          <span style={{ flex: 1 }}>
            <span style={{ display: "block", fontSize: 14.5, fontWeight: 600, color: maintenance.on ? "#B3261E" : p.ink }}>{maintenance.on ? "Maintenance is on" : "Maintenance mode"}</span>
            <span style={{ display: "block", fontSize: 12, color: p.soft }}>{maintenance.on ? "Shoppers see the maintenance page" : "Off · the shop is open"}</span>
          </span>
          <button type="button" role="switch" aria-checked={maintenance.on} aria-label="Maintenance mode" disabled={maintenance.toggling}
            onClick={() => maintenance.toggle(!maintenance.on)}
            style={{ width: 50, height: 30, borderRadius: 15, border: "none", padding: 3, background: maintenance.on ? "#B3261E" : "#D6D6D6", cursor: "pointer", opacity: maintenance.toggling ? 0.6 : 1 }}>
            <span style={{ display: "block", width: 24, height: 24, borderRadius: 12, background: "#fff", transform: maintenance.on ? "translateX(20px)" : "none", transition: "transform .15s" }} />
          </button>
        </div>
      )}

      {isSuperAdmin && (
        <>
          {last30 && <Pills items={[{ value: "30", label: "30 days" }, { value: "all", label: "All time" }]} value={range} onChange={(v) => setRange(v as "all" | "30")} />}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, padding: "14px 24px 0" }}>
            {card("Platform revenue", ghs(t.platformRevenue), "Fees and commission", DollarSign)}
            {card("Gross collections", ghs(t.grossCollections), "Paid at checkout", CreditCard)}
            {card("Total orders", String(t.orders ?? 0), "Paid orders", Package)}
            {card(range === "30" ? "New users" : "Total users", String(t.users ?? 0), range === "30" ? "Joined in 30 days" : "Buyers, sellers, staff", Users)}
            {card("Deliveries", String(t.deliveries ?? 0), "Delivered", Truck)}
            {card("Pickups", String(t.pickups ?? 0), "Collected", Store)}
          </div>
        </>
      )}

      <SectionLabel>Charts</SectionLabel>
      <AdminDashboardCharts orders={props.orders || recentOrders} formatPrice={props.formatPrice || ((n: number) => `GH₵${n.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)} />

      {attention.length > 0 && (
        <>
          <SectionLabel>Needs attention</SectionLabel>
          <div style={{ padding: "0 24px" }}>{attention.map((a, i) => attn(a.icon, a.title, a.sub, a.n, a.to, i === attention.length - 1))}</div>
        </>
      )}

      {isSuperAdmin && (
        <>
          <SectionLabel>Money flow</SectionLabel>
          <div style={{ margin: "0 24px", padding: "6px 14px", border: `1px solid ${p.line}`, borderRadius: 16 }}>
            {row("Gross collections", ghs(money.gross))}
            {row("Seller gross sales", ghs(money.sellerGross))}
            {row("Platform service fee", ghs(money.serviceFee))}
            {row("Processing fees", ghs(money.processing))}
            {row("Promotion revenue", ghs(money.promotions))}
            {row("Delivery fee reserve", ghs(money.deliveryReserve))}
            {row("Seller payouts completed", ghs(money.payoutsDone))}
            {row("Seller payouts pending", ghs(money.payoutsPending), true)}
          </div>
        </>
      )}

      <SectionLabel>Recent orders</SectionLabel>
      <div style={{ padding: "0 24px" }}>
        {recentOrders.length === 0 && <div style={{ fontSize: 14, color: p.soft, padding: "6px 0" }}>No orders yet.</div>}
        {recentOrders.map((o, i) => {
          const s = staffOrderStatus(o, internalRiders);
          const shop = o.seller?.storeName || o.sellerInfo?.storeName || o.seller?.name || "Shop";
          const buyer = o.buyer?.name || o.customerInfo?.name || "Buyer";
          return (
            <button key={o.id} type="button" onClick={() => navigate(`/admin/orders/${o.id}/action`)}
              style={{ width: "100%", padding: "12px 0", border: "none", borderBottom: i === recentOrders.length - 1 ? "none" : `1px solid ${p.line}`, background: "transparent", color: p.ink, textAlign: "left", cursor: "pointer", font: "inherit" }}>
              <div style={{ fontSize: 14, fontWeight: 700, wordBreak: "break-all" }}>#{displayOrderNumber(o)}</div>
              <div style={{ fontSize: 13, color: p.soft, marginTop: 2 }}>{shop} → {buyer}</div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 5 }}><StatusBadge tone={s.tone}>{s.label}</StatusBadge><span style={{ fontSize: 15, fontWeight: 700 }}>{ghs(Number(o.total))}</span></div>
            </button>
          );
        })}
      </div>
      <button type="button" onClick={() => navigate("/admin/orders")}
        style={{ display: "block", margin: "12px auto 0", border: "none", background: "transparent", color: MTEAL, fontSize: 15, fontWeight: 700, cursor: "pointer", padding: 8 }}>View all orders</button>
    </MobileSellerShell>
  );
}
