// KiyuMart local preview — mock API with SAMPLE data only (never production).
// Run: node tools/local-preview/mock-api.mjs [multivendor-store|multivendor-category|single]
//      npx vite --port 5173   (Vite proxies /api to :5000)
import { createRequire } from "module";
import path from "path";
import { fileURLToPath } from "url";
const require = createRequire(new URL("../../package.json", import.meta.url));
const express = require("express");

const here = path.dirname(fileURLToPath(import.meta.url));
const MODE = process.env.MOCK_MODE || process.argv[2] || "multivendor-category";
const isMultiVendor = MODE !== "single";
const shopDisplayMode = MODE === "multivendor-store" ? "by-store" : "by-category";
const img = (f) => `/api/mock-img/${encodeURIComponent(f)}`;
const now = new Date("2026-11-20T10:00:00Z").toISOString();

const stores = [
  { id: "st1", primarySellerId: "u1", name: "Amira Modest Wear", logo: img("Elegant_black_abaya_with_gold_embroidery_cc860cad.png"), banner: img("Islamic_fashion_hero_banner_6bb20763.png"), storeType: "clothing", businessType: "store", isActive: true, isApproved: true, verificationStatus: "approved", location: "Accra", sellerName: "Amira", averageRating: "4.8", totalOrders: 120, productCount: 5 },
  { id: "st2", primarySellerId: "u2", name: "Accra Hijab House", logo: img("hijab_scarf_collecti_7b95575d.jpg"), banner: img("Diverse_Islamic_fashion_banner_eb13714d.png"), storeType: "clothing", businessType: "store", isActive: true, isApproved: true, verificationStatus: "approved", location: "Kumasi", sellerName: "Fatima", averageRating: "4.6", totalOrders: 80, productCount: 3 },
  { id: "st3", primarySellerId: "u3", name: "Urban Kente Studio", logo: img("Leather_jacket_product_photo_999cea00.png"), banner: img("Fashion_hero_banner_lifestyle_000ccc89.png"), storeType: "clothing", businessType: "store", isActive: true, isApproved: true, verificationStatus: "approved", location: "Accra", sellerName: "Kojo", averageRating: "4.7", totalOrders: 64, productCount: 4 },
  { id: "st4", primarySellerId: "u4", name: "Luxe Accessories GH", logo: img("Designer_handbag_product_photo_d9f11f99.png"), banner: img("Fashion_hero_banner_lifestyle_000ccc89.png"), storeType: "clothing", businessType: "store", isActive: true, isApproved: true, verificationStatus: "approved", location: "Tema", sellerName: "Esi", averageRating: "4.5", totalOrders: 41, productCount: 2 },
];
const categories = [
  ["c1", "Abayas", "abayas", "cat-abayas.png"],
  ["c2", "Hijabs & Scarves", "hijabs", "cat-hijabs.png"],
  ["c3", "Evening Wear", "evening-wear", "cat-evening.png"],
  ["c4", "Footwear", "footwear", "cat-footwear.png"],
  ["c5", "Men's Fashion", "mens-fashion", "cat-men.png"],
  ["c6", "Accessories", "accessories", "cat-accessories.png"],
].map(([id, name, slug, f], i) => ({ id, name, slug, image: img(f), description: `${name} (sample)`, storeTypes: ["clothing"], displayOrder: i, isActive: true, createdAt: now, updatedAt: now }));

const P = (id, name, price, discount, image, categoryId, storeId, extra = {}) => ({
  id, name, price: String(price), discount: discount || 0, images: [image], categoryId,
  category: categories.find((c) => c.id === categoryId)?.slug, storeId,
  sellerId: stores.find((s) => s.id === storeId)?.primarySellerId, stock: 12, isActive: true,
  ratings: "4.7", totalRatings: 23, description: "Sample product for design review. Not for sale.",
  dynamicFields: { sizes: ["S", "M", "L", "XL"] }, tags: [], createdAt: now, updatedAt: now, ...extra,
});
const products = [
  P("p1", "Burgundy Velvet Abaya with Pearls", 650, 15, img("Burgundy_velvet_abaya_with_pearls_c19f2d40.png"), "c1", "st1", { stock: 8, dynamicFields: { sizeGuide: { displaySystem: "Standard size", bodyRows: [], productRows: [
    { labelSize: "M", length: "142 cm", bust: "103 cm", waist: "91 cm", hips: "111 cm", shoulder: "39 cm", sleeve: "59 cm" },
    { labelSize: "L", length: "144 cm", bust: "108 cm", waist: "96 cm", hips: "116 cm", shoulder: "41 cm", sleeve: "60 cm" },
    { labelSize: "XL", length: "146 cm", bust: "113 cm", waist: "101 cm", hips: "121 cm", shoulder: "43 cm", sleeve: "61 cm" } ] } } }),
  P("p2", "Cream Embroidered Abaya", 520, 0, img("Cream_abaya_with_beige_embroidery_92e12aec.png"), "c1", "st1"),
  P("p3", "Black Abaya with Gold Embroidery", 590, 10, img("Elegant_black_abaya_with_gold_embroidery_cc860cad.png"), "c1", "st1"),
  P("p4", "Emerald Satin Evening Dress", 480, 0, img("Emerald_green_satin_dress_530931af.png"), "c3", "st3"),
  P("p5", "Navy Embroidered Modest Dress", 440, 20, img("Navy_blue_embroidered_modest_dress_aa08f435.png"), "c3", "st1"),
  P("p6", "Pink Lace Abaya Dress", 560, 0, img("Pink_lace_abaya_dress_53759991.png"), "c1", "st2"),
  P("p7", "Floral Summer Dress", 260, 0, img("Summer_dress_product_photo_9f6f8356.png"), "c3", "st3"),
  P("p8", "Men's Classic Leather Jacket", 780, 5, img("Leather_jacket_product_photo_999cea00.png"), "c5", "st3", { categoryName: "Men's Fashion", dynamicFields: { sizeGuide: { displaySystem: "Standard size", bodyRows: [], productRows: [
    { labelSize: "M", length: "70 cm", bust: "106 cm", shoulder: "46 cm", sleeve: "64 cm" },
    { labelSize: "L", length: "72 cm", bust: "112 cm", shoulder: "48 cm", sleeve: "65 cm" } ] } } }),
  P("p9", "Structured Designer Handbag", 690, 0, img("Designer_handbag_product_photo_d9f11f99.png"), "c6", "st4"),
  P("p10", "Men's White Sneakers", 420, 0, img("Men's_sneakers_product_photo_2c87b833.png"), "c4", "st3"),
  P("p11", "Chiffon Hijab Set", 120, 0, img("hijab_scarf_collecti_7b95575d.jpg"), "c2", "st2"),
  P("p12", "Designer Sunglasses", 350, 10, img("Designer_sunglasses_product_photo_2aa575e1.png"), "c6", "st4"),
];
const heroBanners = [
  { id: "b1", title: "Premium Abaya Collection", subtitle: "Elegant modest fashion from Ghanaian sellers", image: img("Islamic_fashion_hero_banner_6bb20763.png"), ctaText: "Shop Now", ctaLink: "/products", storeMode: "both", placement: "home", themeColor: null, isActive: true, displayOrder: 1, createdAt: now },
  { id: "b2", title: "New Season Styles", subtitle: "Fresh looks from independent shops", image: img("Fashion_hero_banner_lifestyle_000ccc89.png"), ctaText: "Explore", ctaLink: "/products", storeMode: "both", placement: "home", themeColor: null, isActive: true, displayOrder: 2, createdAt: now },
  { id: "b3", title: "Modest Fashion for Everyone", subtitle: "Discover KiyuMart sellers", image: img("Diverse_Islamic_fashion_banner_eb13714d.png"), ctaText: "Discover", ctaLink: "/stores", storeMode: "both", placement: "home", themeColor: null, isActive: true, displayOrder: 3, createdAt: now },
];
const settings = {
  id: "settings", platformName: "KiyuMart", isMultiVendor, shopDisplayMode, primaryStoreId: isMultiVendor ? null : "st1",
  primaryColor: "#009688", restaurantsEnabled: false, adsEnabled: false, heroBannerEnabled: false,
  showHomepageFeaturedSection: true, showHomepageNewArrivalSection: true, allowSellerRegistration: true,
  isExternalRiderSystemEnabled: true, currency: "GHS", defaultCurrency: "GHS", logoLight: null, logoDark: null, favicon: null,
  enable3dAr: false, maintenanceMode: false,
};

