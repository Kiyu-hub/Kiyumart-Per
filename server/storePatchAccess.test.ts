import assert from "node:assert/strict";
import test from "node:test";
import { getStorePatchAccessError } from "./storePatchAccess";

test("sellers cannot reactivate or reassign their store", () => {
  assert.equal(getStorePatchAccessError("seller", { isActive: true })?.status, 403);
  assert.equal(getStorePatchAccessError("seller", { isApproved: true })?.status, 403);
  assert.equal(getStorePatchAccessError("seller", { primarySellerId: "other" })?.status, 403);
  assert.equal(getStorePatchAccessError("seller", { name: "My store" }), null);
});

test("store archival cannot be changed through the general update route", () => {
  assert.equal(
    getStorePatchAccessError("super_admin", { deletedAt: null })?.status,
    400,
  );
  assert.equal(getStorePatchAccessError("admin", { isActive: false }), null);
});
