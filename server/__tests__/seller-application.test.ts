// Phone "Become a seller" flow (approved 29 Nov 2026): extras parsing, business
// days, cover position, and the store-type rules for what a shop sells.
import {
  formatBusinessDays, normalizeBusinessDays, normalizeCoverPosition, parseSellerApplicationExtras,
  CLOTHING_PRODUCT_GROUPS, BEAUTY_PRODUCT_TYPES,
} from "../../shared/sellerApplication";
import { getStoreTypeSchema, STORE_TYPE_CONFIG } from "../../shared/storeTypes";
import { toPublicStore } from "../publicStore";

let failures = 0;
const check = (ok: boolean, msg: string) => { if (ok) console.log(`  ✓ ${msg}`); else { failures++; console.error(`  ✗ ${msg}`); } };

console.log("business days");
check(formatBusinessDays(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]) === "Mon – Sat", "Mon–Sat run");
check(formatBusinessDays(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) === "Every day", "every day");
check(formatBusinessDays(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri"]) === "Mon – Fri, Sun", "order normalised, Sunday separate");
check(formatBusinessDays(["Sat", "Sun"]) === "Sat, Sun", "two days");
check(formatBusinessDays([]) === "", "no days → empty");
check(normalizeBusinessDays(["Fri", "Mon", "Funday", "Mon"]).join(",") === "Mon,Fri", "unknown and duplicate days dropped");

console.log("cover position");
check(normalizeCoverPosition("50% 30%") === "50% 30%", "valid position kept");
check(normalizeCoverPosition("150% -2%") === undefined, "negative values rejected");
check(normalizeCoverPosition("120% 30%") === "100% 30%", "clamped to 100");
check(normalizeCoverPosition("url(x)") === undefined, "non-position rejected");

console.log("application extras");
const extras = parseSellerApplicationExtras({
  whatsappNumber: " 0241234567 ", backupPhone: "", preferredContact: "WhatsApp",
  shopLogo: "https://x/logo.png", tagline: "Modest wear, made in Accra",
  businessDays: ["Sat", "Mon"], coverPosition: "40% 20%", extra: "ignored",
});
check(extras.whatsappNumber === "0241234567", "WhatsApp trimmed");
check(!("backupPhone" in extras), "empty backup dropped");
check(extras.businessDays?.join(",") === "Mon,Sat", "days ordered");
check(extras.coverPosition === "40% 20%", "position kept");
check(!("extra" in (extras as any)), "unknown keys dropped");
let threw = false;
try { parseSellerApplicationExtras({ tagline: "x".repeat(61) }); } catch { threw = true; }
check(threw, "tagline over 60 characters rejected");
threw = false;
try { parseSellerApplicationExtras({ preferredContact: "Pigeon" }); } catch { threw = true; }
check(threw, "unknown contact method rejected");

console.log("what a shop sells");
const clothing = getStoreTypeSchema("clothing");
check(clothing.safeParse({ genderCategory: ["Women", "Men", "Kids"], productGroups: ["Shoes", "Jewellery & watches"] }).success, "several 'sell for' choices allowed, no sizes or colours needed");
check(clothing.safeParse({ genderCategory: "Women" }).success, "older single 'sell for' value still valid");
check(!clothing.safeParse({ genderCategory: [] }).success, "'sell for' still required");
const groupsField = STORE_TYPE_CONFIG.clothing.productFields.find((f) => f.name === "productGroups");
check(!!groupsField && groupsField.options?.length === CLOTHING_PRODUCT_GROUPS.length, "clothing lists the product groups");
check(CLOTHING_PRODUCT_GROUPS.includes("Jewellery & watches" as any), "watches sit under Clothing & Fashion");
const beauty = getStoreTypeSchema("beauty_cosmetics");
check(beauty.safeParse({ productTypes: ["Skincare"] }).success, "beauty needs only product types");
const beautyOpts = STORE_TYPE_CONFIG.beauty_cosmetics.productFields.find((f) => f.name === "productTypes")?.options || [];
check(BEAUTY_PRODUCT_TYPES.every((t) => beautyOpts.includes(t)), "beauty choices match the store type options");

console.log("public store");
const pub = toPublicStore({ id: "s1", name: "Shop", businessDays: ["Mon"], brandingConfig: { coverPosition: "50% 20%" }, whatsappNumber: "0241234567" }) as any;
check(Array.isArray(pub.businessDays), "business days are public");
check(pub.brandingConfig?.coverPosition === "50% 20%", "cover position is public");
check(!("whatsappNumber" in pub), "WhatsApp stays private");

if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log("\nAll seller application checks passed");