const app = express();
app.use("/api/mock-img", express.static(process.env.MOCK_IMG_DIR || path.join(here, "../../attached_assets/stock_images"), { maxAge: "1h" }));
const unknown = new Set();
const send = (res, data) => res.json(data);
const visibleProducts = () => (isMultiVendor ? products : products.filter((p) => p.storeId === "st1"));

// MOCK_CART=1: a signed-in sample buyer with a multi-shop cart (cart page review).
if (process.env.MOCK_CART === "1" || process.env.MOCK_CART === "empty") {
  app.use(express.json());
  const buyer = { id: "buyer1", role: "buyer", name: "Sample Buyer", email: "buyer@example.test", isActive: true };
  let cartRows = [
    { id: "ci1", productId: "p1", quantity: 1, variantId: "v1", selectedColor: "Burgundy", selectedSize: "M", selectedImageIndex: 0, availableStock: 3 },
    { id: "ci2", productId: "p3", quantity: 1, variantId: null, selectedColor: null, selectedSize: "L", selectedImageIndex: 0, availableStock: 8 },
    { id: "ci3", productId: "p8", quantity: 1, variantId: "v8", selectedColor: "Black", selectedSize: "L", selectedImageIndex: 0, availableStock: 2 },
    { id: "ci4", productId: "p4", quantity: 1, variantId: null, selectedColor: null, selectedSize: "S", selectedImageIndex: 0, availableStock: 0 },
  ];
  if (process.env.MOCK_CART === "empty") cartRows = [];
  const coupons = [{ id: "cp1", code: "KIYU10", sellerId: "u1", discountType: "percentage", discountValue: "10", minimumPurchase: "500", isActive: true }, { id: "cp2", code: "KENTE50", sellerId: "u3", discountType: "fixed", discountValue: "50", minimumPurchase: "0", isActive: true }];
  const view = () => cartRows.map((c) => { const p = products.find((x) => x.id === c.productId); return { ...c, productName: p.name, productImage: p.images[0], price: p.price }; });
  app.get("/api/auth/me", (_q, r) => send(r, { user: buyer, ...buyer }));
  app.get("/api/cart", (_q, r) => send(r, view()));
  app.patch("/api/cart/:id", (q, r) => { cartRows = cartRows.map((c) => c.id === q.params.id ? { ...c, quantity: Math.max(1, Number(q.body.quantity) || 1) } : c); send(r, { ok: true }); });
  app.delete("/api/cart/:id", (q, r) => { cartRows = cartRows.filter((c) => c.id !== q.params.id); send(r, { success: true }); });
  app.post("/api/cart", (q, r) => { const id = `ci${Date.now()}`; cartRows.push({ id, quantity: 1, availableStock: 5, ...q.body }); send(r, { id }); });
  app.post("/api/wishlist", (_q, r) => send(r, { ok: true }));
  let wishRows = process.env.MOCK_CART === "empty" ? [] : ["p2", "p5", "p6", "p7"].map((pid, i) => ({ id: `w${i}`, userId: buyer.id, productId: pid, createdAt: new Date().toISOString() }));
  app.get("/api/wishlist", (_q, r) => send(r, wishRows.filter((w) => products.some((p) => p.id === w.productId))));
  app.delete("/api/wishlist/:pid", (q, r) => { wishRows = wishRows.filter((w) => w.productId !== q.params.pid); send(r, { ok: true }); });
  app.get("/api/stores/by-seller/:sid", (q, r) => { const s = stores.find((x) => x.primarySellerId === q.params.sid); s ? send(r, { ...s, verificationStatus: s.id === "st1" ? "verified" : s.verificationStatus }) : r.status(404).json({ error: "Store not found" }); });
  app.get("/api/coupons/available", (q, r) => send(r, coupons.filter((c) => c.sellerId === q.query.sellerId && Number(q.query.orderTotal) >= Number(c.minimumPurchase))));
  app.post("/api/coupons/validate", (q, r) => { const c = coupons.find((x) => x.code === String(q.body.code).toUpperCase() && x.sellerId === q.body.sellerId); if (!c) return send(r, { valid: false, message: "Invalid coupon code" }); if (Number(q.body.orderTotal) < Number(c.minimumPurchase)) return send(r, { valid: false, message: "Minimum purchase of 500 required" }); send(r, { valid: true, coupon: c }); });
  settings.processingFeePercent = "1.95";
  // Sample data for the profile pages.
  const now = Date.now(), day = 86400000;
  const mkOrder = (id, no, status, pid, total, ago) => { const p = products.find((x) => x.id === pid); return { id, orderNumber: no, status, paymentStatus: status === "pending" ? "pending" : "paid", totalAmount: total, createdAt: new Date(now - ago * day).toISOString(), deliveryMethod: "rider", items: [{ productId: pid, productName: p.name, quantity: 1, price: p.price, image: p.images[0] }], seller: { storeName: stores.find((st) => st.primarySellerId === p.sellerId)?.name || null } }; };
  const sampleOrders = [mkOrder("o1","ORD-1764301234","processing","p1","571.06",1), mkOrder("o2","ORD-1763987710","in_transit","p3","703.72",4), mkOrder("o3","ORD-1763390025","delivered","p8","866.90",12), mkOrder("o4","ORD-1762871100","cancelled","p4","530.34",30)];
  app.get("/api/orders", (_q, r) => send(r, sampleOrders));
  // Track order / Order placed sample (shop-arranged Yango/Bolt delivery, two shops in one checkout).
  const detail = (id, no, pid, sellerId, total) => { const p = products.find((x) => x.id === pid); const st = stores.find((x) => x.primarySellerId === sellerId); return { id, orderNumber: no, status: process.env.MOCK_ORDER_STATUS || "packaged", sellerId, checkoutSessionId: "cs1", deliveryMethod: process.env.MOCK_ORDER_METHOD || "rider", externalDeliveryType: process.env.MOCK_ORDER_METHOD === "pickup" ? null : "third_party", deliveryAddress: "Jungle Avenue, East Legon, Accra, Greater Accra", deliveryPhone: "+233241234567", subtotal: p.price, couponCode: null, couponDiscount: "0", deliveryFee: "0", processingFee: "12.53", total, qrCode: process.env.MOCK_ORDER_METHOD === "pickup" ? "KM-PICKUP-1234" : null, pickupOtp: process.env.MOCK_ORDER_METHOD === "pickup" ? "482913" : null, createdAt: new Date(now - 4 * 3600e3).toISOString(), items: [{ productId: pid, productName: p.name, quantity: 1, price: p.price, selectedSize: "M", image: p.images[0] }], sellerInfo: { storeName: st?.name || null } }; };
  const sessionOrders = [detail("o1", "ORD-1764301234", "p1", "u1", "571.06"), detail("o5", "ORD-1764301235", "p8", "u3", "377.44")];
  sampleOrders.forEach((o) => { if (o.id === "o1") o.checkoutSessionId = "cs1"; });
  sampleOrders.push({ ...sessionOrders[1] });
  app.get("/api/reviews/mine", (_q, r) => send(r, { productIds: [] }));
  // Receipt, cart link and product link samples (phone review).
  app.get("/api/receipts/:id", (q, r) => { const o = sessionOrders.find((x) => x.id === q.params.id); if (!o) return r.status(404).json({ error: "Receipt not found" }); send(r, { receipt: { id: "rc1", receiptNumber: "RCT-20261206-0001", orderId: o.id, trigger: "payment", status: "issued", createdAt: o.createdAt, updatedAt: o.createdAt }, order: { id: o.id, orderNumber: o.orderNumber, status: "completed", paymentStatus: "paid", deliveryMethod: o.deliveryMethod, deliveryAddress: o.deliveryAddress, createdAt: o.createdAt }, items: o.items.map((i) => ({ productId: i.productId, productName: i.productName, quantity: i.quantity, price: Number(i.price), lineTotal: Number(i.price) * i.quantity })), financial: { subtotal: Number(o.subtotal), deliveryFee: 0, processingFee: 12.53, couponDiscount: 0, total: Number(o.total), currency: "GHS" }, transaction: { id: "tx1", status: "success", amount: Number(o.total), provider: "paystack", reference: "KM-REF-0001", createdAt: o.createdAt }, parties: { buyer: { id: "b1", name: "Sample Buyer" }, seller: { id: "u1", name: "Ama Mensah", storeName: "Amira Modest Wear" }, rider: null } }); });
  app.get("/api/cart-links/:token", (_q, r) => send(r, { token: "abc", mode: "prefilled", sellerId: "u1", storeId: stores[0].id, storeName: stores[0].name, storeLogo: null, storeColor: "#00796B", storeTagline: "Modest wear made in Accra", items: products.slice(0, 2).map((p) => ({ productId: p.id, name: p.name, price: Number(p.price), image: p.images[0], quantity: 1 })), totalAmount: String(products.slice(0, 2).reduce((n, p) => n + Number(p.price), 0)), note: "Your pieces from our chat", expiresAt: new Date(now + 40 * 3600e3).toISOString() }));
  app.get("/api/p/:slug", (_q, r) => { const p = products[0]; send(r, { id: p.id, name: p.name, description: p.description || "Soft velvet abaya with pearl detail.", price: String(p.price), images: p.images, slug: "test-slug", ratings: "4.6", totalRatings: 12, isActive: true, modifiers: [], store: { id: stores[0].id, name: stores[0].name, logo: null, whatsappNumber: null, socialLinks: null, brandingConfig: { primaryColor: "#00796B", tagline: "Modest wear made in Accra" } }, seller: { id: "u1", name: "Ama Mensah" } }); });
  app.get("/api/orders/:id/status-history", (_q, r) => send(r, [{ toStatus: "processing", createdAt: new Date(now - 3.5 * 3600e3).toISOString() }, { toStatus: "packaged", createdAt: new Date(now - 1 * 3600e3).toISOString() }]));
  app.get("/api/orders/:id", (q, r) => { const o = sessionOrders.find((x) => x.id === q.params.id); o ? send(r, o) : r.status(404).json({ error: "Order not found" }); });
  if (process.env.MOCK_MAP === "0") settings.showCheckoutDeliveryMap = false;
  if (process.env.MOCK_RIDERS === "1") { settings.isExternalRiderSystemEnabled = false; settings.deliveryFeeCommission = "0"; }
  app.get("/api/delivery-zones", (_q, r) => send(r, [{ id: "z1", name: "East Legon", fee: "25.00", isActive: true }, { id: "z2", name: "Osu", fee: "20.00", isActive: true }]));
  app.get("/api/profile", (_q, r) => send(r, { ...buyer, phone: "+233 24 000 0000", businessAddress: "East Legon, Accra" }));
  app.get("/api/notifications", (_q, r) => send(r, [
    { id: "n1", type: "order_update", title: "Order packaged", message: "Your order #ORD-1764301234 has been packaged.", isRead: false, createdAt: new Date(now - 2 * 3600e3).toISOString(), metadata: {} },
    { id: "n2", type: "delivery", title: "Delivery update", message: "We'll confirm the delivery cost with you before dispatch.", isRead: false, createdAt: new Date(now - 5 * 3600e3).toISOString(), metadata: {} },
    { id: "n3", type: "message", title: "New message from Support", message: "We've replied to your ticket.", isRead: true, createdAt: new Date(now - day).toISOString(), metadata: {} },
  ]));
  app.get("/api/notifications/unread-count", (_q, r) => send(r, { count: 2 }));
  app.get("/api/referral/stats", (_q, r) => send(r, { referralCode: "AMA2026", completed: 2, signedUp: 1, threshold: 5, rewardPercent: 5, rewardDurationHours: 48 }));
  app.get("/api/suggestions/my", (_q, r) => send(r, [{ id: "s1", message: "Please add a size guide for children's clothes.", createdAt: new Date(now - 8 * day).toISOString(), reply: "Thanks! We're adding it next month.", repliedAt: new Date(now - 6 * day).toISOString() }, { id: "s2", message: "It would help to filter by shop in search.", createdAt: new Date(now - 25 * day).toISOString(), reply: null }]));
  app.get("/api/support/conversations", (_q, r) => send(r, [{ id: "c1", subject: "Size exchange", lastMessage: "We've arranged the exchange for you.", status: "resolved", createdAt: new Date(now - 16 * day).toISOString(), updatedAt: new Date(now - 15 * day).toISOString(), customerId: buyer.id, customerName: buyer.name, customerEmail: buyer.email, agentId: null, agentName: null }]));
  app.get("/api/support/staff", (_q, r) => send(r, []));
  settings.referralEnabled = true;
}

