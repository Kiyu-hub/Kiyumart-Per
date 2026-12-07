/**
 * "Place a custom order" rules (6 Dec 2026). Modelled on Haraka's booking:
 * the buyer sends details, the shop replies with a price, the buyer pays on
 * KiyuMart and it becomes a normal order. The shop types its own pieces and
 * measurements; buyers only ever see and pick from those.
 */
import type { CustomOrderSettings } from "@shared/schema";

export const REQUEST_OPEN_DAYS = 3; // unanswered requests close after this
export const QUOTE_HOLD_DAYS = 3; // a price is held this long
const MAX_ITEMS = 30;
const MAX_LABEL = 40;

const cleanLabel = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_LABEL);
const uniqueLabels = (list: unknown) => {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of Array.isArray(list) ? list : []) {
    const label = cleanLabel(raw);
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    out.push(label);
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
};
const wholeNumber = (v: unknown, max: number) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 && n <= max ? n : null;
};

/** Phone numbers, emails and web links are taken out of free text so deals stay on KiyuMart. */
export function stripContactDetails(text: unknown, max = 1000): string {
  return String(text ?? "")
    .replace(/https?:\/\/\S+|www\.\S+/gi, "[link removed]")
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, "[email removed]")
    .replace(/(?:\+?\d[\s().-]*){9,}/g, "[number removed]")
    .replace(/\b(whats\s?app|telegram|call me|text me)\b/gi, "[removed]")
    .trim()
    .slice(0, max);
}

export function normalizeSettings(input: any): CustomOrderSettings {
  const minDays = wholeNumber(input?.minDays, 365);
  let maxDays = wholeNumber(input?.maxDays, 365);
  if (minDays !== null && maxDays !== null && maxDays < minDays) maxDays = minDays;
  const price = Number(input?.startingPrice);
  return {
    enabled: input?.enabled === true,
    pieces: uniqueLabels(input?.pieces),
    measurements: uniqueLabels(input?.measurements),
    minDays,
    maxDays,
    startingPrice: Number.isFinite(price) && price > 0 ? Math.round(price * 100) / 100 : null,
    note: stripContactDetails(input?.note, 300) || null,
  };
}

/** What buyers may see. Only when the shop has turned it on and listed at least one piece. */
export function publicSettings(settings: CustomOrderSettings | null | undefined) {
  const s = settings ? normalizeSettings(settings) : null;
  if (!s || !s.enabled || s.pieces.length === 0) return { enabled: false as const };
  return { ...s, enabled: true as const };
}

export type RequestInput = {
  piece: string; forWhom?: string; occasion?: string; description: string; fabric?: string; colour?: string;
  photos: string[]; usualSize?: string; unit?: string; measurements: Record<string, string>;
  helpMeasuring?: boolean; fitNotes?: string; neededBy?: string;
  deliveryAddress?: string; deliveryCity?: string; deliveryPhone?: string;
};

const isSafeImageUrl = (u: unknown) => {
  try { const url = new URL(String(u)); return url.protocol === "https:" && url.hostname.length > 0; } catch { return false; }
};

