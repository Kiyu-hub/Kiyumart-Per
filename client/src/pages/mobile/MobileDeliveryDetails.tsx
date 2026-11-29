import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Bike, Bus, Car, Info, LocateFixed, Loader2, MapPin, Search, Store } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { lazyWithRetry } from "@/lib/staleChunkReload";
import {
  SubpageLabel,
  SubpagePrimary,
  SubpageShell,
  SUB_F,
  SUB_TEAL,
  subFieldStyle,
  subLabelStyle,
  subpageColors,
} from "@/components/mobile/MobileSubpage";
import {
  DELIVERY_COPY,
  describePlace,
  isInGhana,
  isValidGhanaPhone,
  locateDevice,
  locationErrorMessage,
  normalizeGhanaPhone,
  searchGhanaPlaces,
  type MobileDeliveryMethod,
  type PlaceSuggestion,
  type SavedMobileDelivery,
} from "@/lib/deliveryLocation";

/*
 * Phone "Delivery details" page (approved 28 Nov 2026,
 * docs/design/location-checkout-20261128). One page: find your location, check
 * the area and region, choose how you get the order, add a phone number, Save.
 * The map is the app's own map, only when the admin has it on, and it cannot
 * be dragged — "Use my current location" moves it.
 */

const AddressMap = lazyWithRetry(() => import("@/components/AddressMap"));

export interface DeliveryShop {
  sellerId: string;
  name: string;
  location?: string | null;
}

interface Station {
  id: string;
  name: string;
  city?: string | null;
  region?: string | null;
}

interface Zone {
  id: string;
  name: string;
  fee: string;
}

interface Props {
  isDark: boolean;
  externalMode: boolean;
  showMap: boolean;
  initial: SavedMobileDelivery | null;
  defaultPhone: string;
  pickupStations: Station[];
  zones: Zone[];
  deliveryFeeCommission: number;
  shops: DeliveryShop[];
  formatPrice: (value: number) => string;
  onBack: () => void;
  onSave: (value: SavedMobileDelivery) => void;
}

type LocateState = "idle" | "locating" | "found" | "error";

function Radio({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: 11, border: `2px solid ${on ? SUB_TEAL : "#BDBDBD"}`, boxSizing: "border-box", display: "grid", placeItems: "center", flexShrink: 0 }}>
      {on && <span style={{ width: 10, height: 10, borderRadius: 5, background: SUB_TEAL }} />}
    </span>
  );
}

