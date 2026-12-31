import test from "node:test";
import assert from "node:assert/strict";
import { canAccessGroupRole } from "../services/groupChatAccess";

test("sellers can use the seller community while its role page is enabled", () => {
  assert.equal(canAccessGroupRole("seller", "sellers"), true);
  assert.equal(canAccessGroupRole("admin", "sellers"), true);
  assert.equal(canAccessGroupRole("super_admin", "sellers"), true);
  assert.equal(canAccessGroupRole("agent", "sellers"), true);
  assert.equal(canAccessGroupRole("pickup_agent", "sellers"), true);
  assert.equal(canAccessGroupRole("seller", "staff"), false);
});

test("disabling the seller chat page blocks sellers but preserves staff access", () => {
  assert.equal(canAccessGroupRole("seller", "sellers", false), false);
  assert.equal(canAccessGroupRole("admin", "sellers", false), true);
  assert.equal(canAccessGroupRole("super_admin", "sellers", false), true);
});

test("unapproved roles cannot access the seller community", () => {
  assert.equal(canAccessGroupRole("buyer", "sellers"), false);
  assert.equal(canAccessGroupRole("rider", "sellers"), false);
});
