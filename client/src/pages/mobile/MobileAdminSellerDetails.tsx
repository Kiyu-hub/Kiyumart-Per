/**
 * Phone admin seller details (approved design, 6 Dec 2026): the same sections
 * as the desktop seller page (overview, products, orders, money, activity),
 * with the desktop Edit and Deactivate / Activate actions.
 */
import { useState } from "react";
import { useLocation } from "wouter";
import { Activity, CreditCard, DollarSign, IdCard, Mail, MapPin, Package, Phone, ShoppingBag } from "lucide-react";
import { MobileSellerShell, SectionLabel, StatusBadge, Pills, Spinner, EmptyState, Ico, MI, MTEAL, sellerPalette } from "@/components/mobile/MobileSellerShell";
import { EditSellerDialog, BanActivateDialog, type SellerData } from "@/pages/AdminSellers";
import { displayOrderNumber } from "@/lib/orderNumber";
import { staffOrderStatus } from "@/lib/orderStatusText";

const ghs = (n?: number | string) => `GH₵${(Number(n) || 0).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
type Tab = "overview" | "products" | "orders" | "money" | "activity";

export default function MobileAdminSellerDetails({ seller, store, summary, products, sales, payouts, commissions, activity, isLoading, internalRiders }: {
  seller: any | undefined; store: any | undefined; summary: any | undefined;
  products: any[]; sales: any[]; payouts: any[]; commissions: any[]; activity: any[];
  isLoading: boolean; internalRiders: boolean;
}) {
  const [, navigate] = useLocation();
  const p = sellerPalette();
  const [tab, setTab] = useState<Tab>("overview");

  if (isLoading || !seller) {
    return (
      <MobileSellerShell title="Seller" back="/admin/sellers" testId="m-admin-seller">
        {isLoading ? <Spinner /> : <EmptyState icon={MI.store} title="This seller didn't load" text="Go back and open it again." />}
      </MobileSellerShell>
    );
  }

  const s = summary || {};
  const banner = store?.banner || seller.storeBanner;
  const logo = store?.logo || seller.profileImage;
  const name = store?.name || seller.storeName || seller.name;
  const state = seller.isActive === false ? { label: "Deactivated", tone: "no" as const } : seller.isApproved ? { label: "Active", tone: "ok" as const } : { label: "To review", tone: "act" as const };
  const sellerData: SellerData = {
    id: seller.id, name: seller.name, email: seller.email, phone: seller.phone ?? null, role: "seller",
    isActive: seller.isActive !== false, isApproved: !!seller.isApproved, applicationStatus: seller.applicationStatus ?? null,
    storeName: seller.storeName ?? store?.name ?? null, storeDescription: seller.storeDescription ?? store?.description ?? null,
    storeBanner: seller.storeBanner ?? store?.banner ?? null, storeType: seller.storeType ?? store?.storeType ?? null,
    profileImage: seller.profileImage ?? null, ghanaCardFront: seller.ghanaCardFront ?? null, ghanaCardBack: seller.ghanaCardBack ?? null,
    nationalIdCard: seller.nationalIdCard ?? null, businessAddress: seller.businessAddress ?? null, createdAt: seller.createdAt ?? null,
    storeId: store?.id ?? null, storeLogo: store?.logo ?? null,
  };
  const card = (label: string, value: string, sub: string, icon: any) => (
    <div style={{ border: `1px solid ${p.line}`, borderRadius: 16, padding: 14, minHeight: 100, boxSizing: "border-box" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}><span style={{ fontSize: 12.5, color: p.soft, fontWeight: 600 }}>{label}</span><Ico d={icon} size={17} color={MTEAL} /></div>
      <div style={{ fontSize: 19, fontWeight: 800, marginTop: 8 }}>{value}</div>
      <div style={{ fontSize: 12, color: p.faint, marginTop: 2 }}>{sub}</div>
    </div>
  );
  const line = (icon: any, title: React.ReactNode, sub?: React.ReactNode, last = false) => (
    <div style={{ display: "flex", gap: 16, padding: "12px 0", borderBottom: last ? "none" : `1px solid ${p.line}` }}>
      <Ico d={icon} />
      <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block", fontSize: 15.5, wordBreak: "break-word" }}>{title}</span>{sub && <span style={{ display: "block", fontSize: 13, color: p.soft, marginTop: 2 }}>{sub}</span>}</span>
    </div>
  );
  const link = (href: string, text: string) => <a href={href} target="_blank" rel="noreferrer" style={{ color: MTEAL, fontWeight: 600, textDecoration: "none", marginRight: 14 }}>{text}</a>;
  const joined = seller.createdAt ? new Date(seller.createdAt).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : null;

  return (
    <MobileSellerShell title="Seller" back="/admin/sellers" testId="m-admin-seller">
      <div style={{ margin: "4px 20px 0", position: "relative" }}>
        <div style={{ height: 120, borderRadius: 16, overflow: "hidden", background: banner ? "#222" : `linear-gradient(135deg, ${MTEAL}, #00332e)` }}>
          {banner && <img src={banner} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
        </div>
        {logo
          ? <img src={logo} alt="" style={{ position: "absolute", left: 16, bottom: -28, width: 64, height: 64, borderRadius: 32, border: "3px solid #fff", objectFit: "cover", background: "#fff" }} />
          : <span style={{ position: "absolute", left: 16, bottom: -28, width: 64, height: 64, borderRadius: 32, border: "3px solid #fff", background: MTEAL, color: "#fff", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 24 }}>{String(name || "S").charAt(0).toUpperCase()}</span>}
      </div>
      <div style={{ padding: "36px 24px 0" }}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>{name}</div>
        <div style={{ fontSize: 13, color: p.soft, marginTop: 3 }}>{seller.name}{joined ? ` · Joined ${joined}` : ""}</div>
        <div style={{ marginTop: 6 }}><StatusBadge tone={state.tone}>{state.label}</StatusBadge>{store?.isPayoutVerified && <span style={{ fontSize: 13, color: p.soft }}> · Payout verified</span>}</div>
      </div>
      <div style={{ display: "flex", gap: 10, padding: "14px 24px 0", flexWrap: "wrap" }} data-testid="m-admin-seller-actions">
        <EditSellerDialog sellerData={sellerData} labelled />
        <BanActivateDialog sellerData={sellerData} labelled />
      </div>

      <Pills items={[{ value: "overview", label: "Overview" }, { value: "products", label: "Products", count: products.length || undefined }, { value: "orders", label: "Orders", count: sales.length || undefined }, { value: "money", label: "Money" }, { value: "activity", label: "Activity" }]}
        value={tab} onChange={(v) => setTab(v as Tab)} />

      {tab === "overview" && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, padding: "14px 24px 0" }}>
            {card("Gross revenue", ghs(s.totalRevenue), "All paid orders", DollarSign)}
            {card("Orders", String(s.totalSales ?? 0), `Average ${ghs(s.avgOrderValue)}`, Package)}
            {card("Products", `${s.activeProducts ?? 0} active`, `${s.inactiveProducts ?? 0} hidden · ${s.totalStockUnits ?? 0} units`, ShoppingBag)}
            {card("Payout pending", ghs(s.pendingPayoutValue), `${ghs(s.completedPayoutValue)} paid`, CreditCard)}
          </div>
          <SectionLabel>Contact</SectionLabel>
          <div style={{ padding: "0 24px" }}>
            {line(Phone, seller.phone ? <a href={`tel:${seller.phone}`} style={{ color: MTEAL, textDecoration: "none" }}>{seller.phone}</a> : "Not given", "Phone")}
            {line(Mail, seller.email || "Not given", "Email")}
            {line(MapPin, seller.businessAddress || "Not given", "Business address", true)}
          </div>
          <SectionLabel>Identity</SectionLabel>
          <div style={{ padding: "0 24px" }}>
            {line(IdCard, seller.nationalIdCard ? "Ghana Card on file" : "No Ghana Card number",
              (seller.ghanaCardFront || seller.ghanaCardBack)
                ? <>{seller.ghanaCardFront && link(seller.ghanaCardFront, "Front")}{seller.ghanaCardBack && link(seller.ghanaCardBack, "Back")}<span>For the review team only</span></>
                : "No card images", true)}
          </div>
        </>
      )}

      {tab === "products" && (
        products.length === 0 ? <EmptyState icon={MI.package} title="No products" text="This seller hasn't added products yet." /> : (
          <div style={{ padding: "8px 24px 0" }}>
            {products.map((pr, i) => {
              const img = Array.isArray(pr.images) ? pr.images[0] : null;
              const stock = Number(pr.stock ?? 0);
              return (
                <div key={pr.id} style={{ display: "flex", gap: 12, alignItems: "center", padding: "11px 0", borderBottom: i === products.length - 1 ? "none" : `1px solid ${p.line}` }}>
                  {img ? <img src={img} alt="" style={{ width: 52, height: 52, borderRadius: 12, objectFit: "cover", flexShrink: 0 }} /> : <span style={{ width: 52, height: 52, borderRadius: 12, background: p.chip, flexShrink: 0 }} />}
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 15, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{pr.name}</span>
                    <span style={{ display: "block", fontSize: 13, color: p.soft, marginTop: 2 }}>{ghs(pr.price)} · {stock <= 0 ? "Out of stock" : `${stock} in stock`}</span>
                  </span>
                  <StatusBadge tone={pr.isActive === false ? "wait" : "ok"}>{pr.isActive === false ? "Hidden" : "Visible"}</StatusBadge>
                </div>
              );
            })}
          </div>
        )
      )}

      {tab === "orders" && (
        sales.length === 0 ? <EmptyState icon={MI.package} title="No orders" text="Paid orders will show here." /> : (
          <div style={{ padding: "8px 24px 0" }}>
            {sales.map((o, i) => {
              const st = staffOrderStatus(o, internalRiders);
              return (
                <button key={o.id} type="button" onClick={() => navigate(`/admin/orders/${o.id}/action`)}
                  style={{ width: "100%", padding: "12px 0", border: "none", borderBottom: i === sales.length - 1 ? "none" : `1px solid ${p.line}`, background: "transparent", color: p.ink, textAlign: "left", cursor: "pointer", font: "inherit" }}>
                  <div style={{ fontSize: 14, fontWeight: 700, wordBreak: "break-all" }}>#{displayOrderNumber(o)}</div>
                  <div style={{ fontSize: 13, color: p.soft, marginTop: 2 }}>{o.buyer?.name || "Buyer"} · {o.createdAt ? new Date(o.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : ""}</div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 5 }}><StatusBadge tone={st.tone}>{st.label}</StatusBadge><span style={{ fontSize: 15, fontWeight: 700 }}>{ghs(o.total)}</span></div>
                </button>
              );
            })}
          </div>
        )
      )}

      {tab === "money" && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, padding: "14px 24px 0" }}>
            {card("Commission charged", ghs(s.totalCommissionCharged), "KiyuMart's share", DollarSign)}
            {card("Seller net", ghs(s.netSellerProfit), "After commission", CreditCard)}
          </div>
          <SectionLabel>Payouts</SectionLabel>
          <div style={{ padding: "0 24px" }}>
            {payouts.length === 0 ? <div style={{ fontSize: 14, color: p.soft }}>No payouts yet.</div> : payouts.map((po, i) => (
              <div key={po.id} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: i === payouts.length - 1 ? "none" : `1px solid ${p.line}` }}>
                <span><span style={{ display: "block", fontSize: 15 }}>{ghs(po.amount)}</span><span style={{ display: "block", fontSize: 12.5, color: p.soft }}>{po.createdAt ? new Date(po.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : ""}{po.method ? ` · ${String(po.method).replace(/_/g, " ")}` : ""}</span></span>
                <StatusBadge tone={String(po.status).toLowerCase() === "completed" ? "ok" : String(po.status).toLowerCase() === "failed" ? "no" : "wait"}>{String(po.status).replace(/_/g, " ")}</StatusBadge>
              </div>
            ))}
          </div>
          <SectionLabel>Commission per order</SectionLabel>
          <div style={{ padding: "0 24px" }}>
            {commissions.length === 0 ? <div style={{ fontSize: 14, color: p.soft }}>No commission records.</div> : commissions.slice(0, 30).map((c, i) => (
              <div key={c.id} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: i === Math.min(commissions.length, 30) - 1 ? "none" : `1px solid ${p.line}`, fontSize: 14 }}>
                <span style={{ color: p.soft }}>{ghs(c.orderAmount)} · {Number(c.commissionRate) || 0}%</span>
                <span>{ghs(c.commissionAmount)} → shop {ghs(c.sellerAmount)}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "activity" && (
        activity.length === 0 ? <EmptyState icon={Activity} title="No recent activity" text="Orders, payouts and changes show here." /> : (
          <div style={{ padding: "8px 24px 0" }}>
            {activity.map((a, i) => (
              <div key={`${a.at}-${i}`} style={{ padding: "11px 0", borderBottom: i === activity.length - 1 ? "none" : `1px solid ${p.line}` }}>
                <div style={{ fontSize: 15, fontWeight: 600 }}>{a.title}</div>
                <div style={{ fontSize: 13, color: p.soft, marginTop: 2 }}>{a.description}</div>
                <div style={{ fontSize: 12, color: p.faint, marginTop: 3 }}>{a.at ? new Date(a.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }) : ""}</div>
              </div>
            ))}
          </div>
        )
      )}
    </MobileSellerShell>
  );
}