// MOCK_ADMIN=1: a signed-in super admin (MOCK_ADMIN_ROLE=admin for a plain admin) — phone admin pages review.
if (process.env.MOCK_ADMIN === "1") {
  app.use(express.json());
  app.post("/api/calls/start", (q, r) => send(r, { room: { roomName: "kiyumart-test-" + Date.now(), roomUrl: "", callType: q.body.callType || "video" }, config: {}, peer: { id: q.body.targetUserId, name: "Ama Mensah", image: null, label: "Seller applicant" } }));
  const now = Date.now(), day = 86400000;
  const role = process.env.MOCK_ADMIN_ROLE || "super_admin";
  const admin = { id: "a1", role, name: "blanc", email: "admin@example.test", isActive: true, isApproved: true, roleFeatures: {} };
  app.get("/api/auth/me", (_q, r) => send(r, { user: admin, ...admin }));
  app.get("/api/admin/my-permissions", (_q, r) => send(r, { canManageCategories: true, canManageProducts: true, canManageOrders: true, canManageUsers: true, canManagePromotions: true, canManageFeatures: role === "super_admin", canManagePlatformSettings: true, canViewAnalytics: true, canViewPayouts: true, canManagePayouts: true }));
  app.get("/api/admin/dashboard-summary", (_q, r) => send(r, { totalRevenue: 3240, totalReceivedMoney: 48900, totalOrders: 412, totalUsers: 1086, successfulDeliveries: 251, successfulPickups: 137 }));
  app.get("/api/admin/dashboard-period-stats", (_q, r) => send(r, { current: { orders: 96, revenue: 11200, platformRevenue: 760, deliveries: 58, pickups: 31, newUsers: 140 }, previous: { orders: 80, revenue: 9800, platformRevenue: 640, deliveries: 50, pickups: 25, newUsers: 120 } }));
  app.get("/api/analytics", (_q, r) => send(r, { totalReceivedMoney: 48900, platformRevenueTotal: 3240, platformCommissionTotal: 2205, processingFeesTotal: 735, promotionRevenueTotal: 300, deliveryReserveTotal: 1200, totalOrders: 412, totalUsers: 1086 }));
  app.get("/api/maintenance/status", (_q, r) => send(r, { isMaintenanceMode: false }));
  app.get("/api/admin/system-activities/summary", (_q, r) => send(r, { totalActivities: 178, activeIssues: 106, criticalErrors: 2 }));
  const nowP = Date.now(), dayP = 86400e3;
  const promoAds = [
    { id: "ad1", type: "store", targetId: stores[0].id, title: "Eid collection", description: "New abayas this week", imageUrl: null, ctaText: "Shop now", ctaUrl: null, displaySection: "banner", isActive: true, startAt: new Date(nowP - dayP).toISOString(), endAt: new Date(nowP + 6 * dayP).toISOString(), bannerConfig: { background: { type: "gradient", value: "linear-gradient(135deg, #134e4a, #0f766e, #14b8a6)" }, title: { text: "Eid collection", color: "#ffffff", size: "3xl" }, subtitle: { text: "New abayas this week", color: "rgba(255,255,255,0.9)" }, cta: { text: "Shop now", bgColor: "#ffffff", textColor: "#111111" }, overlay: null, layout: "left", showSponsored: true }, store: stores[0] },
    { id: "ad2", type: "product", targetId: products[1].id, title: null, description: null, imageUrl: null, ctaText: null, ctaUrl: null, displaySection: "homepage", isActive: true, startAt: new Date(nowP - dayP).toISOString(), endAt: new Date(nowP + 2 * dayP).toISOString(), product: products[1] },
    { id: "ad3", type: "store", targetId: stores[1].id, title: "Kente week", description: null, displaySection: "homepage", isActive: true, startAt: new Date(nowP - dayP).toISOString(), endAt: new Date(nowP + 3 * dayP).toISOString(), store: stores[1] },
  ];
  app.get("/api/admin/promotions", (_q, r) => send(r, promoAds));
  app.get("/api/homepage/promotional", (q, r) => send(r, promoAds.filter((a) => (a.displaySection || "homepage") === (q.query.section === "banner" ? "banner" : "homepage"))));
  app.get("/api/admin/promotion-pricing", (_q, r) => send(r, [
    { id: 1, type: "product", durationType: "day", duration: 1, price: "15.00", isActive: true }, { id: 2, type: "product", durationType: "week", duration: 1, price: "70.00", isActive: true },
    { id: 3, type: "store", durationType: "day", duration: 1, price: "30.00", isActive: true }, { id: 4, type: "store", durationType: "week", duration: 1, price: "150.00", isActive: false }]));
  app.get("/api/users/sellers", (_q, r) => send(r, stores.map((st, i) => ({ id: st.primarySellerId, name: ["Ama Mensah", "Fatima Iddrisu", "Kwame Owusu", "Esi Boateng"][i] || "Seller", storeName: st.name }))));
  app.get("/api/admin/promotion-applications", (_q, r) => send(r, [
    { id: "pa1", type: "product", targetId: products[0].id, targetName: products[0].name, storeName: stores[0].name, durationType: "week", duration: 1, totalPrice: "70.00", unitPrice: "70.00", paymentConfirmed: true, status: "payment_confirmed", displaySection: "banner", createdAt: new Date(nowP - 3600e3).toISOString() },
    { id: "pa2", type: "store", targetId: stores[2].id, targetName: stores[2].name, durationType: "day", duration: 1, totalPrice: "30.00", unitPrice: "30.00", paymentConfirmed: false, status: "pending_payment", displaySection: "homepage", createdAt: new Date(nowP - 7200e3).toISOString() }]));
  app.get("/api/admin/pickup-stations", (_q, r) => send(r, [{ id: "ps1", name: "Osu Pickup Point", city: "Accra", isActive: true }, { id: "ps2", name: "Kumasi Adum", city: "Kumasi", isActive: true }]));
  const shopOf = (i) => ({ id: stores[i].primarySellerId, name: ["Ama Mensah", "Fatima Iddrisu", "Kwame Owusu", "Esi Boateng"][i], storeName: stores[i].name, phone: "0244 555 01" + i });
  const buyers = [{ id: "b1", name: "Abena Kyei", email: "abena@example.test", phone: "0244 123 456" }, { id: "b2", name: "Yaw Mensah", email: "yaw@example.test", phone: "0551 234 508" }, { id: "b3", name: "Esi Asante", email: "esi@example.test", phone: "0207 765 432" }];
  const ao = (k, st, method, shop, buyer, total, agoH, extra = {}) => {
    const pr = products[k % products.length];
    return { id: "ao" + k, orderNumber: `ORD-17964924415${String(k).padStart(2, "0")}-AD${k}`, status: st, paymentStatus: st === "pending" && k === 9 ? "pending" : "paid", deliveryMethod: method, total, subtotal: String(Number(total) - 40), deliveryFee: "25.00", processingFee: "15.00", createdAt: new Date(now - agoH * 3600e3).toISOString(), sellerId: shopOf(shop).id, buyerId: buyers[buyer].id, seller: shopOf(shop), sellerInfo: shopOf(shop), buyer: buyers[buyer], customerInfo: { ...buyers[buyer], address: "House 12, Ring Road East, near Danquah Circle" }, deliveryAddress: method === "pickup" ? null : "House 12, Ring Road East, near Danquah Circle", deliveryCity: method === "pickup" ? null : "Accra", deliveryPhone: buyers[buyer].phone, items: [{ productId: pr.id, productName: pr.name, quantity: 1 + (k % 2), price: pr.price, image: pr.images?.[0] || null, selectedColor: "Black", selectedSize: "M" }], ...extra };
  };
  const adminOrders = [
    ao(1, "pending", "pickup", 0, 0, "640.00", 1), ao(2, "packaged", "pickup", 1, 1, "320.00", 3, { deliveryZoneId: "ps1" }), ao(3, "ready", "rider", 1, 2, "1180.00", 5, { externalDeliveryType: "third_party" }),
    ao(4, "external_dispatch_arranged", "rider", 2, 0, "2400.00", 9, { externalDeliveryType: "bus", externalDeliveryByBus: true }), ao(5, "processing", "rider", 3, 1, "460.00", 20), ao(6, "completed", "pickup", 0, 2, "590.00", 40), ao(7, "cancelled", "rider", 2, 1, "210.00", 70),
  ];
  app.get("/api/orders", (_q, r) => send(r, adminOrders));
  app.get("/api/orders/:id", (q, r) => { const o = adminOrders.find((x) => x.id === q.params.id); o ? send(r, o) : r.status(404).json({ error: "Order not found" }); });
  const sellerStats = stores.map((st, i) => ({ id: st.primarySellerId, role: "seller", name: shopOf(i).name, email: `seller${i}@example.test`, phone: shopOf(i).phone, isActive: i !== 3, isApproved: i !== 2, applicationStatus: i === 2 ? "pending" : "approved", storeName: st.name, storeType: "clothing", storeId: st.id, storeLogo: st.logo, storeBanner: st.banner, productCount: products.filter((p) => p.storeId === st.id).length, orderCount: 10 + i * 7, createdAt: new Date(now - 200 * day).toISOString() }));
  app.get("/api/admin/seller-stats", (_q, r) => send(r, sellerStats));
  // Admin batch 3 test data
  app.get("/api/admin/ga4-report", (_q, r) => send(r, { configured: true, totals: { totalUsers: "1284", sessions: "3920", screenPageViews: "14600", averageSessionDuration: "130", bounceRate: "0.41", purchaseRevenue: "18400" }, timeSeries: Array.from({ length: 14 }, (_, i) => ({ date: `202612${String(i + 1).padStart(2, "0")}`, totalUsers: String(60 + ((i * 37) % 70)), sessions: "200", screenPageViews: "900" })), topPages: [{ pagePath: "/", pageTitle: "Home", screenPageViews: "5210" }, { pagePath: "/category/abayas", pageTitle: "Abayas", screenPageViews: "2040" }] }));
  app.get("/api/admin/sentry-issues", (_q, r) => send(r, { configured: true, issues: [{ id: "e1", title: "Payment page didn't load", culprit: "PaymentPage.tsx", type: "TypeError", status: "unresolved", level: "error", count: "14", userCount: 6, firstSeen: new Date(Date.now() - 864e5).toISOString(), lastSeen: new Date(Date.now() - 12e5).toISOString(), metadata: { value: "Cannot read properties of undefined" }, shortId: "KM-12", permalink: "https://example.test", platform: "javascript" }] }));
  app.get("/api/admin/platform-health", (_q, r) => send(r, { timestamp: new Date().toISOString(), uptime: { seconds: 1, days: 6, hours: 4, minutes: 2, label: "6d 4h 2m" }, database: { status: "healthy", latencyMs: 12 }, sockets: { activeConnections: 84 }, sessions: { active30Min: 126 }, payments: { last24hTotal: 214, successful: 209, failed: 5, totalRevenue24h: 18400 }, errors: { criticalLast24h: 0, monitoringAvailable: true }, nodeVersion: "v22", memoryMb: 310 }));
  app.get("/api/admin/hero-banners", (_q, r) => send(r, [{ id: "h1", title: "New season styles", subtitle: "Fresh looks from local shops", image: products[0].images[0], ctaText: "Explore", ctaLink: "/products", storeMode: "both", placement: "home", themeColor: null, isActive: true, displayOrder: 0, createdAt: new Date().toISOString() }, { id: "h2", title: "Eid collection", subtitle: null, image: products[1].images[0], ctaText: "Shop now", ctaLink: null, storeMode: "both", placement: "home", themeColor: null, isActive: false, displayOrder: 1, createdAt: new Date().toISOString() }]));
  app.get("/api/admin/banner-collections", (_q, r) => send(r, [{ id: "c1", name: "Black Friday", description: "Black Friday banners", type: "promotional", isActive: true }]));
  app.get("/api/admin/marketplace-banners", (_q, r) => send(r, [{ id: "mb1", collectionId: "c1", title: "Black Friday blowout", subtitle: "Deals across categories", imageUrl: products[2].images[0], ctaText: "Shop deals", ctaUrl: "/products", isActive: true, endAt: new Date(Date.now() - 864e5).toISOString() }]));
  app.get("/api/admin/footer-pages", (_q, r) => send(r, [{ id: "f1", title: "Returns & refunds", slug: "returns", group: "customer_service", storeMode: "both", isActive: true, displayOrder: 0 }, { id: "f2", title: "Terms of use", slug: "terms", group: "legal", storeMode: "both", isActive: true, displayOrder: 1 }, { id: "f3", title: "Careers", slug: "careers", url: "https://example.test", group: "general", storeMode: "both", isActive: false, displayOrder: 2 }]));
  app.get("/api/admin/buyers/:id/dashboard", (q, r) => send(r, { buyer: { id: q.params.id, name: "Abena Kyei", email: "abena@example.test", phone: "0244 123 456", isActive: true, createdAt: new Date(Date.now() - 200 * 864e5).toISOString() }, summary: { totalOrders: 12, completedOrders: 10, activeOrders: 2, totalSpend: 2340, deliverySpend: 120, processingFees: 36, averageOrderValue: 195, ordersThisMonth: 3, wishlistCount: 4, sellerCount: 3, riderCount: 0 }, orders: adminOrders.slice(0, 3).map((o) => ({ ...o, items: [], seller: { id: "s", name: "Amira Modest Wear", email: "x" } })), wishlist: [{ id: products[0].id, name: products[0].name, images: products[0].images, price: products[0].price, categoryName: "Abayas" }], recentActivity: [{ type: "order", title: "Placed an order", description: "Amira Modest Wear", status: "ok", at: new Date().toISOString() }] }));
  app.get("/api/admin/stores/:id/dashboard", (q, r) => { const st = stores.find((x) => x.id === q.params.id) || stores[0]; send(r, { store: { ...st, isActive: true, isApproved: true, createdAt: new Date(Date.now() - 300 * 864e5).toISOString(), brandingConfig: { primaryColor: "#7c2d12", accentColor: "#f97316", tagline: "Abayas made in Accra" } }, seller: { id: st.primarySellerId, name: "Ama Mensah", email: "ama@example.test", phone: "0244 555 010" }, summary: { totalOrders: 128, completedOrders: 120, activeOrders: 8, totalRevenue: 18400, averageOrderValue: 143, totalProducts: 42, activeProducts: 40, totalStockUnits: 300, completedPayoutValue: 16200, pendingPayoutValue: 620, totalCommissionCharged: 1840 }, products: products.slice(0, 4).map((p) => ({ ...p, stock: 12, isActive: true })), orders: adminOrders.slice(0, 3).map((o) => ({ ...o, items: [], buyer: { id: "b", name: "Abena Kyei", email: "x" } })), payouts: [{ id: "po1", amount: "620.00", method: "mobile_money", status: "pending", createdAt: new Date().toISOString() }], commissions: [{ id: "cm1", orderId: "o1", orderAmount: "650.00", commissionAmount: "65.00", sellerAmount: "585.00", commissionRate: "10", status: "ok", createdAt: new Date().toISOString() }], topProducts: [{ productId: products[0].id, name: products[0].name, image: products[0].images[0], unitsSold: 38, revenue: 24700 }], recentActivity: [] }); });
  app.get("/api/users", (q, r) => send(r, q.query.applicationStatus === "pending" ? sellerStats.filter((x) => x.applicationStatus === "pending") : q.query.applicationStatus === "interview_scheduled" ? sellerStats.slice(0, 2).map((x) => ({ ...x, isApproved: false, applicationStatus: "interview_scheduled", interviewScheduledAt: new Date(Date.now() + 3600e3).toISOString() })) : sellerStats));
  const sellerBoot = (id) => { const x = sellerStats.find((s) => s.id === id) || sellerStats[0]; const st = stores.find((s) => s.id === x.storeId); return { seller: { ...x, businessAddress: "Osu, Oxford Street, Accra", nationalIdCard: "GHA-XXXXXXXXX-X" }, store: { ...st, isPayoutVerified: true } }; };
  app.get("/api/admin/sellers/:id/dashboard/bootstrap", (q, r) => send(r, sellerBoot(q.params.id)));
  app.get("/api/admin/sellers/:id/dashboard", (q, r) => send(r, { ...sellerBoot(q.params.id), summary: { totalSales: 86, totalRevenue: 12480, avgOrderValue: 145, totalProducts: 27, activeProducts: 24, inactiveProducts: 3, totalStockUnits: 140, pendingPayoutValue: 640, completedPayoutValue: 9800, totalCommissionCharged: 624, netSellerProfit: 11856 }, sales: [], payouts: [], commissions: [], products: [], topProducts: [], recentActivity: [] }));
  app.get("/api/admin/sellers/:id/dashboard/products", (q, r) => send(r, { products: products.filter((p) => p.storeId === sellerBoot(q.params.id).store.id) }));
  app.get("/api/admin/sellers/:id/dashboard/sales", (_q, r) => send(r, { sales: adminOrders.slice(0, 3), topProducts: [] }));
  app.get("/api/admin/sellers/:id/dashboard/finance", (_q, r) => send(r, { payouts: [{ id: "po1", amount: "640.00", status: "pending", method: "mobile_money", createdAt: new Date(now - day).toISOString() }, { id: "po2", amount: "1200.00", status: "completed", method: "mobile_money", createdAt: new Date(now - 8 * day).toISOString() }], commissions: [{ id: "c1", orderAmount: "640.00", commissionAmount: "32.00", sellerAmount: "608.00", commissionRate: "5" }] }));
  app.get("/api/admin/sellers/:id/dashboard/activity", (_q, r) => send(r, { recentActivity: [{ type: "order", title: "New paid order", description: "ORD-1796492441501-AD1 · GH₵640.00", status: "ok", at: new Date(now - 3600e3).toISOString() }] }));
}

