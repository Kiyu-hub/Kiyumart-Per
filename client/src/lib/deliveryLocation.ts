import { ensureMapboxRuntimeConfig, resolveMapboxAccessToken } from "@/tracking/mapbox/mapboxLoader";

/*
 * Helpers for the phone "Delivery details" page (approved 28 Nov 2026,
 * docs/design/location-checkout-20261128). Desktop checkout keeps its own code.
 */

export type MobileDeliveryMethod = "third_party" | "bus" | "pickup" | "rider";

export interface DetectedPlace {
  full: string;
  street: string;
  area: string;
  region: string;
}

export interface PlaceSuggestion extends DetectedPlace {
  lat: number;
  lng: number;
}

export interface SavedMobileDelivery {
  method: MobileDeliveryMethod;
  phone: string;
  lat: number | null;
  lng: number | null;
  street: string;
  area: string;
  region: string;
  landmark: string;
  zoneId: string;
  pickupStationId: string;
  pickupAtShop: boolean;
  savedAt: number;
}

export function isInGhana(lat: number, lng: number) {
  return lat >= 4.5 && lat <= 11.5 && lng >= -3.5 && lng <= 1.5;
}

export function normalizeGhanaPhone(rawValue: string) {
  const digits = String(rawValue || "").replace(/\D/g, "");
  if (digits.startsWith("233") && digits.length === 12) return `+${digits}`;
  if (digits.startsWith("0") && digits.length === 10) return `+233${digits.slice(1)}`;
  return String(rawValue || "").trim();
}

export function isValidGhanaPhone(rawValue: string) {
  const digits = String(rawValue || "").replace(/\D/g, "");
  if (digits.length === 10 && digits.startsWith("0")) return /^0(2|5)\d{8}$/.test(digits);
  if (digits.length === 12 && digits.startsWith("233")) return /^233(2|5)\d{8}$/.test(digits);
  return false;
}

