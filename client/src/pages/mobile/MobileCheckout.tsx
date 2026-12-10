import { useState } from "react";
import { Bike, Bus, Car, ChevronRight, Loader2, MapPin, Phone, Store, Tag, X } from "lucide-react";
import {
  SubpageLabel,
  SubpageShell,
  SUB_F,
  SUB_TEAL,
  subpageColors,
} from "@/components/mobile/MobileSubpage";
import BuyerProtectionNote from "@/components/BuyerProtectionNote";
import { DELIVERY_COPY, formatGhanaPhone, type MobileDeliveryMethod, type SavedMobileDelivery } from "@/lib/deliveryLocation";

export interface ShopChoice {
  method: MobileDeliveryMethod;
  pickupStationId?: string;
  pickupAtShop?: boolean;
}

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
  deliveryLocked?: boolean;
  choice: ShopChoice;
}

interface Props {
  isDark: boolean;
  details: SavedMobileDelivery | null;
  externalMode: boolean;
  pickupStations: Array<{ id: string; name: string }>;
  onChooseDelivery: (sellerId: string, choice: ShopChoice) => void;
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
  /** Cart items whose product was removed by the shop (shown as a notice). */
  unavailableCount?: number;
  onRemoveUnavailable?: () => void;
  removingUnavailable?: boolean;
}

