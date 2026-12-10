import { createHmac, timingSafeEqual } from "node:crypto";

const GUEST_MOMO_ACCESS_TTL_MS = 30 * 60 * 1000;

function getSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is required for guest payment access");
  return secret;
}

function signature(orderId: string, reference: string, expiresAt: number) {
  return createHmac("sha256", getSecret())
    .update(`guest-momo:v1:${orderId}:${reference}:${expiresAt}`)
    .digest();
}

export function createGuestMomoAccess(orderId: string, reference: string, now = Date.now()) {
  const expiresAt = now + GUEST_MOMO_ACCESS_TTL_MS;
  const digest = signature(orderId, reference, expiresAt).toString("hex");
  return { token: `v1.${expiresAt}.${digest}`, expiresAt };
}

export function verifyGuestMomoAccess(
  orderId: string,
  reference: string,
  token: string,
  now = Date.now(),
) {
  const [version, expiresAtValue, digestValue, extra] = String(token || "").split(".");
  if (version !== "v1" || extra !== undefined || !/^\d+$/.test(expiresAtValue || "")) return false;
  if (!/^[a-f0-9]{64}$/i.test(digestValue || "")) return false;

  const expiresAt = Number(expiresAtValue);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now || expiresAt > now + GUEST_MOMO_ACCESS_TTL_MS) return false;

  const expected = signature(orderId, reference, expiresAt);
  const received = Buffer.from(digestValue, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}