/** "+233241234567" → "024 123 4567" for display. */
export function formatGhanaPhone(rawValue: string) {
  const digits = String(rawValue || "").replace(/\D/g, "");
  const local = digits.startsWith("233") && digits.length === 12 ? `0${digits.slice(3)}` : digits;
  if (local.length === 10) return `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
  return String(rawValue || "").trim();
}

const clean = (value: unknown) => String(value ?? "").trim();
const unique = (parts: unknown[]) => {
  const seen = new Set<string>();
  return parts.map(clean).filter((part) => {
    if (!part) return false;
    const key = part.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

/** Joins the parts into the single address line the order stores. */
export function composeDeliveryAddress(parts: { landmark?: string; street?: string; area?: string; region?: string }) {
  return unique([parts.landmark, parts.street, parts.area, parts.region]).join(", ");
}

export function locateDevice(): Promise<{ lat: number; lng: number; accuracy: number }> {
  return new Promise((resolve, reject) => {
    const geolocation = typeof window !== "undefined" ? window.navigator?.geolocation : undefined;
    if (!geolocation) {
      reject(Object.assign(new Error("Your browser does not support location access."), { code: 0 }));
      return;
    }
    geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      (error) => reject(error),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  });
}

export function locationErrorMessage(error: any) {
  if (error?.code === 1) return "Please allow location access so we can find where you are.";
  if (error?.code === 3) return "Finding your location took too long. Please try again.";
  return error?.message && error?.code === 0 ? error.message : "We couldn't find your location. Please try again or search for your area.";
}

function fromMapboxFeature(feature: any): DetectedPlace {
  const context: any[] = Array.isArray(feature?.context) ? feature.context : [];
  const ctx = (type: string) => clean(context.find((entry) => String(entry?.id || "").startsWith(`${type}.`))?.text);
  const type = String(feature?.place_type?.[0] || "");
  const own = clean(feature?.text);
  const street = type === "address" || type === "street" || type === "poi"
    ? clean(feature?.address ? `${feature.address} ${own}` : own)
    : "";
  const area = (type === "neighborhood" || type === "locality" ? own : "") || ctx("neighborhood") || ctx("locality") || ctx("place") || (type === "place" ? own : "");
  const town = ctx("place") || (type === "place" ? own : "");
  const region = (type === "region" ? own : "") || ctx("region");
  return {
    full: clean(feature?.place_name),
    street,
    area: unique([area, town]).join(", "),
    region: region.replace(/\s+Region$/i, ""),
  };
}

function fromNominatim(item: any): DetectedPlace {
  const a = item?.address || {};
  const street = clean(a.house_number ? `${a.house_number} ${a.road || ""}` : a.road);
  const area = clean(a.neighbourhood || a.suburb || a.quarter || a.city_district);
  const town = clean(a.city || a.town || a.village || a.hamlet || a.county);
  return {
    full: clean(item?.display_name),
    street,
    area: unique([area, town]).join(", "),
    region: clean(a.state).replace(/\s+Region$/i, ""),
  };
}

/** Area, town and region for a point (Mapbox when configured, OpenStreetMap otherwise). */
export async function describePlace(lat: number, lng: number): Promise<DetectedPlace | null> {
  try {
    await ensureMapboxRuntimeConfig();
    const token = resolveMapboxAccessToken();
    if (token) {
      const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?types=address,poi,street,neighborhood,locality,place&limit=1&access_token=${token}`;
      const data = await fetch(url, { headers: { Accept: "application/json" } }).then((r) => r.json());
      const feature = Array.isArray(data?.features) ? data.features[0] : null;
      if (feature) return fromMapboxFeature(feature);
    }
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&addressdetails=1`;
    const data = await fetch(url, { headers: { Accept: "application/json" } }).then((r) => r.json());
    if (data && !data.error) return fromNominatim(data);
  } catch {
    // Fall through: the buyer can still type the area and region.
  }
  return null;
}

/** Places in Ghana that match what the buyer typed (used when the map is turned off). */
export async function searchGhanaPlaces(query: string): Promise<PlaceSuggestion[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  try {
    await ensureMapboxRuntimeConfig();
    const token = resolveMapboxAccessToken();
    if (token) {
      const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(q)}.json?country=gh&types=address,poi,street,neighborhood,locality,place&autocomplete=true&limit=5&proximity=-0.1869644,5.6037168&access_token=${token}`;
      const data = await fetch(url, { headers: { Accept: "application/json" } }).then((r) => r.json());
      const features: any[] = Array.isArray(data?.features) ? data.features : [];
      return features
        .map((feature) => {
          const lng = Number(feature?.center?.[0]);
          const lat = Number(feature?.center?.[1]);
          if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isInGhana(lat, lng)) return null;
          return { ...fromMapboxFeature(feature), lat, lng };
        })
        .filter(Boolean) as PlaceSuggestion[];
    }
    const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=${encodeURIComponent(q)}&limit=5&countrycodes=gh&bounded=1`;
    const data = await fetch(url, { headers: { Accept: "application/json" } }).then((r) => r.json());
    if (!Array.isArray(data)) return [];
    return data
      .map((item: any) => {
        const lat = Number(item?.lat);
        const lng = Number(item?.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isInGhana(lat, lng)) return null;
        return { ...fromNominatim(item), lat, lng };
      })
      .filter(Boolean) as PlaceSuggestion[];
  } catch {
    return [];
  }
}

const savedKey = (userId?: string | null) => (userId ? `kiyumart.checkout.mobileDelivery.${userId}` : null);

const DELIVERY_METHODS: MobileDeliveryMethod[] = ["third_party", "bus", "pickup", "rider"];

/**
 * Saved details can come from an older version of the app, so every field is
 * checked. Anything unexpected is dropped rather than allowed to break checkout.
 */
export function sanitizeSavedMobileDelivery(value: unknown): SavedMobileDelivery | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (!DELIVERY_METHODS.includes(v.method as MobileDeliveryMethod)) return null;
  const text = (x: unknown) => (typeof x === "string" ? x : typeof x === "number" ? String(x) : "");
  const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
  const lat = num(v.lat);
  const lng = num(v.lng);
  return {
    method: v.method as MobileDeliveryMethod,
    phone: text(v.phone),
    lat: lat !== null && lng !== null ? lat : null,
    lng: lat !== null && lng !== null ? lng : null,
    street: text(v.street),
    area: text(v.area),
    region: text(v.region),
    landmark: text(v.landmark),
    zoneId: text(v.zoneId),
    pickupStationId: text(v.pickupStationId),
    pickupAtShop: v.pickupAtShop === true,
    savedAt: typeof v.savedAt === "number" ? v.savedAt : 0,
  };
}

export function readSavedMobileDelivery(userId?: string | null): SavedMobileDelivery | null {
  const key = savedKey(userId);
  if (!key || typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return sanitizeSavedMobileDelivery(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeSavedMobileDelivery(userId: string | null | undefined, value: SavedMobileDelivery) {
  const key = savedKey(userId);
  if (!key || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be full or blocked; the details still apply to this checkout.
  }
}

/** Wording shared by every phone screen so names and promises match end to end. */
export const DELIVERY_COPY = {
  third_party: {
    title: "Delivery in Accra & nearby",
    short: "Delivery in Accra & nearby · Yango or Bolt rider",
    sub: "The shop books a Yango or Bolt motorbike rider (or similar). Your items are paid here; you pay the rider for delivery when they arrive.",
    shopLine: "Delivery: booked by this shop · pay the rider when they arrive",
    summaryValue: "Pay the rider",
    summarySub: "Paid to the Yango or Bolt rider when they arrive",
    after: "Each shop books a Yango or Bolt rider for its parcel. You pay the rider for delivery when they arrive.",
    onTheWay: "A Yango or Bolt rider brings it to you",
  },
  bus: {
    title: "Bus to other regions",
    short: "Bus to other regions",
    sub: "For Ashanti, Northern, Volta and other regions. The shop books the bus and contacts you. You pay the bus fee before it's sent, then collect your parcel at the station.",
    shopLine: "Delivery: the shop books the bus and contacts you",
    summaryValue: "Pay the bus",
    summarySub: "Paid to the bus before your parcel is sent",
    after: "Each shop books the bus for its parcel and contacts you. You pay the bus fee before it's sent, then collect it at the station.",
    onTheWay: "On the bus to your station",
  },
  pickup: {
    title: "Pick up at the shop",
    short: "Pick up at the shop",
    sub: "Collect it yourself from the shop. Handy if you live close by.",
    shopLine: "Collect at the shop",
    summaryValue: "Free",
    summarySub: "",
    after: "Each shop will let you know when your order is ready to collect.",
    onTheWay: "The shop lets you know it's ready",
  },
  rider: {
    title: "Rider delivery",
    short: "Rider delivery · KiyuMart rider",
    sub: "A KiyuMart rider brings each shop's parcel to you.",
    shopLine: "Delivery: a KiyuMart rider brings this parcel",
    summaryValue: "",
    summarySub: "",
    after: "A KiyuMart rider brings each shop's parcel to you.",
    onTheWay: "A KiyuMart rider brings it to you",
  },
} as const;
