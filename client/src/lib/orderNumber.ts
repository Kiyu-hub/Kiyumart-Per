/**
 * The one way an order number is shown on KiyuMart — desktop and phone, buyer,
 * seller and admin — so the same order never appears with two different numbers
 * (owner, 6 Dec 2026). Same rule the desktop Orders page used:
 * ORD-<timestamp>-<4 characters>, upper case.
 */
export function displayOrderNumber(order: { orderNumber?: string | null; id?: string | null } | null | undefined): string {
  const raw = String(order?.orderNumber || "").replace(/^#/, "").trim();
  const idToken = String(order?.id || "").replace(/-/g, "").slice(0, 4).toUpperCase() || "XXXX";
  const upper = raw.toUpperCase();
  const m = upper.match(/^ORD-(\d{10,17})(?:-([A-Z0-9]+))?$/);
  if (m) {
    const suffix = (m[2] || idToken).replace(/[^A-Z0-9]/g, "").slice(0, 4) || idToken;
    return `ORD-${m[1]}-${suffix}`;
  }
  if (upper.length > 0) return upper;
  return `ORD-${String(order?.id || "").replace(/-/g, "").slice(0, 12).toUpperCase()}`;
}
