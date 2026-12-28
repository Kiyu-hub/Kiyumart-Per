export function isValidWholesaleQuantity(value: unknown, minimum: number): boolean {
  const quantity = typeof value === "number" || typeof value === "string" ? Number(value) : NaN;
  return Number.isSafeInteger(quantity) && quantity >= minimum && quantity <= 10000;
}

export function parseWholesaleMoney(value: unknown): number | null {
  const raw = String(value ?? "").trim();
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(raw)) return null;
  const amount = Number(raw);
  return Number.isFinite(amount) ? amount : null;
}

export function effectiveWholesaleQuoteStatus(request: any, paid: boolean, now = Date.now(), hasActiveOrder = Boolean(request.orderId)): string {
  if (paid || request.status === "paid") return "paid";
  if (request.status === "quoted" && !hasActiveOrder && request.quoteExpiresAt && new Date(request.quoteExpiresAt).getTime() <= now) {
    return "expired";
  }
  return request.status;
}
