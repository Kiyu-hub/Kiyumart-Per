import { decryptField } from "./utils/sensitiveEncrypt";

/**
 * One place that decides which Paystack key pair the server uses.
 *
 * The secret key saved in Settings is stored encrypted. Every Paystack call
 * (checkout, seller subaccounts, payouts) must use the same decrypted key, or
 * Paystack rejects the call, and subaccounts made with one key can't be used
 * in a split made with another.
 */

function isMasked(value: string): boolean {
  if (!value) return false;
  return /^[•●◦∙·*\-_\sxX]{4,}$/.test(value) || value.includes("â€¢");
}

export function isUsableSecretKey(value?: string | null): boolean {
  const v = String(value || "").trim();
  return !!v && !isMasked(v) && /^sk_(test|live)_/i.test(v);
}

export function isUsablePublicKey(value?: string | null): boolean {
  const v = String(value || "").trim();
  return !!v && !isMasked(v) && /^pk_(test|live)_/i.test(v);
}

export function paystackKeyMode(value?: string | null): "test" | "live" | null {
  const v = String(value || "").trim().toLowerCase();
  if (/^sk_test_|^pk_test_/.test(v)) return "test";
  if (/^sk_live_|^pk_live_/.test(v)) return "live";
  return null;
}

type Source = "settings" | "env" | "missing";

export function resolvePaystackKeys(
  settings: { paystackSecretKey?: string | null; paystackPublicKey?: string | null } | null | undefined,
): { secretKey: string; publicKey: string; secretSource: Source; publicSource: Source } {
  let configuredSecret = String(settings?.paystackSecretKey || "").trim();
  try {
    configuredSecret = decryptField(configuredSecret);
  } catch {
    configuredSecret = "";
  }
  const configuredPublic = String(settings?.paystackPublicKey || "").trim();
  const envSecret = String(process.env.PAYSTACK_SECRET_KEY || "").trim();
  const envPublic = String(process.env.PAYSTACK_PUBLIC_KEY || "").trim();

  const pairs: Array<{ secretKey: string; publicKey: string; secretSource: Source; publicSource: Source }> = [
    { secretKey: configuredSecret, publicKey: configuredPublic, secretSource: "settings", publicSource: "settings" },
    { secretKey: envSecret, publicKey: envPublic, secretSource: "env", publicSource: "env" },
    { secretKey: configuredSecret, publicKey: envPublic, secretSource: "settings", publicSource: "env" },
    { secretKey: envSecret, publicKey: configuredPublic, secretSource: "env", publicSource: "settings" },
  ];
  for (const p of pairs) {
    if (isUsableSecretKey(p.secretKey) && isUsablePublicKey(p.publicKey) && paystackKeyMode(p.secretKey) === paystackKeyMode(p.publicKey)) {
      return p;
    }
  }
  return { secretKey: "", publicKey: "", secretSource: "missing", publicSource: "missing" };
}

/** The decrypted secret key every server-side Paystack call should use. */
export function resolvePaystackSecret(settings: any): string {
  const pair = resolvePaystackKeys(settings);
  if (pair.secretKey) return pair.secretKey;
  // No matching public key: still return a usable secret so payouts can run.
  let configured = String(settings?.paystackSecretKey || "").trim();
  try {
    configured = decryptField(configured);
  } catch {
    configured = "";
  }
  if (isUsableSecretKey(configured)) return configured;
  const env = String(process.env.PAYSTACK_SECRET_KEY || "").trim();
  return isUsableSecretKey(env) ? env : "";
}
