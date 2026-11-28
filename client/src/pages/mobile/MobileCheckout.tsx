import { Bike, Bus, Car, ChevronRight, Loader2, MapPin, Phone, ShieldCheck, Store, Tag, X } from "lucide-react";
import {
  SubpageLabel,
  SubpageShell,
  SUB_F,
  SUB_TEAL,
  subpageColors,
} from "@/components/mobile/MobileSubpage";
import { DELIVERY_COPY, formatGhanaPhone, type SavedMobileDelivery } from "@/lib/deliveryLocation";

/*
 * Phone checkout (approved 28 Nov 2026, docs/design/location-checkout-20261128).
 * Shows how the order is received (with Change → Delivery details), each
 * shop's parcel with its coupon, the Paystack note and the summary. All money
 * figures come from the existing checkout logic in CheckoutConnected.
 */

export interface CheckoutLine {
  id: string;
  name: string;
  image?: string | null;
  option?: string;
  quantity: number;
  lineTotal: number;
}

export interface CheckoutShopGroup {
  sellerId: string;
  name: string;
  location?: string | null;
  lines: CheckoutLine[];
  coupon?: { code: string; amount: number } | null;
  offer?: { code: string; label: string; onApply: () => void } | null;
  onRemoveCoupon?: () => void;
}

interface Props {
  isDark: boolean;
  details: SavedMobileDelivery | null;
  stationName?: string | null;
  groups: CheckoutShopGroup[];
  itemCount: number;
  subtotal: number;
  couponTotal: number;
  deliveryFee: number;
  processingPercent: number;
  processingFee: number;
  total: number;
  busy: boolean;
  busyLabel: string;
  formatPrice: (value: number) => string;
  onBack: () => void;
  onEditDetails: () => void;
  onPay: () => void;
}

