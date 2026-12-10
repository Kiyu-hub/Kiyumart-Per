import test from "node:test";
import assert from "node:assert/strict";
import { getCustomerFacingRoleLabel, getDashboardRoleLabel } from "./roleLabels";
import { isSellerPageOn, sellerPageIdForMenuItem } from "./sellerPages";

test("customer-facing labels identify support staff without exposing administrative roles", () => {
  for (const role of ["admin", "super_admin", "superadmin", "agent", "pickup_agent"]) {
    assert.equal(getCustomerFacingRoleLabel(role), "Support Staff");
  }
  assert.equal(getCustomerFacingRoleLabel("seller"), "Seller");
});

test("admin dashboard navigation uses the customer-safe staff label", () => {
  assert.equal(getDashboardRoleLabel("admin"), "Support Staff Dashboard");
  assert.equal(getDashboardRoleLabel("super_admin"), "Support Staff Dashboard");
});

test("disabled seller chat is hidden from seller navigation and routes", () => {
  const seller = { role: "seller", roleFeatures: { "sellerPages.seller-chat": false } };
  assert.equal(isSellerPageOn(seller, sellerPageIdForMenuItem("seller-chat")), false);
  assert.equal(isSellerPageOn({ role: "seller" }, sellerPageIdForMenuItem("seller-chat")), true);
});