// MOCK_SELLER=1: a signed-in approved seller (phone seller pages review).
if (process.env.MOCK_SELLER === "1") {
  app.use(express.json());
  if (process.env.MOCK_RIDERS_ON === "1") settings.isExternalRiderSystemEnabled = false;
  const now = Date.now(), day = 86400000;
  const seller = { roleFeatures: process.env.MOCK_PAGES_OFF === "1" ? { "sellerPages.coupons": false, "sellerPages.media-library": false, "sellerPages.my-shopping": false, "sellerPages.referral": false } : {}, id: "u1", role: "seller", name: "Ama Mensah", email: "seller@example.test", isActive: true, isApproved: true, storeName: "Amira Modest Wear", storeType: "clothing", phone: "+233240000000", businessAddress: "Osu, Accra", profileImage: null };
  const myStore = { ...stores[0], paystackSubaccountId: "ACCT_test", payoutType: "mobile_money", payoutDetails: { provider: "mtn", mobileNumber: "0240000000", accountName: "Ama Mensah" }, isPayoutVerified: true, brandingConfig: { tagline: "Modest wear made in Accra" } };
  const so = (id, no, status, pid, total, agoH, method = "pickup") => { const p = products.find((x) => x.id === pid); return { id, orderNumber: no, buyerId: "b1", status, paymentStatus: "paid", total, subtotal: total, couponDiscount: "0", deliveryFee: "0", processingFee: "0", createdAt: new Date(now - agoH * 3600e3).toISOString(), deliveryMethod: method, items: [{ productId: pid, productName: p.name, quantity: 1, price: p.price, selectedColor: "Black", selectedSize: "M", image: p.images[0] }] }; };
  const pp = (id, type, dt, d, price) => ({ id, type, durationType: dt, duration: d, price, isActive: true });
  app.get("/api/seller/promotion-pricing", (_q, r) => send(r, [pp(1, "product", "day", 1, "15.00"), pp(2, "product", "day", 3, "12.00"), pp(3, "product", "week", 1, "70.00"), pp(4, "product", "month", 1, "250.00"), pp(5, "store", "day", 1, "30.00"), pp(6, "store", "week", 1, "150.00")]));
  app.get("/api/seller/promotion-applications", (_q, r) => send(r, [{ id: "pa2", type: "store", targetId: "s1", targetName: "Amira Modest Wear", durationType: "day", duration: 1, unitPrice: "30.00", totalPrice: "30.00", displaySection: "banner", paymentConfirmed: false, status: "pending_payment", createdAt: new Date(now - 3600e3).toISOString() }, { id: "pa1", type: "product", targetId: "p1", targetName: products[0].name, durationType: "week", duration: 1, unitPrice: "70.00", totalPrice: "70.00", displaySection: "homepage", paymentConfirmed: true, status: "approved", startAt: new Date(now - 2 * day).toISOString(), endAt: new Date(now + 5 * day).toISOString(), createdAt: new Date(now - 2 * day).toISOString() }]));
  app.post("/api/seller/pickup/verify", (q, r) => { const o = sellerOrders.find((x) => x.deliveryMethod === "pickup" && ["packaged", "ready"].includes(x.status) && (q.body.otp === "123456" || q.body.qrCode === "QR-so3")); if (!o) return r.status(404).json({ error: "No packed pickup order matches this code. Check the code, or pack the order first." }); o.status = "completed"; send(r, { success: true, order: { id: o.id, orderNumber: o.orderNumber, total: o.total, items: o.items.map((i) => ({ productName: i.productName, quantity: i.quantity })) } }); });
  const gmsgs = [{ id: "g1", senderId: "a1", senderName: "KiyuMart Team", senderRole: "admin", message: "Welcome to the seller community. Share tips and ask questions here.", createdAt: new Date(now - 5 * 3600e3).toISOString() }, { id: "g2", senderId: "s9", senderName: "Kofi Boateng", senderRole: "seller", message: "What time do riders usually pick up in Osu?", createdAt: new Date(now - 2 * 3600e3).toISOString() }, { id: "g3", senderId: "u1", senderName: "Ama Mensah", senderRole: "seller", message: "Mostly between 10am and 2pm for me.", createdAt: new Date(now - 3600e3).toISOString() }];
  app.get("/api/group-chat/:g/messages", (_q, r) => send(r, gmsgs));
  const sellerOrders = [so("so1", "ORD-1796492441599-X7K2", "pending", "p1", "640.00", 1), so("so2", "ORD-1796492441588-X7K2", "processing", "p2", "320.00", 3), so("so3", "ORD-1796492441540-X7K2", "ready", "p3", "260.00", 30), so("so4", "ORD-1796492441502-X7K2", "completed", "p5", "590.00", 60), so("so5", "ORD-1796492441470-X7K2", "cancelled", "p6", "210.00", 90)];
  app.get("/api/auth/me", (_q, r) => send(r, { user: seller, ...seller }));
  app.get("/api/stores/my-store", (_q, r) => send(r, myStore));
  if (process.env.MOCK_STATUS_MATRIX === "1") {
    sellerOrders.length = 0; let k = 0;
    for (const m of ["pickup", "rider"]) for (const st of ["pending", "processing", "packaged", "ready", "external_dispatch_arranged", "en_route", "delivered", "completed", "cancelled"]) {
      if (m === "pickup" && ["external_dispatch_arranged", "en_route", "delivered"].includes(st)) continue;
      k++; const o = so("mx" + k, "ORD-17964924415" + String(k).padStart(2, "0") + "-MX" + k, st, "p1", "100.00", k, m); o.buyerId = "u1"; o.sellerId = "u1"; if (process.env.MOCK_BUS === "1" && m === "rider") { o.externalDeliveryType = "bus"; o.externalDeliveryByBus = true; } sellerOrders.push(o);
    }
  }
  app.get("/api/orders", (_q, r) => send(r, sellerOrders));
  app.get("/api/orders/:id", (q, r) => { const o = sellerOrders.find((x) => x.id === q.params.id); o ? send(r, { ...o, parcelLabel: { name: "Abena Kyei", phone: "0244 123 456", address: "House 12, Ring Road East, near Danquah Circle", city: "Accra" } }) : r.status(404).json({ error: "Order not found" }); });
  app.patch("/api/orders/:id/status", (q, r) => { const o = sellerOrders.find((x) => x.id === q.params.id); if (o) o.status = q.body.status; send(r, o || {}); });
  app.get("/api/analytics", (_q, r) => send(r, { totalRevenue: 12480, totalOrders: 86 }));
  app.get("/api/seller/tier-info", (_q, r) => send(r, { sellerMonetizationEnabled: process.env.MOCK_PLANS_OFF !== "1", isPremiumSeller: false, sellerUpgradePlan: null, productCount: 5, effectiveLimit: process.env.MOCK_PLANS_OFF === "1" ? 0 : 20, freeTierLimit: process.env.MOCK_PLANS_OFF === "1" ? 0 : 20, hardMax: 100, upgradePlanAPrice: 50, upgradePlanASlots: 10, upgradePlanBPrice: 100, upgradePlanCPrice: 500, sellerBonusSlots: 0, planBExpired: false }));
  app.get("/api/notifications", (_q, r) => send(r, [
    { id: "n1", type: "order", title: "New order #441599", message: "1 item · GH₵640.00. Pack it when you're ready.", isRead: false, createdAt: new Date(now - 1 * 3600e3).toISOString(), metadata: { orderId: "so1" } },
    { id: "n2", type: "review", title: "New review", message: "Akua D. rated Chiffon abaya 5 stars.", isRead: true, createdAt: new Date(now - day).toISOString(), metadata: {} },
    { id: "n3", type: "message", title: "Support replied", message: "Your question about photos has an answer.", isRead: true, createdAt: new Date(now - 3 * day).toISOString(), metadata: {} },
  ]));
  app.get("/api/notifications/unread-count", (_q, r) => send(r, { count: 1 }));
  const support = { id: "sup1", username: "support", name: "KiyuMart Support", email: "", role: "support_agent", phone: null, isActive: true };
  app.get("/api/seller/message-contacts", (_q, r) => send(r, [support]));
  app.get("/api/messages/:id", (_q, r) => send(r, [
    { id: "m1", senderId: "u1", receiverId: "sup1", message: "Hello, how do I add more photos to a product?", createdAt: new Date(now - 2 * 3600e3).toISOString(), isRead: true, status: "read" },
    { id: "m2", senderId: "sup1", receiverId: "u1", message: "Hi Ama! Open Products, tap the product, then tap Add photo.", createdAt: new Date(now - 1.9 * 3600e3).toISOString(), isRead: true, status: "read" },
  ]));
  app.get("/api/coupons", (_q, r) => send(r, [
    { id: "c1", code: "EID20", discountType: "percentage", discountValue: "20", minimumPurchase: "200", usageLimit: 50, usedCount: 14, expiryDate: new Date(now + 20 * day).toISOString(), isActive: true },
    { id: "c2", code: "WELCOME10", discountType: "fixed", discountValue: "10", minimumPurchase: "0", usageLimit: null, usedCount: 31, expiryDate: null, isActive: true },
  ]));
  app.get("/api/seller/reviews", (_q, r) => send(r, [
    { id: "r1", productId: "p1", productName: products[0].name, productImage: null, userId: "b1", userName: "Akua D.", profileImage: null, rating: 5, comment: "Beautiful fabric and it fits perfectly.", sellerReply: null, isVerifiedPurchase: true, createdAt: new Date(now - day).toISOString() },
    { id: "r2", productId: "p2", productName: products[1].name, productImage: null, userId: "b2", userName: "Yaw M.", profileImage: null, rating: 4, comment: "Lovely colour, a bit thinner than I expected.", sellerReply: "Thank you Yaw!", isVerifiedPurchase: true, createdAt: new Date(now - 3 * day).toISOString() },
  ]));
  app.get("/api/media-library", (_q, r) => send(r, products.slice(0, 7).map((p, i) => ({ id: "md" + i, url: p.images[0], filename: `photo-${i + 1}.jpg`, altText: p.name, tags: ["abaya"] }))));
  app.get("/api/seller/category-requests", (_q, r) => send(r, [{ categoryId: "cr1", name: "Prayer mats", slug: "prayer-mats", image: null, storeType: "clothing", requestedAt: new Date(now - 4 * day).toISOString(), status: "pending", message: "" }]));
  settings.sellerCommissionRate = 2;
  settings.allowSellerDirectSupportMessages = true;
}