/** Checks a buyer's request against the shop's own lists. Returns an error message or the clean input. */
export function validateRequest(body: any, settings: CustomOrderSettings): { error: string } | { value: RequestInput } {
  const s = normalizeSettings(settings);
  if (!s.enabled || s.pieces.length === 0) return { error: "This shop isn't taking custom orders right now." };
  const piece = s.pieces.find((p) => p.toLowerCase() === cleanLabel(body?.piece).toLowerCase());
  if (!piece) return { error: "Choose one of the pieces this shop makes." };
  const description = stripContactDetails(body?.description, 1000);
  if (description.length < 5) return { error: "Describe the piece you'd like made." };
  const photos = (Array.isArray(body?.photos) ? body.photos : []).filter(isSafeImageUrl).slice(0, 5).map(String);
  if (photos.length === 0) return { error: "Add at least one photo of the style you want." };

  const unit = body?.unit === "cm" ? "cm" : "in";
  const measurements: Record<string, string> = {};
  const given = body?.measurements && typeof body.measurements === "object" ? body.measurements : {};
  for (const name of s.measurements) {
    const raw = String(given[name] ?? "").trim();
    if (!raw) continue;
    const n = Number(raw.replace(",", "."));
    if (!Number.isFinite(n) || n <= 0 || n > (unit === "cm" ? 300 : 120)) return { error: `Check the ${name} measurement.` };
    measurements[name] = String(Math.round(n * 10) / 10);
  }
  const helpMeasuring = body?.helpMeasuring === true;
  if (!helpMeasuring && s.measurements.length > 0 && Object.keys(measurements).length === 0 && !cleanLabel(body?.usualSize)) {
    return { error: "Add your size or measurements, or tick that you need help measuring." };
  }
  const neededBy = String(body?.neededBy ?? "").trim();
  if (neededBy && !/^\d{4}-\d{2}-\d{2}$/.test(neededBy)) return { error: "Choose the date you need it by." };
  const phone = String(body?.deliveryPhone ?? "").replace(/[^\d+]/g, "");
  if (!String(body?.deliveryAddress ?? "").trim()) return { error: "Add where it should be delivered." };
  if (phone.replace(/\D/g, "").length < 9) return { error: "Add a phone number for delivery." };

  return {
    value: {
      piece,
      forWhom: cleanLabel(body?.forWhom) || undefined,
      occasion: cleanLabel(body?.occasion) || undefined,
      description,
      fabric: body?.fabric === "buyer" ? "buyer" : "shop",
      colour: cleanLabel(body?.colour) || undefined,
      photos,
      usualSize: cleanLabel(body?.usualSize) || undefined,
      unit,
      measurements,
      helpMeasuring,
      fitNotes: stripContactDetails(body?.fitNotes, 500) || undefined,
      neededBy: neededBy || undefined,
      deliveryAddress: String(body.deliveryAddress).trim().slice(0, 300),
      deliveryCity: cleanLabel(body?.deliveryCity) || undefined,
      deliveryPhone: phone.slice(0, 20),
    },
  };
}

export function validateQuote(body: any): { error: string } | { value: { price: number; deliveryFee: number; readyBy: string; note: string | null } } {
  const price = Math.round(Number(body?.price) * 100) / 100;
  if (!Number.isFinite(price) || price < 1 || price > 1_000_000) return { error: "Enter the price for this piece." };
  const fee = body?.deliveryFee === undefined || body?.deliveryFee === "" ? 0 : Math.round(Number(body.deliveryFee) * 100) / 100;
  if (!Number.isFinite(fee) || fee < 0 || fee > 10_000) return { error: "Check the delivery fee." };
  const readyBy = String(body?.readyBy ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(readyBy)) return { error: "Choose when it will be ready." };
  return { value: { price, deliveryFee: fee, readyBy, note: stripContactDetails(body?.note, 500) || null } };
}

export function makeReferenceCode(random: () => number = Math.random) {
  return `CO-${String(Math.floor(10000 + random() * 90000))}`;
}

/** Status shown to people, with time-outs applied (nothing is written). */
export function effectiveStatus(r: { status: string; createdAt?: Date | string | null; updatedAt?: Date | string | null; quoteExpiresAt?: Date | string | null }, orderPaid = false, now = Date.now()): string {
  if (orderPaid) return "paid";
  const t = (d: any) => (d ? new Date(d).getTime() : 0);
  if ((r.status === "sent" || r.status === "needs_details") && t(r.updatedAt || r.createdAt) + REQUEST_OPEN_DAYS * 86400000 < now) return "expired";
  if (r.status === "quoted" && r.quoteExpiresAt && t(r.quoteExpiresAt) < now) return "expired";
  return r.status;
}

/** Fee the buyer pays on top, same formula as checkout (passes Paystack's fee on). */
export function processingFeeFor(amount: number, percent: number) {
  const rate = Number.isFinite(percent) && percent > 0 && percent < 100 ? percent / 100 : 0;
  return amount > 0 && rate > 0 ? Math.ceil((amount * rate / (1 - rate)) * 100 - 1e-6) / 100 : 0;
}

/** First name and initial only: the shop sees the buyer's full details only after payment. */
export function shortName(name: unknown) {
  const parts = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Buyer";
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}
