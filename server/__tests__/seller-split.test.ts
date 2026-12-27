// Paystack split for seller payouts (owner decision, 29 Nov 2026): every shop's
// share goes to its Mobile Money subaccount, KiyuMart keeps commission + charges,
// and split-paid shares are never transferred a second time.
import {
  buildSellerSplitPlan, isPaystackSubaccountCode, sellerShareKobo,
  splitOrderIdsFromMetadata, splitOrderIdsFromTransaction,
} from "../sellerSplit";

let failures = 0;
const check = (ok: boolean, msg: string) => { if (ok) console.log(`  ✓ ${msg}`); else { failures++; console.error(`  ✗ ${msg}`); } };

console.log("seller share");
check(sellerShareKobo({ id: "a", subtotal: "720.00", couponDiscount: "0" }, 3) === 69840, "GH₵720 at 3% → GH₵698.40 to the seller");
check(sellerShareKobo({ id: "b", subtotal: "700", couponDiscount: "50" }, 3) === 63050, "coupon comes off that shop only: (700 − 50) × 97%");
check(sellerShareKobo({ id: "c", subtotal: "100", couponDiscount: "0" }, 0) === 10000, "0% commission → seller gets everything");
check(sellerShareKobo({ id: "d", subtotal: "50", couponDiscount: "80" }, 3) === 0, "coupon bigger than items never goes negative");

console.log("per-store commission settings");
const mixedCommissionPlan = buildSellerSplitPlan({
  orders: [
    { id: "commissioned", storeId: "commissioned-store", subtotal: "100" },
    { id: "commission-free", storeId: "commission-free-store", subtotal: "100" },
    { id: "snapshotted", storeId: "commission-free-store", subtotal: "100", commissionRate: "3" },
  ],
  storesById: {
    "commissioned-store": { id: "commissioned-store", paystackSubaccountId: "ACCT_one" },
    "commission-free-store": { id: "commission-free-store", paystackSubaccountId: "ACCT_two", commissionEnabled: false },
  },
  commissionRatePercent: 3,
  totalKobo: 30000,
});
check(mixedCommissionPlan.sellerShareKobo.commissioned === 9700, "enabled store keeps the platform commission");
check(mixedCommissionPlan.sellerShareKobo["commission-free"] === 10000, "commission-free store receives the full merchandise amount");
check(mixedCommissionPlan.sellerShareKobo.snapshotted === 9700, "an order's saved rate survives later store setting changes");

console.log("10-shop checkout (the worked example)");
const shops: Array<[string, number, number]> = [
  ["Amira", 720, 0], ["UrbanKente", 700, 50], ["EfuaGlow", 320, 0], ["KumasiSneakers", 665, 0], ["OsuDenim", 980, 0],
  ["BeadGold", 195, 0], ["LittleRoyals", 410, 0], ["WatchHouse", 960, 0], ["ScentGhana", 510, 0], ["SmockHub", 580, 0],
];
const orders = shops.map(([name, sub, coupon]) => ({ id: `o-${name}`, storeId: `s-${name}`, subtotal: sub.toFixed(2), couponDiscount: coupon.toFixed(2) }));
const storesById: Record<string, any> = Object.fromEntries(shops.map(([name]) => [`s-${name}`, { id: `s-${name}`, paystackSubaccountId: `ACCT_${name}` }]));
const base = shops.reduce((s, [, sub, c]) => s + sub - c, 0);          // 5,990
const charge = Math.round((base * 0.0195 / (1 - 0.0195)) * 100) / 100; // 119.13
const totalKobo = Math.round((base + charge) * 100);                    // 610913
const plan = buildSellerSplitPlan({ orders, storesById, commissionRatePercent: 3, totalKobo });
const sellersKobo = plan.split!.subaccounts.reduce((s, x) => s + x.share, 0);
check(plan.split?.type === "flat" && plan.split.bearer_type === "account", "flat split, KiyuMart's main account bears Paystack's fee");
check(plan.split!.subaccounts.length === 10 && plan.splitOrderIds.length === 10, "all 10 shops are split-paid");
check(sellersKobo === 581030, `sellers get GH₵5,810.30 (got ${sellersKobo / 100})`);
const paystackFeeKobo = Math.round(totalKobo * 0.0195);
const kiyumartNet = plan.platformKeepsKobo - paystackFeeKobo;
check(plan.platformKeepsKobo === totalKobo - sellersKobo, "KiyuMart's main account keeps the rest");
check(kiyumartNet === 17970, `KiyuMart nets its 3% commission, GH₵179.70, after Paystack's fee (got ${kiyumartNet / 100})`);
check(kiyumartNet >= 0, "KiyuMart never loses on a sale");

console.log("shops without a payout account");
const partial = buildSellerSplitPlan({
  orders: orders.slice(0, 3),
  storesById: { ...storesById, "s-UrbanKente": { id: "s-UrbanKente", paystackSubaccountId: "mobile_mtn_0241234567" } },
  commissionRatePercent: 3, totalKobo: 200000,
});
check(partial.splitOrderIds.length === 2 && partial.unsplitOrderIds.includes("o-UrbanKente"), "a shop with no subaccount is left out of the split, buyer still pays");
const none = buildSellerSplitPlan({ orders: orders.slice(0, 1), storesById: {}, commissionRatePercent: 3, totalKobo: 70000 });
check(none.split === null && none.splitOrderIds.length === 0, "no subaccounts → no split sent");
const tooBig = buildSellerSplitPlan({ orders: orders.slice(0, 1), storesById, commissionRatePercent: 3, totalKobo: 100 });
check(tooBig.split === null, "shares larger than the payment are never sent (Paystack would reject them)");

console.log("double-payment guard");
check(isPaystackSubaccountCode("ACCT_6uujpqtzmnufzkw") && !isPaystackSubaccountCode("mobile_mtn_024"), "only real ACCT_ codes count");
check(splitOrderIdsFromMetadata({ splitOrderIds: ["o1", "o2"] }).has("o2"), "reads split orders from payment metadata");
check(splitOrderIdsFromMetadata(JSON.stringify({ splitOrderIds: ["o3"] })).has("o3"), "reads metadata sent back as text");
check(splitOrderIdsFromTransaction({ reference: "r", metadata: { splitOrderIds: ["o4"] } }).has("o4"), "reads the stored payment record");
check(splitOrderIdsFromTransaction({ source: "verify_fallback", raw: { metadata: { splitOrderIds: ["o5"] } } }).has("o5"), "reads the verify-fallback payment record");
check(splitOrderIdsFromTransaction({ metadata: {} }).size === 0, "no split recorded → empty");

if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log("\nAll seller split checks passed");
