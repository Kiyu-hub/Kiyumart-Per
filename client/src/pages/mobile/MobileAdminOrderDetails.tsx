/**
 * Phone admin order details (approved design, 6 Dec 2026). Same data and
 * actions as the desktop Action Center, with the customer's full details for
 * staff (name, phone, email, address).
 */
import { useState } from "react";
import { useLocation } from "wouter";
import { MobileSellerShell, SectionLabel, StatusBadge, PrimaryButton, Spinner, EmptyState, Ico, MI, MTEAL, sellerPalette } from "@/components/mobile/MobileSellerShell";
import { Mail, MapPin, Phone, Store, UserRound } from "lucide-react";
import { displayOrderNumber } from "@/lib/orderNumber";
import { staffOrderStatus, isPickupOrder, isVipBusOrder } from "@/lib/orderStatusText";

const ghs = (n?: number | string) => `GH₵${(Number(n) || 0).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export interface MobileAdminOrderDetailsProps {
  order: any | undefined;
  isLoading: boolean;
  internalRiders: boolean;
  note: string;
  statusOptions: { value: string; label: string }[];
  onStatus: (status: string) => void;
  statusBusy: boolean;
  stations: { id: string; name: string; city?: string | null; isActive?: boolean }[];
  canAssignStation: boolean;
  onAssignStation: (stationId: string) => void;
  stationBusy: boolean;
  canVerifyPickup: boolean;
  onVerifyPickup: (otp: string) => void;
  verifyBusy: boolean;
  showArrangeExternal: boolean;
  onArrangeExternal: () => void;
  showMarkDelivered: boolean;
  onMarkDelivered: () => void;
  extBusy: boolean;
}

export default function MobileAdminOrderDetails(props: MobileAdminOrderDetailsProps) {
  const { order: o, isLoading, internalRiders } = props;
  const [, navigate] = useLocation();
  const p = sellerPalette();
  const [station, setStation] = useState("");
  const [otp, setOtp] = useState("");
  const [nextStatus, setNextStatus] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (isLoading || !o) {
    return (
      <MobileSellerShell title="Order details" back="/admin/orders" testId="m-admin-order">
        {isLoading ? <Spinner /> : <EmptyState icon={MI.package} title="This order didn't load" text="Go back and open it again." />}
      </MobileSellerShell>
    );
  }

  const s = staffOrderStatus(o, internalRiders);
  const paid = ["paid", "completed"].includes(String(o.paymentStatus || "").toLowerCase());
  const isCompleted = String(o.status || "").toLowerCase().trim() === "completed";
  const pickup = isPickupOrder(o);
  const c = o.customerInfo || {};
  const sh = o.sellerInfo || {};
  const address = [o.deliveryAddress || c.address, o.deliveryCity].filter(Boolean).join(", ");
  const method = pickup ? (String(o.deliveryZoneId || "").trim() || o.pickupStationInfo ? "Pickup station" : "Pick up at the shop")
    : !internalRiders ? (isVipBusOrder(o) ? "VIP bus · booked by the shop" : "Yango / Bolt · booked by the shop") : "Delivery";
  const line = (icon: any, title: React.ReactNode, sub?: React.ReactNode, last = false) => (
    <div style={{ display: "flex", gap: 16, padding: "12px 0", borderBottom: last ? "none" : `1px solid ${p.line}` }}>
      <Ico d={icon} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 16, wordBreak: "break-word" }}>{title}</span>
        {sub && <span style={{ display: "block", fontSize: 13, color: p.soft, marginTop: 2, wordBreak: "break-word" }}>{sub}</span>}
      </span>
    </div>
  );
  const tel = (v?: string | null) => v ? <a href={`tel:${v}`} style={{ color: MTEAL, textDecoration: "none" }}>{v}</a> : "Not given";
  const row = (a: string, b: string, bold = false) => (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", fontSize: bold ? 16 : 15, fontWeight: bold ? 700 : 400 }}>
      <span style={{ color: bold ? p.ink : p.soft }}>{a}</span><span>{b}</span>
    </div>
  );
  const select: React.CSSProperties = { width: "100%", height: 48, borderRadius: 12, border: `1px solid ${p.line}`, background: p.bg, color: p.ink, padding: "0 12px", fontSize: 16, fontFamily: "inherit" };

  return (
    <MobileSellerShell title="Order details" back="/admin/orders" testId="m-admin-order">
      <div style={{ padding: "0 24px", fontSize: 17, fontWeight: 700, wordBreak: "break-all" }}>#{displayOrderNumber(o)}</div>
      <div style={{ padding: "4px 24px 0", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <span style={{ fontSize: 13, color: p.soft }}>{paid ? "Paid" : "Not paid"} · {new Date(o.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true })}</span>
        <StatusBadge tone={s.tone}>{s.label}</StatusBadge>
      </div>
      <div style={{ margin: "10px 24px 0", fontSize: 14, color: s.who === "admin" ? "#B25E00" : p.soft, fontWeight: s.who === "admin" ? 700 : 400 }}>
        {s.who === "admin" ? `Needs you: ${s.next.toLowerCase()}` : props.note}
      </div>

      <SectionLabel>Customer</SectionLabel>
      <div style={{ padding: "0 24px" }} data-testid="m-admin-order-customer">
        {line(UserRound, c.name || "Not given", "Full name")}
        {line(Phone, tel(c.phone || o.deliveryPhone), "Phone")}
        {line(Mail, c.email ? <a href={`mailto:${c.email}`} style={{ color: MTEAL, textDecoration: "none" }}>{c.email}</a> : "Not given", "Email")}
        {line(MapPin, pickup ? "Collects the order" : (address || "Not given"), pickup ? "Pick-up order" : "Delivery address", true)}
      </div>

      <SectionLabel>Shop</SectionLabel>
      <div style={{ padding: "0 24px" }}>
        {line(Store, sh.storeName || sh.name || "Shop", [sh.name && sh.storeName ? sh.name : null, sh.phone].filter(Boolean).length ? <>{sh.name && sh.storeName ? `${sh.name} · ` : ""}{sh.phone ? tel(sh.phone) : ""}</> : undefined, true)}
      </div>

      <SectionLabel>Items</SectionLabel>
      <div style={{ padding: "0 24px" }}>
        {(o.items || []).map((it: any, i: number) => {
          const img = it.image || it.productImages?.[0];
          const opts = [it.selectedColor, it.selectedSize].filter(Boolean).join(" · ");
          return (
            <div key={`${it.productId}-${i}`} style={{ display: "flex", gap: 14, padding: "10px 0", borderBottom: i === (o.items || []).length - 1 ? "none" : `1px solid ${p.line}` }}>
              {img ? <img src={img} alt="" style={{ width: 56, height: 56, borderRadius: 12, objectFit: "cover", flexShrink: 0 }} /> : <span style={{ width: 56, height: 56, borderRadius: 12, background: p.chip, flexShrink: 0 }} />}
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{it.productName || "Item"}</span>
                <span style={{ display: "block", fontSize: 13, color: p.soft, marginTop: 2 }}>{opts ? `${opts} · ` : ""}Qty {it.quantity}</span>
              </span>
              <span style={{ fontSize: 15, fontWeight: 600 }}>{ghs(Number(it.price) * Number(it.quantity || 1))}</span>
            </div>
          );
        })}
      </div>

      <SectionLabel>Money</SectionLabel>
      <div style={{ padding: "0 24px" }}>
        {row("Subtotal", ghs(o.subtotal))}
        {row("Delivery", ghs(o.deliveryFee))}
        {row("Processing fee", ghs(o.processingFee))}
        {row("Total paid", ghs(o.total), true)}
      </div>

      <SectionLabel>Delivery</SectionLabel>
      <div style={{ padding: "0 24px" }}>
        {line(MI.truck, method, o.pickupStationInfo?.name ? <>{o.pickupStationInfo.name}{o.pickupStationInfo.city ? `, ${o.pickupStationInfo.city}` : ""}{o.pickupStationInfo.pickupAgentPhone ? <> · {tel(o.pickupStationInfo.pickupAgentPhone)}</> : null}</> : undefined, true)}
      </div>

      <div style={{ padding: "16px 24px 0", display: "flex", flexDirection: "column", gap: 12 }}>
        {props.canAssignStation && (
          <>
            <select aria-label="Pickup station" value={station || props.stations.find((x) => x.isActive !== false)?.id || ""} onChange={(e) => setStation(e.target.value)} style={select}>
              {props.stations.map((x) => <option key={x.id} value={x.id}>{x.name}{x.city ? `, ${x.city}` : ""}{x.isActive === false ? " (off)" : ""}</option>)}
            </select>
            <PrimaryButton disabled={props.stationBusy || props.stations.length === 0} testId="m-admin-assign-station"
              onClick={() => props.onAssignStation(station || props.stations.find((x) => x.isActive !== false)?.id || "")}>Assign pickup station</PrimaryButton>
          </>
        )}
        {props.canVerifyPickup && (
          <>
            <input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" placeholder="Buyer's 6-digit pickup code" aria-label="Pickup code"
              style={{ ...select, textAlign: "center", letterSpacing: otp ? "0.3em" : 0 }} />
            <PrimaryButton disabled={props.verifyBusy || otp.length !== 6} onClick={() => props.onVerifyPickup(otp)}>Verify pickup</PrimaryButton>
          </>
        )}
        {props.showArrangeExternal && <PrimaryButton outline disabled={props.extBusy} onClick={props.onArrangeExternal}>Mark delivery arranged</PrimaryButton>}
        {props.showMarkDelivered && <PrimaryButton disabled={props.extBusy} onClick={props.onMarkDelivered}>Mark delivered</PrimaryButton>}
        {isCompleted ? (
          <PrimaryButton outline onClick={() => navigate(`/orders/${encodeURIComponent(o.id)}/receipt`)}>
            View order receipt
          </PrimaryButton>
        ) : props.statusOptions.length > 0 && (
          <div style={{ border: `1px solid ${p.line}`, borderRadius: 14, padding: 12 }}>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Change status</div>
            <select aria-label="New status" value={nextStatus} onChange={(e) => { setNextStatus(e.target.value); setConfirmCancel(false); }} style={select}>
              <option value="">Choose a status</option>
              {props.statusOptions.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
            </select>
            <div style={{ marginTop: 10 }}>
              <PrimaryButton outline disabled={!nextStatus || props.statusBusy}
                onClick={() => {
                  if (nextStatus === "cancelled" && !confirmCancel) { setConfirmCancel(true); return; }
                  props.onStatus(nextStatus); setNextStatus(""); setConfirmCancel(false);
                }}>
                {nextStatus === "cancelled" ? (confirmCancel ? "Tap again to cancel the order" : "Cancel order") : "Update status"}
              </PrimaryButton>
            </div>
          </div>
        )}
      </div>
    </MobileSellerShell>
  );
}