function Note({ children, isDark }: { children: ReactNode; isDark: boolean }) {
  const c = subpageColors(isDark);
  return (
    <div style={{ display: "flex", gap: 10, margin: "14px 24px 0", fontSize: 13, color: c.soft, lineHeight: 1.5 }}>
      <Info size={18} color={c.faint} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

export default function MobileDeliveryDetails({
  isDark,
  externalMode,
  showMap,
  initial,
  defaultPhone,
  pickupStations,
  zones,
  deliveryFeeCommission,
  shops,
  formatPrice,
  onBack,
  onSave,
}: Props) {
  const c = subpageColors(isDark);
  const { toast } = useToast();
  const allowedMethods: MobileDeliveryMethod[] = externalMode ? ["third_party", "bus", "pickup"] : ["rider", "pickup"];
  const startMethod = initial && allowedMethods.includes(initial.method) ? initial.method : allowedMethods[0];

  const [method, setMethod] = useState<MobileDeliveryMethod>(startMethod);
  const [lat, setLat] = useState<number | null>(initial?.lat ?? null);
  const [lng, setLng] = useState<number | null>(initial?.lng ?? null);
  const [street, setStreet] = useState(initial?.street ?? "");
  const [area, setArea] = useState(initial?.area ?? "");
  const [region, setRegion] = useState(initial?.region ?? "");
  const [landmark, setLandmark] = useState(initial?.landmark ?? "");
  const [phone, setPhone] = useState(initial?.phone || defaultPhone || "");
  const [zoneId, setZoneId] = useState(initial?.zoneId ?? "");
  const [stationId, setStationId] = useState(initial?.pickupStationId ?? "");
  const [atShop, setAtShop] = useState(initial?.pickupAtShop ?? pickupStations.length === 0);
  const [locate, setLocate] = useState<LocateState>(initial?.lat != null ? "found" : "idle");
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const searchSeq = useRef(0);
  const askedOnOpen = useRef(false);

  const needsLocation = method !== "pickup";

  const findMe = async () => {
    setLocate("locating");
    try {
      const pos = await locateDevice();
      if (!isInGhana(pos.lat, pos.lng)) {
        setLocate("error");
        toast({ title: "Outside Ghana", description: "Your device location is outside Ghana. Search for your area instead.", variant: "destructive" });
        return;
      }
      setLat(pos.lat);
      setLng(pos.lng);
      setAccuracy(Number.isFinite(pos.accuracy) ? Math.round(pos.accuracy) : null);
      setLocate("found");
      const place = await describePlace(pos.lat, pos.lng);
      if (place) {
        setStreet(place.street);
        setArea(place.area);
        setRegion(place.region);
      }
    } catch (error) {
      setLocate("error");
      toast({ title: "Location not found", description: locationErrorMessage(error), variant: "destructive" });
    }
  };

  // Find the buyer once when the page opens for delivery and nothing is saved yet.
  useEffect(() => {
    if (askedOnOpen.current) return;
    if (needsLocation && lat == null) {
      askedOnOpen.current = true;
      void findMe();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsLocation]);

  // Search, only when the admin has the map turned off.
  useEffect(() => {
    if (showMap) return;
    const q = query.trim();
    if (q.length < 3) {
      setSuggestions([]);
      setSearching(false);
      return;
    }
    const seq = ++searchSeq.current;
    setSearching(true);
    const timer = window.setTimeout(() => {
      void searchGhanaPlaces(q).then((list) => {
        if (seq !== searchSeq.current) return;
        setSuggestions(list);
        setSearching(false);
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, showMap]);

  // Own-rider mode: pick the zone whose name appears in the detected area.
  useEffect(() => {
    if (externalMode || zoneId || !zones.length) return;
    const haystack = `${area} ${street} ${region}`.toLowerCase();
    const match = zones.find((z) => z.name && haystack.includes(z.name.toLowerCase()));
    if (match) setZoneId(match.id);
  }, [area, street, region, zones, externalMode, zoneId]);

  const choosePlace = (place: PlaceSuggestion) => {
    setLat(place.lat);
    setLng(place.lng);
    setStreet(place.street);
    setArea(place.area);
    setRegion(place.region);
    setAccuracy(null);
    setLocate("found");
    setQuery("");
    setSuggestions([]);
  };

  const selectedZone = zones.find((z) => z.id === zoneId);
  const zoneFee = selectedZone ? Math.round((parseFloat(selectedZone.fee) + deliveryFeeCommission) * 100) / 100 : null;
  const hasStations = pickupStations.length > 0;

  const save = () => {
    if (!String(phone).trim()) {
      toast({ title: "Phone number needed", description: "Add a phone number so the shop can reach you.", variant: "destructive" });
      return;
    }
    if (!isValidGhanaPhone(phone)) {
      toast({ title: "Check the phone number", description: "Use a valid Ghana number such as 0241234567 or +233241234567.", variant: "destructive" });
      return;
    }
    if (needsLocation) {
      if (lat == null || lng == null) {
        toast({ title: "Location needed", description: showMap ? "Tap Use my current location." : "Tap Use my current location or search for your area.", variant: "destructive" });
        return;
      }
      if (!area.trim()) {
        toast({ title: "Area needed", description: "Add your area or town.", variant: "destructive" });
        return;
      }
    }
    if (method === "rider" && !zoneId) {
      toast({ title: "Delivery zone needed", description: "Choose your delivery zone.", variant: "destructive" });
      return;
    }
    if (method === "pickup" && hasStations && !atShop && !stationId) {
      toast({ title: "Choose where to collect", description: "Pick a pickup point or the shop.", variant: "destructive" });
      return;
    }
    onSave({
      method,
      phone: normalizeGhanaPhone(phone),
      lat: needsLocation ? lat : null,
      lng: needsLocation ? lng : null,
      street: street.trim(),
      area: area.trim(),
      region: region.trim(),
      landmark: landmark.trim(),
      zoneId: method === "rider" ? zoneId : "",
      pickupStationId: method === "pickup" && !atShop ? stationId : "",
      pickupAtShop: method === "pickup" ? atShop || !hasStations : false,
      savedAt: Date.now(),
    });
  };

  const iconFor = (m: MobileDeliveryMethod) => (m === "third_party" ? Car : m === "bus" ? Bus : m === "rider" ? Bike : Store);

  const locateButton = (
    <div style={{ padding: "12px 16px 0" }}>
      <button
        type="button"
        onClick={() => void findMe()}
        disabled={locate === "locating"}
        data-testid="button-locate-me"
        style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", border: `1px solid ${c.border}`, borderRadius: 14, background: c.bg, textAlign: "left", cursor: "pointer", color: c.ink, fontFamily: SUB_F }}
      >
        {locate === "locating" ? <Loader2 size={22} color={SUB_TEAL} className="animate-spin" /> : <LocateFixed size={22} color={SUB_TEAL} strokeWidth={1.9} />}
        <span style={{ flex: 1 }}>
          <span style={{ display: "block", fontSize: 15, fontWeight: 600, color: SUB_TEAL }}>{locate === "locating" ? "Finding your location…" : "Use my current location"}</span>
          <span style={{ display: "block", fontSize: 12, color: c.soft, marginTop: 2 }}>
            {locate === "found"
              ? accuracy != null ? `Location found · accurate to about ${accuracy} m` : "Location set"
              : locate === "error" ? "Tap to try again" : "Tap to find where you are"}
          </span>
        </span>
      </button>
    </div>
  );

  const fieldLabel = (label: string, input: ReactNode, hint?: string) => (
    <label style={subLabelStyle(isDark)}>
      {label}
      {input}
      {hint && <span style={{ fontSize: 12, color: c.faint, fontWeight: 400 }}>{hint}</span>}
    </label>
  );

  const shopsBox = (
    <div style={{ margin: "0 0 14px 36px", padding: "2px 14px", border: `1px solid ${c.line}`, borderRadius: 14 }}>
      <div style={{ fontSize: 12, color: c.faint, padding: "10px 0 0" }}>
        {shops.length > 1 ? `Your order comes from ${shops.length} shops` : "Your order comes from this shop"}
      </div>
      {shops.map((shop, index) => (
        <div key={shop.sellerId} style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: "12px 0", borderBottom: index < shops.length - 1 ? `1px solid ${c.line}` : "none" }}>
          <MapPin size={18} color={c.soft} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
          <span style={{ flex: 1 }}>
            <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{shop.name}</span>
            {shop.location ? <span style={{ display: "block", fontSize: 13, color: c.soft, marginTop: 2 }}>{shop.location}</span> : null}
          </span>
        </div>
      ))}
    </div>
  );

  const pickupBox = hasStations ? (
    <div style={{ margin: "0 0 14px 36px", padding: "2px 14px", border: `1px solid ${c.line}`, borderRadius: 14 }}>
      {pickupStations.map((station) => {
        const on = !atShop && stationId === station.id;
        const where = [station.city, station.region].map((v) => String(v || "").trim()).filter(Boolean).join(", ");
        return (
          <button key={station.id} type="button" onClick={() => { setAtShop(false); setStationId(station.id); }} style={{ width: "100%", display: "flex", gap: 12, alignItems: "flex-start", padding: "12px 0", border: 0, borderBottom: `1px solid ${c.line}`, background: "transparent", textAlign: "left", cursor: "pointer", color: c.ink, fontFamily: SUB_F }}>
            <span style={{ flex: 1 }}>
              <span style={{ display: "block", fontSize: 15, fontWeight: on ? 700 : 500 }}>{station.name}</span>
              {where ? <span style={{ display: "block", fontSize: 13, color: c.soft, marginTop: 2 }}>{where}</span> : null}
            </span>
            <Radio on={on} />
          </button>
        );
      })}
      <button type="button" onClick={() => { setAtShop(true); setStationId(""); }} style={{ width: "100%", display: "flex", gap: 12, alignItems: "flex-start", padding: "12px 0", border: 0, background: "transparent", textAlign: "left", cursor: "pointer", color: c.ink, fontFamily: SUB_F }}>
        <span style={{ flex: 1 }}>
          <span style={{ display: "block", fontSize: 15, fontWeight: atShop ? 700 : 500 }}>At the shop</span>
          <span style={{ display: "block", fontSize: 13, color: c.soft, marginTop: 2 }}>{shops.map((s) => s.location ? `${s.name} — ${s.location}` : s.name).join(" · ")}</span>
        </span>
        <Radio on={atShop} />
      </button>
    </div>
  ) : shopsBox;

  const zoneBox = (
    <div style={{ margin: "0 0 14px 36px", padding: "12px 14px", border: `1px solid ${c.line}`, borderRadius: 14 }}>
      <label style={{ display: "block", fontSize: 13, color: c.soft }}>
        Delivery zone
        <select value={zoneId} onChange={(e) => setZoneId(e.target.value)} data-testid="select-mobile-zone" style={{ ...subFieldStyle(isDark), marginTop: 6, appearance: "auto" as any }}>
          <option value="">Choose your zone</option>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>{z.name}</option>
          ))}
        </select>
      </label>
      {zoneFee != null && (
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, fontSize: 14 }}>
          <span style={{ color: c.soft }}>Delivery fee</span>
          <span style={{ fontWeight: 700 }}>{formatPrice(zoneFee)} <span style={{ fontWeight: 500, fontSize: 12, color: c.soft }}>per shop</span></span>
        </div>
      )}
    </div>
  );

  const option = (m: MobileDeliveryMethod, last: boolean) => {
    const Icon = iconFor(m);
    const on = method === m;
    const copy = DELIVERY_COPY[m];
    const sub = m === "pickup" && hasStations ? "Collect it yourself from a pickup point or the shop." : copy.sub;
    return (
      <div key={m} style={{ borderBottom: last ? "none" : `1px solid ${c.line}` }}>
        <button type="button" onClick={() => setMethod(m)} data-testid={`option-${m}`} aria-pressed={on} style={{ width: "100%", display: "flex", alignItems: "flex-start", gap: 14, padding: "14px 0", border: 0, background: "transparent", textAlign: "left", cursor: "pointer", color: c.ink, fontFamily: SUB_F }}>
          <Icon size={22} color={c.ink} strokeWidth={1.75} style={{ flexShrink: 0 }} aria-hidden="true" />
          <span style={{ flex: 1 }}>
            <span style={{ display: "block", fontSize: 16, fontWeight: on ? 700 : 500 }}>{copy.title}</span>
            <span style={{ display: "block", fontSize: 13, color: c.soft, marginTop: 3, lineHeight: 1.45 }}>{sub}</span>
          </span>
          {m === "pickup" && <span style={{ fontSize: 14, fontWeight: 600 }}>Free</span>}
          <Radio on={on} />
        </button>
        {on && m === "pickup" && pickupBox}
        {on && m === "rider" && zoneBox}
      </div>
    );
  };

  const placeSummary = useMemo(() => {
    const top = street || area.split(",")[0] || "";
    const rest = [street ? area : area.split(",").slice(1).join(",").trim(), region ? `${region} Region` : ""].filter(Boolean).join(" · ");
    return { top, rest };
  }, [street, area, region]);

  return (
    <SubpageShell title="Delivery details" isDark={isDark} onBack={onBack} testId="mobile-delivery-details">
      {needsLocation && (
        <>
          {showMap && (
            <div style={{ margin: "8px 16px 0", borderRadius: 12, overflow: "hidden" }}>
              <Suspense fallback={<div style={{ height: 240, background: c.fieldRO }} />}>
                <AddressMap
                  address=""
                  onAddressChange={() => {}}
                  selectedCoordinates={lat != null && lng != null ? [lat, lng] : null}
                  hideCurrentLocationButton
                  staticView
                  autoLocate={false}
                  height={240}
                />
              </Suspense>
            </div>
          )}
          {locateButton}
          {!showMap && (
            <div style={{ padding: "12px 16px 0", position: "relative" }}>
              <Search size={20} color={c.faint} style={{ position: "absolute", left: 30, top: 26 }} aria-hidden="true" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Or search for your area, street or landmark"
                aria-label="Search for your area"
                data-testid="input-place-search"
                style={{ ...subFieldStyle(isDark), borderRadius: 14, paddingLeft: 44, fontSize: 15 }}
              />
              {query.trim().length >= 3 && (
                <div style={{ position: "absolute", left: 16, right: 16, top: 64, zIndex: 30, background: c.bg, border: `1px solid ${c.border}`, borderRadius: 14, overflow: "hidden", boxShadow: "0 10px 28px rgba(0,0,0,0.12)" }}>
                  {searching ? (
                    <div style={{ padding: "12px 14px", fontSize: 14, color: c.soft }}>Searching…</div>
                  ) : suggestions.length === 0 ? (
                    <div style={{ padding: "12px 14px", fontSize: 14, color: c.soft }}>No matching places yet. Try a nearby area or landmark.</div>
                  ) : (
                    suggestions.map((s, i) => (
                      <button key={`${s.full}-${i}`} type="button" onClick={() => choosePlace(s)} style={{ width: "100%", display: "block", padding: "11px 14px", border: 0, borderTop: i ? `1px solid ${c.line}` : "none", background: "transparent", textAlign: "left", cursor: "pointer", color: c.ink, fontFamily: SUB_F }}>
                        <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{s.street || s.area.split(",")[0] || s.full.split(",")[0]}</span>
                        <span style={{ display: "block", fontSize: 12, color: c.soft, marginTop: 2 }}>{s.full}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
          {placeSummary.top && (
            <div style={{ display: "flex", gap: 12, alignItems: "flex-start", margin: "16px 24px 0" }}>
              <MapPin size={22} color={c.ink} strokeWidth={1.75} style={{ flexShrink: 0 }} aria-hidden="true" />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{placeSummary.top}</div>
                {placeSummary.rest && <div style={{ fontSize: 14, color: c.soft, marginTop: 2 }}>{placeSummary.rest}</div>}
              </div>
            </div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, padding: "14px 24px 0" }}>
            {fieldLabel("Area / town", <input value={area} onChange={(e) => setArea(e.target.value)} style={subFieldStyle(isDark)} data-testid="input-area" />)}
            {fieldLabel("Region", <input value={region} onChange={(e) => setRegion(e.target.value)} style={subFieldStyle(isDark)} data-testid="input-region" />)}
          </div>
          <div style={{ padding: "12px 24px 0" }}>
            {fieldLabel(
              "House, street or landmark",
              <input value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="e.g. Blue gate opposite Shell" style={subFieldStyle(isDark)} data-testid="input-landmark" />,
              "Optional. Helps the rider find you.",
            )}
          </div>
        </>
      )}

      <SubpageLabel isDark={isDark}>How do you want to receive it?</SubpageLabel>
      {shops.length > 1 && (
        <p style={{ margin: "0 24px 4px", fontSize: 13, color: c.soft, lineHeight: 1.45 }}>This applies to every shop. You can change it for each shop at checkout.</p>
      )}
      <div style={{ padding: "0 24px" }}>{allowedMethods.map((m, i) => option(m, i === allowedMethods.length - 1))}</div>
      {!needsLocation && <Note isDark={isDark}>No map needed for pickup. Choose a delivery option to add your location.</Note>}

      <SubpageLabel isDark={isDark}>Contact</SubpageLabel>
      <div style={{ padding: "4px 24px 0" }}>
        {fieldLabel(
          method === "pickup" ? "Phone number for pickup" : "Phone number for this delivery",
          <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0241234567 or +233241234567" style={subFieldStyle(isDark)} data-testid="input-mobile-phone" />,
          "Use a valid Ghana number so delivery and payment support can reach you quickly.",
        )}
      </div>
      {method === "pickup" && <Note isDark={isDark}>The shop uses this number to tell you when your order is ready to collect.</Note>}

      <SubpagePrimary onClick={save} top={28}>Save delivery details</SubpagePrimary>
    </SubpageShell>
  );
}