// MOCK_AGENT=1: a signed-in support agent. MOCK_PICKUP=1: a signed-in pickup agent. Test data only.
if (process.env.MOCK_AGENT === "1") {
  app.use(express.json());
  const now = Date.now(), min = 60000;
  const agent = { id: "g1", role: "agent", name: "Esi Mensah", email: "agent@example.test", isActive: true, isApproved: true, roleFeatures: {} };
  app.get("/api/auth/me", (_q, r) => send(r, { user: agent, ...agent }));
  const convs = [
    { id: "t1", customerId: "c1", customerName: "Kwame Asante", customerEmail: "kwame@example.test", customerRole: "buyer", agentId: "g1", agentName: "Esi Mensah", status: "assigned", subject: "Order not delivered", lastMessage: "It has been 5 days and I have no update", unreadCount: 1, firstResponseAt: null, createdAt: new Date(now - 90 * min).toISOString(), updatedAt: new Date(now - 10 * min).toISOString(), routingMode: "all_support", routingUserIds: [] },
    { id: "t2", customerId: "c2", customerName: "Abena Kyei", customerEmail: "abena@example.test", customerRole: "buyer", agentId: null, agentName: null, status: "open", subject: "Refund question", lastMessage: "Can I return the abaya if it does not fit?", firstResponseAt: null, createdAt: new Date(now - 20 * min).toISOString(), updatedAt: new Date(now - 20 * min).toISOString(), routingMode: "all_support", routingUserIds: [] },
    { id: "t3", customerId: "c3", customerName: "Amira Modest Wear", customerEmail: "amira@example.test", customerRole: "seller", agentId: "g1", agentName: "Esi Mensah", status: "resolved", subject: "Payout not received", lastMessage: "Thank you, it arrived", firstResponseAt: new Date(now - 3000 * min).toISOString(), createdAt: new Date(now - 3100 * min).toISOString(), updatedAt: new Date(now - 2000 * min).toISOString(), routingMode: "all_support", routingUserIds: [] },
  ];
  const msgs = { t1: [
    { id: "m1", senderId: "c1", senderName: "Kwame Asante", message: "It has been 5 days and I have no update on my order.", createdAt: new Date(now - 90 * min).toISOString(), isRead: true },
    { id: "m2", senderId: "g1", senderName: "Esi Mensah", message: "Sorry about that, Kwame. I am checking with the seller now.", createdAt: new Date(now - 80 * min).toISOString(), isRead: true },
  ] };
  app.get("/api/support/conversations", (_q, r) => send(r, convs));
  app.get("/api/support/conversations/:id/messages", (q, r) => send(r, msgs[q.params.id] || []));
  app.post("/api/support/conversations/:id/messages", (q, r) => { (msgs[q.params.id] ||= []).push({ id: "m" + Date.now(), senderId: "g1", senderName: "Esi Mensah", message: q.body.message, createdAt: new Date().toISOString(), isRead: false }); send(r, { ok: true }); });
  app.post("/api/support/conversations/:id/assign", (q, r) => { const c = convs.find((x) => x.id === q.params.id); if (c) { c.agentId = "g1"; c.status = "assigned"; } send(r, c); });
  app.post("/api/support/conversations/:id/resolve", (q, r) => { const c = convs.find((x) => x.id === q.params.id); if (c) c.status = "resolved"; send(r, c); });
  app.get("/api/support/analytics", (_q, r) => send(r, { totals: { total: 3, open: 1, assigned: 1, resolved: 1 }, responseTime: { avgFirstResponseSeconds: 720 } }));
  app.get("/api/support/staff", (_q, r) => send(r, []));
  const contacts = { sellers: [
    { id: "s1", name: "Amira Modest Wear", email: "amira@example.test", role: "seller", phone: "+233200000001", profileImage: null, isActive: true, hasMessaged: true },
    { id: "s2", name: "Kente House", email: "kente@example.test", role: "seller", phone: null, profileImage: null, isActive: true, hasMessaged: false },
  ], riders: [] };
  app.get("/api/agent/contacts", (_q, r) => send(r, contacts));
  app.get("/api/messages/:id", (_q, r) => send(r, [{ id: "d1", senderId: "s1", receiverId: "g1", message: "Hello, the photo upload works now. Thank you!", createdAt: new Date(now - 30 * min).toISOString(), isRead: true, status: "read" }]));
  app.get("/api/notifications", (_q, r) => send(r, [{ id: "n1", userId: "g1", type: "message", title: "New support ticket", message: "Abena Kyei: Refund question", isRead: false, createdAt: new Date(now - 20 * min).toISOString(), metadata: { conversationId: "t2" } }]));
  app.get("/api/notifications/unread-count", (_q, r) => send(r, { count: 1 }));
}
if (process.env.MOCK_PICKUP === "1") {
  app.use(express.json());
  const now = Date.now(), hr = 3600000;
  const roleFeatures = process.env.MOCK_PICKUP_NOSHIFT ? { "shifts.manage": false } : { "shifts.manage": true };
  const agent = { id: "k1", role: "pickup_agent", name: "Kojo Boateng", email: "pickup@example.test", isActive: true, isApproved: true, deliveryZoneId: "z1", roleFeatures };
  app.get("/api/auth/me", (_q, r) => send(r, { user: agent, ...agent }));
  const pOrders = [
    { id: "po1", orderNumber: "ORD-1796492441599-X7K2", status: "ready", total: "640.00", createdAt: new Date(now - 5 * hr).toISOString(), storeName: "Amira Modest Wear", sellerName: "Amira", sellerPhone: "+233200000001", buyerName: "Ama Serwaa", buyerPhone: "+233240000002", zoneId: "z1", zoneName: "Accra Mall pickup station", itemCount: 1, items: [{ productName: "Burgundy velvet abaya", quantity: 1 }], qr: "QR-po1", otp: "123456" },
    { id: "po2", orderNumber: "ORD-1796492441540-K2LS", status: "packaged", total: "260.00", createdAt: new Date(now - 2 * hr).toISOString(), storeName: "Kente House", sellerName: "Kofi", sellerPhone: null, buyerName: "Kwesi Ofori", buyerPhone: null, zoneId: "z1", zoneName: "Accra Mall pickup station", itemCount: 2, items: [{ productName: "Kente stole", quantity: 2 }] },
    { id: "po3", orderNumber: "ORD-1796492441502-R8VN", status: "completed", total: "180.00", createdAt: new Date(now - 1 * hr).toISOString(), storeName: "Nana's Boutique", buyerName: "Akua Darko", zoneId: "z1", zoneName: "Accra Mall pickup station", itemCount: 1, items: [{ productName: "Chiffon hijab", quantity: 1 }] },
  ];
  let shift = { onShift: true, startedAt: new Date(now - 4.2 * hr).toISOString(), verificationsThisShift: 9 };
  app.get("/api/pickup-agent/orders", (_q, r) => send(r, pOrders.map(({ qr, otp, ...o }) => o)));
  app.get("/api/pickup-agent/stats", (_q, r) => send(r, { totalVerifications: 412, verificationsToday: 9, verificationsThisMonth: 187, pendingOrders: 2, zoneName: "Accra Mall pickup station", shift }));
  app.get("/api/pickup-agent/shift", (_q, r) => send(r, shift));
  app.post("/api/pickup-agent/shift/start", (_q, r) => { shift = { onShift: true, startedAt: new Date().toISOString(), verificationsThisShift: 0 }; send(r, shift); });
  app.post("/api/pickup-agent/shift/end", (_q, r) => { const summary = { ...shift, endedAt: new Date().toISOString() }; shift = { onShift: false, startedAt: null, verificationsThisShift: 0 }; send(r, { onShift: false, summary }); });
  app.post("/api/pickup-agent/pickup/verify", (q, r) => { const o = pOrders.find((x) => x.status === "ready" && ((q.body.qrCode && q.body.qrCode === x.qr) || (q.body.otp && q.body.otp === x.otp))); if (!o) return r.status(404).json({ error: "No order ready for pickup at your station matches this code." }); o.status = "completed"; send(r, { success: true, order: { id: o.id, orderNumber: o.orderNumber, total: o.total, items: o.items } }); });
  app.get("/api/notifications/unread-count", (_q, r) => send(r, { count: 1 }));
}