export default function MobileCheckout({
  isDark,
  details,
  externalMode,
  pickupStations,
  onChooseDelivery,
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
  unavailableCount = 0,
  onRemoveUnavailable,
  removingUnavailable = false,
}: Props) {
  const c = subpageColors(isDark);
  const parcels = groups.length;
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  const iconFor = (m: MobileDeliveryMethod) => (m === "third_party" ? Car : m === "bus" ? Bus : m === "rider" ? Bike : Store);
  const stationName = (id?: string) => pickupStations.find((st) => st.id === id)?.name || null;
  const anyDelivery = groups.some((g) => g.choice.method !== "pickup");
  const hasAddress = details?.lat != null && details?.lng != null && !!details?.area;
  // The address block only matters when a parcel is delivered.
  const deliveryChoice = groups.find((g) => g.choice.method !== "pickup")?.choice;
  const method = deliveryChoice?.method ?? groups[0]?.choice.method ?? details?.method;
  const copy = method ? DELIVERY_COPY[method] ?? null : null;
  const MethodIcon = method ? iconFor(method) : Store;
  // While the cart is still loading there are no shop groups yet; fall back to the
  // saved choice so the page never reads a group that isn't there.
  const isPickup = groups.length > 0 ? !anyDelivery : details?.method === "pickup";
  const sameEverywhere = groups.every((g) => g.choice.method === groups[0]?.choice.method);
  const choiceLabel = (choice: ShopChoice) =>
    choice.method === "pickup"
      ? choice.pickupAtShop || !choice.pickupStationId ? DELIVERY_COPY.pickup.title : `Pick up at ${stationName(choice.pickupStationId) || "a pickup point"}`
      : DELIVERY_COPY[choice.method]?.title ?? DELIVERY_COPY.third_party.title;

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
    if (!details) return summaryRow(`Delivery (${parcels} ${parcels === 1 ? "parcel" : "parcels"})`, "Add delivery details", { color: c.soft });
    // One line per way of receiving, so mixed orders read clearly.
    const order: MobileDeliveryMethod[] = ["rider", "third_party", "bus", "pickup"];
    return order
      .map((m) => ({ m, count: groups.filter((g) => g.choice.method === m).length }))
      .filter(({ count }) => count > 0)
      .map(({ m, count }) => {
        const label = `${m === "pickup" ? "Pickup" : m === "bus" ? "Bus" : "Delivery"} (${count} ${count === 1 ? "parcel" : "parcels"})`;
        if (m === "pickup") return <div key={m}>{summaryRow(label, "Free", { color: SUB_TEAL })}</div>;
        if (m === "rider") return <div key={m}>{summaryRow(label, formatPrice(deliveryFee))}</div>;
        return <div key={m}>{summaryRow(label, DELIVERY_COPY[m].summaryValue, { color: c.soft, sub: DELIVERY_COPY[m].summarySub })}</div>;
      });
  };

  const area = String(details?.area || "");
  const placeTop = details ? details.street || area.split(",")[0] : "";
  const placeRest = details
    ? [details.street ? area : area.split(",").slice(1).join(",").trim(), details.region ? `${details.region} Region` : ""].filter(Boolean).join(" · ")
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
                <div style={{ fontSize: 16, fontWeight: 700 }}>{parcels > 1 ? "You collect every parcel" : groups[0] ? choiceLabel(groups[0].choice) : DELIVERY_COPY.pickup.title}</div>
                <div style={{ fontSize: 14, color: c.soft, marginTop: 2 }}>Free · each shop tells you when it's ready</div>
              </>
            ) : (
              <>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{placeTop}</div>
                {placeRest && <div style={{ fontSize: 14, color: c.soft, marginTop: 2 }}>{placeRest}</div>}
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, marginTop: 8 }}>
                  <MethodIcon size={18} color={c.ink} strokeWidth={1.75} aria-hidden="true" />
                  {sameEverywhere ? copy!.short : "Each shop's parcel arrives its own way — see below"}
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
      {unavailableCount > 0 && (
        <div data-testid="checkout-unavailable" style={{ margin: "4px 24px 6px", padding: 14, border: `1px solid ${c.line}`, borderRadius: 14, display: "flex", gap: 12, alignItems: "flex-start" }}>
          <span style={{ flex: 1 }}>
            <span style={{ display: "block", fontSize: 15, fontWeight: 700 }}>
              {unavailableCount === 1 ? "1 item is no longer available" : `${unavailableCount} items are no longer available`}
            </span>
            <span style={{ display: "block", fontSize: 13, color: c.soft, marginTop: 3, lineHeight: 1.45 }}>The shop may have removed it. You can still pay for the rest.</span>
          </span>
          <button type="button" onClick={onRemoveUnavailable} disabled={removingUnavailable}
            style={{ height: 36, padding: "0 14px", borderRadius: 18, border: `1.5px solid ${c.ink}`, background: "transparent", color: c.ink, fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: SUB_F, flexShrink: 0 }}>
            {removingUnavailable ? "Removing…" : "Remove"}
          </button>
        </div>
      )}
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
          {(() => {
            const choice = group.choice;
            const Icon = iconFor(choice.method);
            const sub =
              choice.method === "pickup"
                ? choice.pickupAtShop || !choice.pickupStationId
                  ? group.location ? `Free · collect at ${group.location}` : "Free · collect at the shop"
                  : `Free · ${stationName(choice.pickupStationId) || "pickup point"}`
                : choice.method === "rider"
                  ? "A KiyuMart rider brings it"
                  : choice.method === "bus"
                    ? "The shop books the bus · you pay the bus fee"
                    : "The shop books a rider · pay the rider on arrival";
            return (
              <button
                type="button"
                onClick={() => { if (!group.deliveryLocked) setSheetFor(group.sellerId); }}
                data-testid={`shop-delivery-${group.sellerId}`}
                aria-disabled={group.deliveryLocked || undefined}
                style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "8px 0 12px", border: 0, background: "transparent", textAlign: "left", cursor: group.deliveryLocked ? "default" : "pointer", color: c.ink, fontFamily: SUB_F }}
              >
                <Icon size={18} color={c.ink} strokeWidth={1.75} aria-hidden="true" style={{ flexShrink: 0 }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 14, fontWeight: 600 }}>{choiceLabel(choice)}</span>
                  <span style={{ display: "block", fontSize: 12, color: c.soft, marginTop: 1 }}>{sub}</span>
                </span>
                {!group.deliveryLocked && <span style={{ color: SUB_TEAL, fontSize: 14, fontWeight: 700 }}>Change</span>}
              </button>
            );
          })()}
        </div>
      ))}

      <div style={{ margin: "20px 24px 0" }}><BuyerProtectionNote isDark={isDark} compact /></div>

      <SubpageLabel isDark={isDark}>Order summary</SubpageLabel>
      <div style={{ padding: "0 24px" }}>
        {summaryRow(`Items (${itemCount})`, formatPrice(subtotal))}
        {couponTotal > 0 && summaryRow("Shop coupons", `−${formatPrice(couponTotal)}`, { color: SUB_TEAL })}
        {deliveryRow()}
        {summaryRow("Paystack (charges)", formatPrice(processingFee))}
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

      {sheetFor && (() => {
        const group = groups.find((g) => g.sellerId === sheetFor);
        if (!group) return null;
        const current = group.choice;
        const methods: MobileDeliveryMethod[] = externalMode ? ["third_party", "bus", "pickup"] : ["rider", "pickup"];
        const pick = (choice: ShopChoice) => {
          if (choice.method !== "pickup" && !hasAddress) return; // needs an address first
          onChooseDelivery(group.sellerId, choice);
          setSheetFor(null);
        };
        const row = (key: string, title: string, sub: string, on: boolean, onClick: () => void, Icon: any, disabled = false) => (
          <button key={key} type="button" onClick={onClick} disabled={disabled} style={{ width: "100%", display: "flex", alignItems: "flex-start", gap: 14, padding: "14px 0", border: 0, borderBottom: `1px solid ${c.line}`, background: "transparent", textAlign: "left", cursor: disabled ? "not-allowed" : "pointer", color: c.ink, opacity: disabled ? 0.5 : 1, fontFamily: SUB_F }}>
            <Icon size={22} color={c.ink} strokeWidth={1.75} style={{ flexShrink: 0 }} aria-hidden="true" />
            <span style={{ flex: 1 }}>
              <span style={{ display: "block", fontSize: 16, fontWeight: on ? 700 : 500 }}>{title}</span>
              <span style={{ display: "block", fontSize: 13, color: c.soft, marginTop: 3, lineHeight: 1.45 }}>{sub}</span>
            </span>
            <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: 11, border: `2px solid ${on ? SUB_TEAL : "#BDBDBD"}`, boxSizing: "border-box", display: "grid", placeItems: "center", flexShrink: 0 }}>
              {on && <span style={{ width: 10, height: 10, borderRadius: 5, background: SUB_TEAL }} />}
            </span>
          </button>
        );
        return (
          <div role="dialog" data-fullscreen="" aria-modal="true" aria-label={`How ${group.name}'s parcel reaches you`} onClick={() => setSheetFor(null)} style={{ position: "fixed", inset: 0, zIndex: 300, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "flex-end" }}>
            <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxHeight: "85dvh", overflowY: "auto", background: c.bg, borderRadius: "20px 20px 0 0", padding: "8px 24px calc(24px + env(safe-area-inset-bottom))", fontFamily: SUB_F, color: c.ink }}>
              <div style={{ width: 36, height: 4, borderRadius: 2, background: c.border, margin: "4px auto 12px" }} />
              <div style={{ fontSize: 17, fontWeight: 700 }}>How should {group.name}'s parcel reach you?</div>
              {methods.map((m) => {
                if (m !== "pickup") {
                  const copyM = DELIVERY_COPY[m];
                  return row(m, copyM.title, copyM.sub, current.method === m, () => pick({ method: m }), iconFor(m), !hasAddress);
                }
                const atShopOn = current.method === "pickup" && (current.pickupAtShop || !current.pickupStationId);
                return (
                  <div key="pickup">
                    {row("pickup-shop", DELIVERY_COPY.pickup.title, group.location ? `Free · ${group.location}` : DELIVERY_COPY.pickup.sub, atShopOn, () => pick({ method: "pickup", pickupAtShop: true }), Store)}
                    {pickupStations.map((st) =>
                      row(`st-${st.id}`, `Pick up at ${st.name}`, "Free · KiyuMart pickup point", current.method === "pickup" && !current.pickupAtShop && current.pickupStationId === st.id, () => pick({ method: "pickup", pickupStationId: st.id, pickupAtShop: false }), MapPin),
                    )}
                  </div>
                );
              })}
              {!hasAddress && (
                <div style={{ marginTop: 14, fontSize: 13, color: c.soft, lineHeight: 1.5 }}>
                  To have it delivered, add your address first.
                  <button type="button" onClick={() => { setSheetFor(null); onEditDetails(); }} style={{ display: "block", marginTop: 8, border: 0, background: "transparent", color: SUB_TEAL, fontWeight: 700, fontSize: 15, padding: 0, cursor: "pointer", fontFamily: SUB_F }}>
                    Add delivery address
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </SubpageShell>
  );
}