export default function MobileCheckout({
  isDark,
  details,
  stationName,
  groups,
  itemCount,
  subtotal,
  couponTotal,
  deliveryFee,
  processingPercent,
  processingFee,
  total,
  busy,
  busyLabel,
  formatPrice,
  onBack,
  onEditDetails,
  onPay,
}: Props) {
  const c = subpageColors(isDark);
  const parcels = groups.length;
  const method = details?.method;
  const copy = method ? DELIVERY_COPY[method] : null;
  const MethodIcon = method === "third_party" ? Car : method === "bus" ? Bus : method === "rider" ? Bike : Store;
  const isPickup = method === "pickup";
  const atStation = isPickup && !details?.pickupAtShop && !!stationName;

  const summaryRow = (label: string, value: string, opts: { color?: string; bold?: boolean; sub?: string } = {}) => (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, padding: "7px 0", fontSize: opts.bold ? 17 : 15, fontWeight: opts.bold ? 700 : 400 }}>
      <span>
        {label}
        {opts.sub ? <span style={{ display: "block", fontSize: 12, color: c.faint, fontWeight: 400 }}>{opts.sub}</span> : null}
      </span>
      <span style={{ color: opts.color ?? c.ink, textAlign: "right", whiteSpace: "nowrap" }}>{value}</span>
    </div>
  );

  const deliveryRow = () => {
    if (!details || !copy) return summaryRow(`Delivery (${parcels} ${parcels === 1 ? "parcel" : "parcels"})`, "Add delivery details", { color: c.soft });
    if (isPickup) return summaryRow("Pickup", "Free", { color: SUB_TEAL });
    if (method === "rider") return summaryRow(`Delivery (${parcels} ${parcels === 1 ? "parcel" : "parcels"})`, formatPrice(deliveryFee));
    return summaryRow(`Delivery (${parcels} ${parcels === 1 ? "parcel" : "parcels"})`, copy.summaryValue, { color: c.soft, sub: copy.summarySub });
  };

  const placeTop = details ? details.street || details.area.split(",")[0] : "";
  const placeRest = details
    ? [details.street ? details.area : details.area.split(",").slice(1).join(",").trim(), details.region ? `${details.region} Region` : ""].filter(Boolean).join(" · ")
    : "";

  return (
    <SubpageShell title="Checkout" isDark={isDark} onBack={onBack} testId="mobile-checkout">
      <SubpageLabel isDark={isDark}>{isPickup ? "How you get it" : "Deliver to"}</SubpageLabel>
      {!details ? (
        <div style={{ padding: "0 24px" }}>
          <button type="button" onClick={onEditDetails} data-testid="button-add-delivery-details" style={{ width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "16px 14px", border: `1.5px dashed ${SUB_TEAL}`, borderRadius: 14, background: c.bg, textAlign: "left", cursor: "pointer", color: c.ink, fontFamily: SUB_F }}>
            <MapPin size={22} color={SUB_TEAL} aria-hidden="true" />
            <span style={{ flex: 1 }}>
              <span style={{ display: "block", fontSize: 16, fontWeight: 700, color: SUB_TEAL }}>Add delivery details</span>
              <span style={{ display: "block", fontSize: 13, color: c.soft, marginTop: 2 }}>Location, delivery option and phone number</span>
            </span>
            <ChevronRight size={18} color={SUB_TEAL} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div style={{ margin: "4px 24px 0", padding: "14px 0", borderBottom: `1px solid ${c.line}`, display: "flex", gap: 14, alignItems: "flex-start" }}>
          {isPickup ? <Store size={22} color={c.ink} strokeWidth={1.75} style={{ flexShrink: 0 }} /> : <MapPin size={22} color={c.ink} strokeWidth={1.75} style={{ flexShrink: 0 }} />}
          <div style={{ flex: 1, minWidth: 0 }}>
            {isPickup ? (
              <>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{atStation ? "Pick up at a pickup point" : copy!.title}</div>
                <div style={{ fontSize: 14, color: c.soft, marginTop: 2 }}>{atStation ? `Free · ${stationName}` : "Free · each shop tells you when it's ready"}</div>
              </>
            ) : (
              <>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{placeTop}</div>
                {placeRest && <div style={{ fontSize: 14, color: c.soft, marginTop: 2 }}>{placeRest}</div>}
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, marginTop: 8 }}>
                  <MethodIcon size={18} color={c.ink} strokeWidth={1.75} aria-hidden="true" />
                  {copy!.short}
                </div>
              </>
            )}
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, marginTop: 6 }}>
              <Phone size={18} color={c.ink} strokeWidth={1.75} aria-hidden="true" />
              {formatGhanaPhone(details.phone)}
            </div>
          </div>
          <button type="button" onClick={onEditDetails} data-testid="button-change-delivery" style={{ border: 0, background: "transparent", color: SUB_TEAL, fontSize: 15, fontWeight: 700, padding: "0 0 0 8px", cursor: "pointer", fontFamily: SUB_F }}>
            Change
          </button>
        </div>
      )}

      <SubpageLabel isDark={isDark}>Your items</SubpageLabel>
      {groups.map((group, gi) => (
        <div key={group.sellerId} style={{ margin: "0 24px", borderBottom: `1px solid ${c.line}`, padding: "14px 0 4px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 15, fontWeight: 700 }}>
            <Store size={20} color={c.ink} strokeWidth={1.75} aria-hidden="true" />
            <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{group.name}</span>
            {parcels > 1 && <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 500, color: c.soft, flexShrink: 0 }}>Parcel {gi + 1} of {parcels}</span>}
          </div>
          {group.lines.map((line) => (
            <div key={line.id} style={{ display: "flex", gap: 12, alignItems: "center", padding: "10px 0" }}>
              {line.image ? (
                <img src={line.image} alt="" style={{ width: 52, height: 64, borderRadius: 10, objectFit: "cover", flexShrink: 0, background: c.fieldRO }} />
              ) : (
                <span style={{ width: 52, height: 64, borderRadius: 10, background: c.fieldRO, flexShrink: 0 }} />
              )}
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 15, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{line.name}</span>
                <span style={{ display: "block", fontSize: 13, color: c.soft, marginTop: 2 }}>{[line.option, `Qty ${line.quantity}`].filter(Boolean).join(" · ")}</span>
              </span>
              <span style={{ fontSize: 15, fontWeight: 600 }}>{formatPrice(line.lineTotal)}</span>
            </div>
          ))}
          {group.coupon ? (
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 0 12px", fontSize: 14 }}>
              <Tag size={18} color={SUB_TEAL} aria-hidden="true" />
              <span style={{ flex: 1, color: SUB_TEAL, fontWeight: 600 }}>{group.coupon.code} applied</span>
              <span style={{ fontWeight: 600, color: SUB_TEAL }}>−{formatPrice(group.coupon.amount)}</span>
              {group.onRemoveCoupon && (
                <button type="button" aria-label={`Remove ${group.coupon.code}`} onClick={group.onRemoveCoupon} style={{ border: 0, background: "transparent", padding: 4, cursor: "pointer", display: "grid", placeItems: "center" }}>
                  <X size={16} color={c.faint} />
                </button>
              )}
            </div>
          ) : group.offer ? (
            <button type="button" onClick={group.offer.onApply} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "10px 0 12px", border: 0, background: "transparent", fontSize: 14, cursor: "pointer", color: c.ink, fontFamily: SUB_F, textAlign: "left" }}>
              <Tag size={18} color={SUB_TEAL} aria-hidden="true" />
              <span style={{ flex: 1 }}>{group.offer.label}</span>
              <span style={{ color: SUB_TEAL, fontWeight: 700 }}>Use</span>
            </button>
          ) : null}
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: c.soft, padding: "0 0 10px" }}>
            {isPickup ? (
              atStation ? (
                <>Collect at {stationName}</>
              ) : (
                <>
                  <MapPin size={15} color={c.soft} aria-hidden="true" />
                  {group.location ? `Collect at ${group.location}` : "Collect at the shop"}
                </>
              )
            ) : copy ? (
              copy.shopLine
            ) : null}
          </div>
        </div>
      ))}

      <SubpageLabel isDark={isDark}>Payment</SubpageLabel>
      <div style={{ margin: "0 24px", display: "flex", gap: 14, alignItems: "flex-start", padding: "8px 0 14px", borderBottom: `1px solid ${c.line}` }}>
        <ShieldCheck size={22} color={c.ink} strokeWidth={1.75} style={{ flexShrink: 0 }} aria-hidden="true" />
        <div>
          <div style={{ fontSize: 15, fontWeight: 600 }}>Paystack — Mobile Money or card</div>
          <div style={{ fontSize: 13, color: c.soft, marginTop: 3, lineHeight: 1.45 }}>You pay securely in a Paystack window. KiyuMart never sees your card or MoMo PIN.</div>
        </div>
      </div>

      <SubpageLabel isDark={isDark}>Order summary</SubpageLabel>
      <div style={{ padding: "0 24px" }}>
        {summaryRow(`Items (${itemCount})`, formatPrice(subtotal))}
        {couponTotal > 0 && summaryRow("Shop coupons", `−${formatPrice(couponTotal)}`, { color: SUB_TEAL })}
        {deliveryRow()}
        {summaryRow(`Charges (Paystack ${processingPercent}%)`, formatPrice(processingFee))}
        <div style={{ borderTop: `1px solid ${c.line}`, marginTop: 6, paddingTop: 6 }} />
        {summaryRow("Total to pay now", formatPrice(total), { bold: true })}
      </div>

      <div style={{ padding: "24px 24px 0" }}>
        <button
          type="button"
          onClick={details ? onPay : onEditDetails}
          disabled={busy}
          data-testid="button-mobile-pay"
          style={{ width: "100%", height: 52, border: 0, borderRadius: 26, background: details ? SUB_TEAL : c.fieldRO, color: details ? "#FFFFFF" : c.faint, fontSize: 16, fontWeight: 700, cursor: busy ? "wait" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, fontFamily: SUB_F }}
        >
          {busy && <Loader2 size={18} className="animate-spin" />}
          {busy ? busyLabel : details ? `Pay ${formatPrice(total)}` : "Add delivery details to pay"}
        </button>
      </div>
      <div style={{ textAlign: "center", fontSize: 12, color: c.faint, padding: "10px 24px 0" }}>Your cart keeps any items you didn’t tick.</div>
    </SubpageShell>
  );
}
