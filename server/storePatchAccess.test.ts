import assert from "node:assert/strict";
import test from "node:test";
import { getStorePatchAccessError } from "./storePatchAccess";

test("sellers can update only profile, branding, and social links", () => {
  assert.equal(getStorePatchAccessError("seller", { isActive: true })?.status, 403);
  assert.equal(getStorePatchAccessError("seller", { isApproved: true })?.status, 403);
  assert.equal(getStorePatchAccessError("seller", { primarySellerId: "other" })?.status, 403);
  assert.equal(getStorePatchAccessError("seller", { payoutType: "mobile_money" })?.status, 403);
  assert.equal(getStorePatchAccessError("seller", { payoutDetails: { mobileNumber: "0551234567" } })?.status, 403);
  assert.equal(getStorePatchAccessError("seller", { isPayoutVerified: true })?.status, 403);
  assert.equal(getStorePatchAccessError("seller", { paystackSubaccountId: "ACCT_attacker" })?.status, 403);
  assert.equal(getStorePatchAccessError("seller", { name: "My store" }), null);
  assert.equal(getStorePatchAccessError("seller", { brandingConfig: { primaryColor: "#008577" } }), null);
  assert.equal(getStorePatchAccessError("seller", { socialLinks: { instagram: "shop" } }), null);
});

test("store archival cannot be changed through the general update route", () => {
  assert.equal(
    getStorePatchAccessError("super_admin", { deletedAt: null })?.status,
    400,
  );
  assert.equal(getStorePatchAccessError("admin", { isActive: false }), null);
});
