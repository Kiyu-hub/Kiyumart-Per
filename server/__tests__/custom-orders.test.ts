import test from "node:test";
import assert from "node:assert/strict";
import { normalizeSettings, publicSettings, validateRequest, validateQuote, stripContactDetails, effectiveStatus, processingFeeFor, shortName } from "../customOrders";

const shop = normalizeSettings({ enabled: true, pieces: ["Abaya", "abaya ", "Kaftan", ""], measurements: ["Bust", "Waist", "Hips"], minDays: 14, maxDays: 7, startingPrice: "350", note: "WhatsApp me on 0244123456" });
const good = { piece: "abaya", description: "Burgundy velvet abaya like the photo", photos: ["https://res.cloudinary.com/x/a.jpg"], measurements: { Bust: "36", Waist: "30", Neck: "14" }, unit: "in", deliveryAddress: "East Legon, Accra", deliveryPhone: "024 412 3456", neededBy: "2026-12-20" };

test("the shop's own lists are kept as typed, without duplicates or blanks", () => {
  assert.deepEqual(shop.pieces, ["Abaya", "Kaftan"]);
  assert.deepEqual(shop.measurements, ["Bust", "Waist", "Hips"]);
  assert.equal(shop.maxDays, 14);
  assert.equal(shop.startingPrice, 350);
  assert.ok(!/0244123456/.test(shop.note || ""));
});

test("buyers only see it when the shop turned it on and listed pieces", () => {
  assert.equal(publicSettings({ enabled: false, pieces: ["Abaya"], measurements: [] }).enabled, false);
  assert.equal(publicSettings({ enabled: true, pieces: [], measurements: [] }).enabled, false);
  assert.equal(publicSettings(shop).enabled, true);
});

test("a request must use the shop's pieces and only keeps the shop's measurements", () => {
  const r = validateRequest(good, shop) as any;
  assert.equal(r.value.piece, "Abaya");
  assert.deepEqual(r.value.measurements, { Bust: "36", Waist: "30" });
  assert.equal((validateRequest({ ...good, piece: "Suit" }, shop) as any).error, "Choose one of the pieces this shop makes.");
  assert.match((validateRequest({ ...good, photos: [] }, shop) as any).error, /photo/);
  assert.match((validateRequest({ ...good, photos: ["javascript:alert(1)"] }, shop) as any).error, /photo/);
  assert.match((validateRequest({ ...good, measurements: { Bust: "999" } }, shop) as any).error, /Bust/);
  assert.match((validateRequest({ ...good, measurements: {}, usualSize: "" }, shop) as any).error, /size/);
  assert.ok("value" in validateRequest({ ...good, measurements: {}, helpMeasuring: true }, shop));
  assert.match((validateRequest(good, { ...shop, enabled: false }) as any).error, /isn't taking/);
});

test("phone numbers, emails and links are removed from messages", () => {
  const t = stripContactDetails("Call me on +233 24 412 3456 or ama@x.com, see https://wa.me/233244 or www.site.com");
  assert.ok(!/412|ama@|wa\.me|site\.com/.test(t), t);
  assert.equal(stripContactDetails("Bust 36, waist 30, hips 40"), "Bust 36, waist 30, hips 40");
});

test("prices are checked", () => {
  assert.ok("value" in validateQuote({ price: "850", deliveryFee: "25", readyBy: "2026-12-18" }));
  assert.match((validateQuote({ price: "0", readyBy: "2026-12-18" }) as any).error, /price/);
  assert.match((validateQuote({ price: "10", readyBy: "soon" }) as any).error, /ready/);
});

test("time-outs: unanswered requests and old prices close", () => {
  const now = Date.parse("2026-12-10T00:00:00Z");
  assert.equal(effectiveStatus({ status: "sent", createdAt: "2026-12-01" }, false, now), "expired");
  assert.equal(effectiveStatus({ status: "sent", createdAt: "2026-12-09" }, false, now), "sent");
  assert.equal(effectiveStatus({ status: "quoted", quoteExpiresAt: "2026-12-09" }, false, now), "expired");
  assert.equal(effectiveStatus({ status: "quoted", quoteExpiresAt: "2026-12-09" }, true, now), "paid");
});

test("fees and names", () => {
  assert.equal(processingFeeFor(875, 1.95), 17.41);
  assert.equal(shortName("Abena Kyei Mensah"), "Abena M.");
  assert.equal(shortName(""), "Buyer");
});
