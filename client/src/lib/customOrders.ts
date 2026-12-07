/** "Place a custom order" (6 Dec 2026): shared types and plain wording. */
export type CustomOrderInfo = {
  enabled: boolean;
  storeId?: string;
  storeName?: string;
  storeLogo?: string | null;
  pieces?: string[];
  measurements?: string[];
  minDays?: number | null;
  maxDays?: number | null;
  startingPrice?: number | null;
  note?: string | null;
};

export type CustomOrder = {
  id: string;
  referenceCode: string;
  status: "sent" | "needs_details" | "quoted" | "paid" | "declined" | "cancelled" | "expired";
  piece: string;
  forWhom?: string | null;
  occasion?: string | null;
  description: string;
  fabric?: string | null;
  colour?: string | null;
  photos: string[];
  usualSize?: string | null;
  unit?: string | null;
  measurements: Record<string, string>;
  helpMeasuring?: boolean | null;
  fitNotes?: string | null;
  neededBy?: string | null;
  deliveryAddress?: string | null;
  deliveryCity?: string | null;
  deliveryPhone?: string | null;
  quotePrice?: string | null;
  quoteDeliveryFee?: string | null;
  quoteReadyBy?: string | null;
  quoteNote?: string | null;
  quotedAt?: string | null;
  quoteExpiresAt?: string | null;
  detailsItems?: string[] | null;
  detailsMessage?: string | null;
  declineReason?: string | null;
  orderId?: string | null;
  createdAt: string;
  updatedAt: string;
  store?: { id: string; name: string; logo?: string | null } | null;
  buyerName?: string;
  deliveryArea?: string | null;
  measurementNames?: string[];
};

type Tone = "act" | "ok" | "wait" | "no";
const BUYER: Record<CustomOrder["status"], [string, Tone]> = {
  sent: ["Waiting for the shop", "wait"],
  needs_details: ["Add details", "act"],
  quoted: ["Price ready", "act"],
  paid: ["Paid · being made", "ok"],
  declined: ["Shop can't make it", "no"],
  cancelled: ["Closed", "no"],
  expired: ["Closed (no reply in time)", "no"],
};
const SELLER: Record<CustomOrder["status"], [string, Tone]> = {
  sent: ["Send a price", "act"],
  needs_details: ["Waiting for details", "wait"],
  quoted: ["Price sent", "wait"],
  paid: ["Paid · make it", "ok"],
  declined: ["You said no", "no"],
  cancelled: ["Buyer said no thanks", "no"],
  expired: ["Closed", "no"],
};
export const TONE_CLASS: Record<Tone, string> = {
  act: "text-primary",
  ok: "text-green-600 dark:text-green-400",
  wait: "text-amber-600 dark:text-amber-400",
  no: "text-muted-foreground",
};
export const buyerStatus = (s: CustomOrder["status"]) => BUYER[s] || BUYER.sent;
export const sellerStatus = (s: CustomOrder["status"]) => SELLER[s] || SELLER.sent;

export const ghs = (n: unknown) => `GH₵${Number(n || 0).toFixed(2)}`;
export const niceDate = (d?: string | null) => {
  if (!d) return "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00`) : new Date(d);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
};
export const makingTime = (info: Pick<CustomOrderInfo, "minDays" | "maxDays">) => {
  const { minDays, maxDays } = info;
  if (minDays && maxDays && maxDays !== minDays) return `Usually ${minDays} to ${maxDays} days`;
  if (minDays || maxDays) return `Usually ${minDays || maxDays} days`;
  return "";
};
