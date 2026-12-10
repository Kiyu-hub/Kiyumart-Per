import assert from "node:assert/strict";
import { createGuestMomoAccess, verifyGuestMomoAccess } from "../services/guestMomoAccess";

process.env.SESSION_SECRET = "guest-momo-access-test-secret";

const now = 1_800_000_000_000;
const access = createGuestMomoAccess("order-1", "km_momo_ref-1", now);

assert.equal(verifyGuestMomoAccess("order-1", "km_momo_ref-1", access.token, now + 1), true);
assert.equal(verifyGuestMomoAccess("order-2", "km_momo_ref-1", access.token, now + 1), false);
assert.equal(verifyGuestMomoAccess("order-1", "km_momo_ref-2", access.token, now + 1), false);
assert.equal(verifyGuestMomoAccess("order-1", "km_momo_ref-1", access.token, access.expiresAt), false);
assert.equal(verifyGuestMomoAccess("order-1", "km_momo_ref-1", `${access.token}x`, now + 1), false);

console.log("guest-momo-access.test passed");
