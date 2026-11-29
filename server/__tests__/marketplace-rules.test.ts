// Owner rules (28 Nov 2026): buyers and sellers deal only through KiyuMart.
// - Public text can't carry phone numbers, emails, links or chat handles.
// - Sellers see the buyer's phone only on paid, open orders (never email).
// - Buyers and sellers can't message each other; Support stays open.
// - Sellers complete only their own shop-pickup orders.
import { findContactInfo, maskContactInfo } from "../../shared/contactFilter";
import { limitBuyerContactForSeller, sellerMaySeeBuyerPhone } from "../buyerContact";
import { assertCanTransition } from "../services/orderStateMachine";

let failures = 0;
const check = (ok: boolean, msg: string) => { if (ok) console.log(`  ✓ ${msg}`); else { failures++; console.error(`  ✗ ${msg}`); } };

console.log("contact filter");
check(findContactInfo("call me 0241234567").includes("phone number"), "Ghana mobile number found");
check(findContactInfo("+233 24 123 4567").includes("phone number"), "+233 number found");
check(findContactInfo("chat on whatsapp").length > 0, "WhatsApp mention found");
check(findContactInfo("www.myshop.com").includes("link"), "link found");
check(findContactInfo("me@x.com").includes("email address"), "email found");
check(findContactInfo("Sizes 36 38 40 42 44").length === 0, "size lists are fine");
check(findContactInfo("Price GH₵ 1,200.00, 100% cotton").length === 0, "prices are fine");
check(findContactInfo("Great quality, fast delivery!").length === 0, "normal review is fine");
check(maskContactInfo("ring 0241234567 thanks") === "ring [removed] thanks", "phone number masked");

console.log("buyer contact for sellers");
check(sellerMaySeeBuyerPhone({ paymentStatus: "completed", status: "processing" }), "paid open order → phone visible");
check(!sellerMaySeeBuyerPhone({ paymentStatus: "pending", status: "pending" }), "unpaid → hidden");
check(!sellerMaySeeBuyerPhone({ paymentStatus: "completed", status: "completed" }), "finished → hidden");
const limited = limitBuyerContactForSeller({ paymentStatus: "completed", status: "ready", deliveryPhone: "+233241234567", buyer: { email: "b@x.com", phone: "0241234567" } });
check(limited.deliveryPhone === "+233241234567" && limited.buyer.phone === "0241234567", "phone kept on paid open order");
check(limited.buyer.email === null, "buyer email never shown");
const closed = limitBuyerContactForSeller({ paymentStatus: "completed", status: "delivered", deliveryPhone: "+233241234567", buyer: { email: "b@x.com", phone: "0241234567" } });
check(closed.deliveryPhone === null && closed.buyer.phone === null, "phone removed after delivery");

console.log("shop pickup handover");
const order = (extra: any) => ({ id: "o1", status: "ready", deliveryMethod: "pickup", paymentStatus: "completed", sellerId: "s1", deliveryZoneId: null, ...extra }) as any;
const can = (o: any, to: string, role: string, actor = "s1") => {
  try { const r: any = assertCanTransition({ order: o, targetStatus: to as any, actorId: actor, actorRole: role as any }); return r?.valid !== false && r?.allowed !== false; } catch { return false; }
};
check(can(order({}), "completed", "seller"), "seller completes own shop pickup (ready)");
check(can(order({ status: "packaged" }), "completed", "seller"), "seller completes own shop pickup (packaged)");
check(!can(order({}), "completed", "seller", "s2"), "another seller cannot");
check(!can(order({ deliveryZoneId: "station-1" }), "completed", "seller"), "pickup-point orders stay with the pickup agent");
check(!can(order({ paymentStatus: "pending" }), "completed", "seller"), "unpaid order cannot be handed over");

if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
console.log("\nall marketplace rule checks passed");
