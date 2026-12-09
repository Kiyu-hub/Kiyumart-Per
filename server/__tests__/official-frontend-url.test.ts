import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPaymentCallbackUrl,
  getFrontendUrlSync,
  isBackendLikeUrl,
  officialFrontendUrl,
  OFFICIAL_FRONTEND_URL,
} from "../frontendUrlResolver";

test("kiyumart.com is the official front-end address", () => {
  assert.equal(OFFICIAL_FRONTEND_URL, "https://kiyumart.com");
});

test("retired Netlify and www addresses become https://kiyumart.com", () => {
  for (const old of ["https://kiyumartofficial.netlify.app", "https://kiyumart1.netlify.app/", "https://kiyumart.netlify.app", "https://www.kiyumart.com"]) {
    assert.equal(officialFrontendUrl(old), "https://kiyumart.com");
  }
});

test("other addresses are kept (trailing slash removed)", () => {
  assert.equal(officialFrontendUrl("https://kiyumart.com/"), "https://kiyumart.com");
  assert.equal(officialFrontendUrl("http://localhost:5173"), "http://localhost:5173");
});

test("payment callback uses the public frontend and its verify route", () => {
  assert.equal(buildPaymentCallbackUrl("https://kiyumart.com/"), "https://kiyumart.com/payment/verify");
});

test("Render API host is not accepted as a payment callback frontend", () => {
  assert.equal(isBackendLikeUrl("https://kiyumart-api.onrender.com"), true);
  assert.throws(() => buildPaymentCallbackUrl("https://kiyumart-api.onrender.com"));
  assert.notEqual(getFrontendUrlSync("https://kiyumart-api.onrender.com"), "https://kiyumart-api.onrender.com");
  assert.equal(isBackendLikeUrl("https://kiyumart.com"), false);
});