app.get("/api/health", (_q, r) => send(r, { status: "ok", database: "mock" }));
app.get("/api/maintenance/status", (_q, r) => send(r, { isMaintenanceMode: false, isAutoMaintenance: false, maintenanceMessage: null, maintenanceScheduledEnd: null }));
app.get(["/api/public/platform-settings", "/api/platform-settings", "/api/settings"], (_q, r) => send(r, settings));
app.get("/api/public/analytics-config", (_q, r) => send(r, {}));
app.get("/api/auth/me", (_q, r) => r.status(401).json({ error: "Not authenticated" }));
app.get("/api/categories", (_q, r) => send(r, categories));
app.get("/api/stores", (_q, r) => send(r, stores));
app.get("/api/stores/:id", (q, r) => { const s = stores.find((x) => x.id === q.params.id); s ? send(r, s) : r.status(404).json({ error: "Store not found" }); });
app.get("/api/products", (q, r) => {
  let list = visibleProducts();
  if (q.query.storeId) list = list.filter((p) => p.storeId === q.query.storeId);
  if (q.query.categoryId) list = list.filter((p) => p.categoryId === q.query.categoryId);
  send(r, list);
});
const variantsFor = (id) => id === "p1" ? [
  { id: "v1", productId: "p1", color: "Burgundy", size: "M,L,XL", stock: 5, images: [img("Burgundy_velvet_abaya_with_pearls_c19f2d40.png")] },
  { id: "v2", productId: "p1", color: "Navy", size: "S,M", stock: 3, images: [img("Navy_blue_embroidered_modest_dress_aa08f435.png")] },
] : id === "p8" ? [ { id: "v8", productId: "p8", color: "Black", size: "M,L", stock: 6, images: [img("Leather_jacket_product_photo_999cea00.png")] } ] : [];
app.get("/api/products/:id/variants", (q, r) => send(r, variantsFor(q.params.id)));
// Custom orders (in-memory, mirrors server/customOrderRoutes.ts shapes).
const NOW = Date.now();
const coSettings = { enabled: true, pieces: ["Kaba and slit", "Abaya", "Bridal gown"], measurements: ["Bust", "Waist", "Hips", "Full length"], minDays: 7, maxDays: 14, startingPrice: 350, note: "Send clear photos." };
const coPhotos = [products[0]?.images?.[0], products[1]?.images?.[0]].filter(Boolean);
const coList = [
  { id: "co1", referenceCode: "CO-48213", status: "sent", piece: "Abaya", forWhom: "Women", occasion: "Wedding", description: "Burgundy velvet abaya like the first photo, pearl detail on the sleeves, long and loose.", fabric: "shop", colour: "Burgundy", photos: coPhotos, usualSize: "M", unit: "in", measurements: { Bust: "36", Waist: "30", Hips: "40" }, helpMeasuring: false, fitNotes: null, neededBy: "2026-12-20", deliveryAddress: "12 Lagos Ave, East Legon", deliveryCity: "Accra", deliveryPhone: "0240000000", createdAt: new Date(NOW - 6 * 60e3).toISOString(), updatedAt: new Date(NOW - 6 * 60e3).toISOString(), buyerName: "Abena K.", deliveryArea: "Accra", store: { id: stores[0].id, name: stores[0].name, logo: null }, measurementNames: coSettings.measurements },
  { id: "co2", referenceCode: "CO-47110", status: "quoted", piece: "Kaba and slit", forWhom: "Women", occasion: "Church", description: "Kente kaba and slit, puff sleeves.", fabric: "buyer", colour: "Gold and green", photos: coPhotos.slice(1), usualSize: "L", unit: "in", measurements: { Bust: "40", Waist: "34" }, neededBy: "2026-12-24", deliveryAddress: "Adum", deliveryCity: "Kumasi", deliveryPhone: "0240000001", quotePrice: "850.00", quoteDeliveryFee: "25.00", quoteReadyBy: "2026-12-18", quoteNote: "We'll make the sleeves slightly fitted at the wrist.", quotedAt: new Date(NOW - 3600e3).toISOString(), quoteExpiresAt: new Date(NOW + 2 * 86400e3).toISOString(), processingFee: 17.47, payTotal: 892.47, createdAt: new Date(NOW - 86400e3).toISOString(), updatedAt: new Date(NOW - 3600e3).toISOString(), buyerName: "Efua A.", deliveryArea: "Kumasi", store: { id: stores[0].id, name: stores[0].name, logo: null }, measurementNames: coSettings.measurements },
];
app.get("/api/stores/:id/custom-order-info", (q, r) => send(r, { ...coSettings, storeId: q.params.id, storeName: stores[0].name, storeLogo: null }));
app.get("/api/seller/custom-order-settings", (_q, r) => send(r, coSettings));
app.get("/api/seller/custom-orders", (_q, r) => send(r, coList));
app.get("/api/custom-orders/mine", (_q, r) => send(r, coList));
app.get("/api/custom-orders/:id", (q, r) => { const o = coList.find((x) => x.id === q.params.id); if (!o) return r.status(404).json({ error: "Custom order not found." }); send(r, o); });
app.post("/api/upload/image", (q, r) => { q.resume(); q.on("end", () => send(r, { url: products[2]?.images?.[0] || "https://res.cloudinary.com/demo/image/upload/sample.jpg" })); });
app.post("/api/custom-orders", express.json(), (q, r) => send(r, { id: "co1", referenceCode: "CO-48213" }));
app.put("/api/seller/custom-order-settings", express.json(), (q, r) => { Object.assign(coSettings, q.body); send(r, coSettings); });
app.post("/api/custom-orders/:id/:action", express.json(), (q, r) => { const o = coList.find((x) => x.id === q.params.id); if (!o) return r.status(404).end(); if (q.params.action === "quote") Object.assign(o, { status: "quoted", quotePrice: q.body.price, quoteReadyBy: q.body.readyBy }); if (q.params.action === "accept") return send(r, { orderId: "o1" }); send(r, { ok: true }); });
// Video link check (mirrors the server: allowed sites only, short links expanded).
app.get("/api/video-link/check", (q, r) => { const u = String(q.query.url || ""); const m = u.match(/https?:\/\/\S+/); const link = m ? m[0] : u; if (!/(tiktok\.com|youtube\.com|youtu\.be|instagram\.com|facebook\.com|fb\.watch|vimeo\.com)/.test(link)) return r.status(400).json({ error: "Paste a link from TikTok, YouTube, Instagram, Facebook or Vimeo." }); send(r, { url: link.includes("vm.tiktok.com") ? "https://www.tiktok.com/@amira/video/7312345678901234567" : link.split("?si=")[0], provider: "x" }); });
// Product video samples: p1 a YouTube link, p2 a TikTok link (MOCK_VIDEO=1).
if (process.env.MOCK_VIDEO === "1") { products[0].video = "https://www.youtube.com/watch?v=dQw4w9WgXcQ"; products[1].video = "https://www.tiktok.com/@amira/video/7312345678901234567"; }
app.get("/api/products/:id", (q, r) => { const p = products.find((x) => x.id === q.params.id); p ? send(r, p) : r.status(404).json({ error: "Not found" }); });
app.get("/api/homepage/featured-products", (_q, r) => send(r, visibleProducts().slice(0, 8)));
app.get("/api/homepage/new-arrivals", (_q, r) => send(r, [...visibleProducts()].reverse().slice(0, 8)));
app.get("/api/hero-banners", (_q, r) => send(r, heroBanners));
app.get("/api/homepage/promotional", (_q, r) => send(r, []));
app.get("/api/footer-pages", (_q, r) => send(r, [{ id: "fp1", title: "About us", slug: "about-us", section: "company", isActive: true, displayOrder: 1, content: "<h2>Who we are</h2><p>KiyuMart brings verified Ghanaian fashion shops together in one place. Every seller is checked before they can sell.</p><h2>How delivery works</h2><ul><li>Shops pack your order</li><li>We send it by bus, rider or pickup point</li></ul>" }]));
app.get("/api/stores/quotes", (_q, r) => send(r, {}));
app.get("/api/wishlist", (_q, r) => r.status(401).json({ error: "Not authenticated" }));
app.get("/api/cart", (_q, r) => r.status(401).json({ error: "Not authenticated" }));
// Everything else: harmless empty result, logged so gaps are visible.
app.use("/api", (q, r) => { unknown.add(`${q.method} ${q.path}`); q.method === "GET" ? send(r, []) : r.status(403).json({ error: "Mock API: writes disabled" }); });
process.on("SIGTERM", () => { console.log("Unhandled mock paths:", [...unknown].join(", ")); process.exit(0); });
app.listen(5000, () => console.log(`mock API on :5000 mode=${MODE} isMultiVendor=${isMultiVendor} shopDisplayMode=${shopDisplayMode}`));
