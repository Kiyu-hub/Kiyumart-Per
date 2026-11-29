/**
 * Seller application extras (phone "Become a seller" flow, approved 29 Nov 2026).
 *
 * Contact details (WhatsApp, backup number, preferred contact) are PRIVATE:
 * they live on `users.sellerApplication` and are only served to the applicant
 * and to admins. They are never copied to the public store record.
 *
 * Shop details (logo, tagline, business days, cover position) are copied to the
 * store when an admin approves the application.
 */
import { z } from "zod";

export const SELLS_FOR_OPTIONS = ["Women", "Men", "Unisex", "Kids"] as const;

export const CLOTHING_PRODUCT_GROUPS = [
  "Clothing",
  "Abayas & modest wear",
  "Kaftans & traditional wear",
  "Shoes",
  "Bags",
  "Jewellery & watches",
  "Hijabs & scarves",
  "Belts, hats & sunglasses",
  "Fabrics & tailoring",
  "Lingerie & swimwear",
  "Baby clothing",
] as const;

/** Same values as STORE_TYPE_CONFIG.beauty_cosmetics productTypes options. */
export const BEAUTY_PRODUCT_TYPES = [
  "Skincare",
  "Makeup",
  "Haircare",
  "Fragrances",
  "Nail Care",
  "Body Care",
  "Men's Grooming",
] as const;

export const WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];

export const PREFERRED_CONTACT_OPTIONS = ["Call", "WhatsApp", "Email"] as const;

export const TAGLINE_MAX = 60;
export const ABOUT_MAX = 300;

/** CSS object-position, e.g. "50% 30%". Both values are clamped to 0–100. */
export function normalizeCoverPosition(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const m = value.trim().match(/^(\d{1,3}(?:\.\d+)?)%\s+(\d{1,3}(?:\.\d+)?)%$/);
  if (!m) return undefined;
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  return `${clamp(Number(m[1]))}% ${clamp(Number(m[2]))}%`;
}

export function normalizeBusinessDays(value: unknown): WeekDay[] {
  if (!Array.isArray(value)) return [];
  const set = new Set(value.map((v) => String(v)));
  return WEEK_DAYS.filter((d) => set.has(d));
}

/** "Mon – Sat", "Mon – Fri, Sun", "Every day". Empty string for no days. */
export function formatBusinessDays(value: unknown): string {
  const days = normalizeBusinessDays(value);
  if (days.length === 0) return "";
  if (days.length === 7) return "Every day";
  const idx = days.map((d) => WEEK_DAYS.indexOf(d));
  const runs: string[] = [];
  let start = idx[0];
  let prev = idx[0];
  const push = () => {
    if (start === prev) runs.push(WEEK_DAYS[start]);
    else if (prev - start === 1) runs.push(`${WEEK_DAYS[start]}, ${WEEK_DAYS[prev]}`);
    else runs.push(`${WEEK_DAYS[start]} – ${WEEK_DAYS[prev]}`);
  };
  for (let i = 1; i < idx.length; i++) {
    if (idx[i] === prev + 1) prev = idx[i];
    else { push(); start = idx[i]; prev = idx[i]; }
  }
  push();
  return runs.join(", ");
}

const optionalText = (max: number) =>
  z.preprocess((v) => (typeof v === "string" ? v.trim() : v), z.string().max(max)).optional();

export const sellerApplicationExtrasSchema = z.object({
  whatsappNumber: optionalText(20),
  backupPhone: optionalText(20),
  preferredContact: z.enum(PREFERRED_CONTACT_OPTIONS).optional(),
  shopLogo: optionalText(1000),
  tagline: optionalText(TAGLINE_MAX),
  businessDays: z.array(z.enum(WEEK_DAYS)).optional(),
  coverPosition: z.string().optional(),
});

export type SellerApplicationExtras = {
  whatsappNumber?: string;
  backupPhone?: string;
  preferredContact?: (typeof PREFERRED_CONTACT_OPTIONS)[number];
  shopLogo?: string;
  tagline?: string;
  businessDays?: WeekDay[];
  coverPosition?: string;
};

/** Parses untrusted input. Throws a ZodError for wrong types or over-long text. */
export function parseSellerApplicationExtras(input: unknown): SellerApplicationExtras {
  const parsed = sellerApplicationExtrasSchema.parse(input ?? {});
  const out: SellerApplicationExtras = {};
  if (parsed.whatsappNumber) out.whatsappNumber = parsed.whatsappNumber;
  if (parsed.backupPhone) out.backupPhone = parsed.backupPhone;
  if (parsed.preferredContact) out.preferredContact = parsed.preferredContact;
  if (parsed.shopLogo) out.shopLogo = parsed.shopLogo;
  if (parsed.tagline) out.tagline = parsed.tagline;
  const days = normalizeBusinessDays(parsed.businessDays);
  if (days.length) out.businessDays = days;
  const pos = normalizeCoverPosition(parsed.coverPosition);
  if (pos) out.coverPosition = pos;
  return out;
}
