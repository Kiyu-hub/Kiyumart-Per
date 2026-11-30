import assert from "node:assert/strict";

process.env.SETTINGS_ENCRYPTION_KEY = "test-encryption-key-that-is-long-enough-123456";
delete process.env.PAYSTACK_SECRET_KEY;
delete process.env.PAYSTACK_PUBLIC_KEY;

const { encryptField } = await import("../utils/sensitiveEncrypt");
const { resolvePaystackKeys, resolvePaystackSecret } = await import("../paystackKeys");

const secret = "sk_test_abc123";
const encrypted = encryptField(secret);
assert.notEqual(encrypted, secret, "settings secret is stored encrypted");

// Encrypted secret from Settings is decrypted before use.
const pair = resolvePaystackKeys({ paystackSecretKey: encrypted, paystackPublicKey: "pk_test_xyz" });
assert.equal(pair.secretKey, secret);
assert.equal(pair.secretSource, "settings");
assert.equal(resolvePaystackSecret({ paystackSecretKey: encrypted, paystackPublicKey: "pk_test_xyz" }), secret);
console.log("  ✓ encrypted Settings key is decrypted for Paystack calls");

// Mismatched modes fall back to the environment pair.
process.env.PAYSTACK_SECRET_KEY = "sk_live_env";
process.env.PAYSTACK_PUBLIC_KEY = "pk_live_env";
const mixed = resolvePaystackKeys({ paystackSecretKey: encryptField("sk_test_s"), paystackPublicKey: "pk_live_p" });
assert.equal(mixed.secretKey, "sk_live_env");
console.log("  ✓ test/live mismatch uses the matching environment pair");

// Masked or empty values are never used.
delete process.env.PAYSTACK_SECRET_KEY;
delete process.env.PAYSTACK_PUBLIC_KEY;
assert.equal(resolvePaystackSecret({ paystackSecretKey: "••••••••", paystackPublicKey: "" }), "");
console.log("  ✓ masked keys are ignored");

console.log("All Paystack key checks passed");
