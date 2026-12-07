/**
 * "Place a custom order" endpoints (6 Dec 2026). Rules live in ./customOrders.
 *
 * Buyer:  GET /api/stores/:id/custom-order-info, POST /api/custom-orders,
 *         GET /api/custom-orders/mine, GET /api/custom-orders/:id,
 *         PATCH /api/custom-orders/:id/details, POST /api/custom-orders/:id/cancel,
 *         POST /api/custom-orders/:id/accept  -> { orderId } then /payment/:orderId
 * Seller: GET/PUT /api/seller/custom-order-settings, GET /api/seller/custom-orders,
 *         POST /api/custom-orders/:id/quote | /ask | /decline
 *
 * Buyer and shop never see each other's contact details here: the shop sees the
 * buyer's first name, area and request; full delivery details come with the paid
 * order, like any other order.
 */
import type { Express, Response } from "express";
import { requireAuth, type AuthRequest } from "./auth";
import { storage } from "./storage";
import { sendApiError } from "./utils/apiError";
import {
  QUOTE_HOLD_DAYS,
  effectiveStatus,
  makeReferenceCode,
  normalizeSettings,
  processingFeeFor,
  publicSettings,
  shortName,
  stripContactDetails,
  validateQuote,
  validateRequest,
} from "./customOrders";

type Notify = (userId: string, type: "order" | "system", title: string, message: string, metadata?: Record<string, any>) => Promise<void>;

const role = (req: AuthRequest) => String(req.user?.role || "").toLowerCase().replace(/[\s-]+/g, "_");
const isStaff = (req: AuthRequest) => ["admin", "super_admin"].includes(role(req));
const PAID = new Set(["paid", "success", "completed"]);

async function orderPaid(orderId?: string | null) {
  if (!orderId) return false;
  const order: any = await storage.getOrder(orderId).catch(() => null);
  return Boolean(order && PAID.has(String(order.paymentStatus || "").toLowerCase()));
}

/** What the buyer sees: everything they sent plus the shop's reply. */
function forBuyer(r: any, store: any, status: string) {
  return {
    id: r.id, referenceCode: r.referenceCode, status, piece: r.piece, forWhom: r.forWhom, occasion: r.occasion,
    description: r.description, fabric: r.fabric, colour: r.colour, photos: r.photos, usualSize: r.usualSize,
    unit: r.unit, measurements: r.measurements, helpMeasuring: r.helpMeasuring, fitNotes: r.fitNotes,
    neededBy: r.neededBy, deliveryAddress: r.deliveryAddress, deliveryCity: r.deliveryCity, deliveryPhone: r.deliveryPhone,
    quotePrice: r.quotePrice, quoteDeliveryFee: r.quoteDeliveryFee, quoteReadyBy: r.quoteReadyBy, quoteNote: r.quoteNote,
    quotedAt: r.quotedAt, quoteExpiresAt: r.quoteExpiresAt, detailsItems: r.detailsItems, detailsMessage: r.detailsMessage,
    declineReason: r.declineReason, orderId: r.orderId, createdAt: r.createdAt, updatedAt: r.updatedAt,
    store: store ? { id: store.id, name: store.name, logo: store.logo } : null,
  };
}

/** What the shop sees: the request, the buyer's first name and area, never their phone or address. */
function forSeller(r: any, buyer: any, status: string, paid: boolean) {
  const view: any = forBuyer(r, null, status);
  delete view.deliveryAddress;
  delete view.deliveryPhone;
  view.buyerName = shortName(buyer?.name);
  view.deliveryArea = r.deliveryCity || null;
  view.orderId = paid ? r.orderId : null;
  return view;
}

export function registerCustomOrderRoutes(app: Express, notify: Notify) {
  const safeNotify = (...args: Parameters<Notify>) => notify(...args).catch(() => undefined);

  // ── Public: is this shop taking custom orders, and what does it make? ──
  app.get("/api/stores/:id/custom-order-info", async (req, res: Response) => {
    try {
      const store = await storage.getStoreCustomOrderSettings(String(req.params.id));
      if (!store || store.isActive === false) return res.json({ enabled: false });
      res.json({ ...publicSettings(store.settings as any), storeId: store.id, storeName: store.name, storeLogo: store.logo });
    } catch (error) {
      sendApiError(res, error);
    }
  });

  // ── Seller settings ──
  app.get("/api/seller/custom-order-settings", requireAuth, async (req: AuthRequest, res) => {
    try {
      const store = await storage.getStoreByPrimarySeller(req.user!.id);
      if (!store) return res.status(404).json({ error: "Set up your shop first." });
      res.json(normalizeSettings((store as any).customOrderSettings || {}));
    } catch (error) {
      sendApiError(res, error);
    }
  });

  app.put("/api/seller/custom-order-settings", requireAuth, async (req: AuthRequest, res) => {
    try {
      if (role(req) !== "seller") return res.status(403).json({ error: "Only sellers can change this." });
      const store = await storage.getStoreByPrimarySeller(req.user!.id);
      if (!store) return res.status(404).json({ error: "Set up your shop first." });
      const settings = normalizeSettings(req.body || {});
      if (settings.enabled && settings.pieces.length === 0) {
        return res.status(400).json({ error: "Add at least one piece you make before turning this on." });
      }
      await storage.setStoreCustomOrderSettings(store.id, settings);
      res.json(settings);
    } catch (error) {
      sendApiError(res, error);
    }
  });

  // ── Buyer sends a request ──
  const recentByBuyer = new Map<string, number[]>();
  app.post("/api/custom-orders", requireAuth, async (req: AuthRequest, res) => {
    try {
      const buyerId = req.user!.id;
      const now = Date.now();
      const recent = (recentByBuyer.get(buyerId) || []).filter((t) => now - t < 3600_000);
      if (recent.length >= 5) return res.status(429).json({ error: "You've sent a lot of requests. Please try again in an hour." });

      const store = await storage.getStoreCustomOrderSettings(String(req.body?.storeId || ""));
      if (!store || store.isActive === false || !store.primarySellerId) return res.status(404).json({ error: "Shop not found." });
      if (store.primarySellerId === buyerId) return res.status(400).json({ error: "You can't order from your own shop." });
      const checked = validateRequest(req.body, (store.settings || {}) as any);
      if ("error" in checked) return res.status(400).json({ error: checked.error });

      let created: any = null;
      for (let i = 0; i < 4 && !created; i++) {
        try {
          created = await storage.createCustomOrderRequest({
            ...checked.value,
            referenceCode: makeReferenceCode(),
            storeId: store.id,
            sellerId: store.primarySellerId,
            buyerId,
            status: "sent",
          } as any);
        } catch (e: any) {
          if (!/unique|duplicate/i.test(String(e?.message))) throw e;
        }
      }
      if (!created) throw new Error("Could not create a reference code");
      recent.push(now);
      recentByBuyer.set(buyerId, recent);

      const buyerUser: any = await storage.getUser(buyerId).catch(() => null);
      void safeNotify(store.primarySellerId, "order", "New custom order request",
        `${shortName(buyerUser?.name)} would like a ${created.piece.toLowerCase()} made. Send them a price.`,
        { link: `/seller/custom-orders/${created.id}`, customOrderId: created.id });
      res.status(201).json({ id: created.id, referenceCode: created.referenceCode });
    } catch (error) {
      sendApiError(res, error);
    }
  });

  app.get("/api/custom-orders/mine", requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await storage.listCustomOrderRequests({ buyerId: req.user!.id });
      const storeCache = new Map<string, any>();
      const out = [];
      for (const r of rows) {
        if (!storeCache.has(r.storeId)) storeCache.set(r.storeId, await storage.getStoreCustomOrderSettings(r.storeId));
        out.push(forBuyer(r, storeCache.get(r.storeId), effectiveStatus(r, await orderPaid(r.orderId))));
      }
      res.json(out);
    } catch (error) {
      sendApiError(res, error);
    }
  });

  app.get("/api/seller/custom-orders", requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await storage.listCustomOrderRequests({ sellerId: req.user!.id });
      const out = [];
      for (const r of rows) {
        const paid = await orderPaid(r.orderId);
        const buyer = await storage.getUser(r.buyerId).catch(() => null);
        out.push(forSeller(r, buyer, effectiveStatus(r, paid), paid));
      }
      res.json(out);
    } catch (error) {
      sendApiError(res, error);
    }
  });

  /** Loads a request and checks the person may see it. */
  async function load(req: AuthRequest, res: Response) {
    const r = await storage.getCustomOrderRequest(String(req.params.id));
    const me = req.user!.id;
    if (!r || (r.buyerId !== me && r.sellerId !== me && !isStaff(req))) {
      res.status(404).json({ error: "Custom order not found." });
      return null;
    }
    const paid = await orderPaid(r.orderId);
    return { r, paid, status: effectiveStatus(r, paid), isBuyer: r.buyerId === me, isSeller: r.sellerId === me };
  }

  app.get("/api/custom-orders/:id", requireAuth, async (req: AuthRequest, res) => {
    try {
      const got = await load(req, res);
      if (!got) return;
      const { r, paid, status, isBuyer } = got;
      if (isBuyer || isStaff(req)) {
        const store = await storage.getStoreCustomOrderSettings(r.storeId);
        let fees: Record<string, number> = {};
        if (r.quotePrice) {
          const price = Number(r.quotePrice), delivery = Number(r.quoteDeliveryFee || 0);
          const settings: any = await storage.getPlatformSettings();
          const processingFee = processingFeeFor(price + delivery, Number(settings?.processingFeePercent ?? 1.95));
          fees = { processingFee, payTotal: Math.round((price + delivery + processingFee) * 100) / 100 };
        }
        return res.json({ ...forBuyer(r, store, status), ...fees, measurementNames: normalizeSettings(store?.settings || {}).measurements });
      }
      const buyer = await storage.getUser(r.buyerId).catch(() => null);
      res.json(forSeller(r, buyer, status, paid));
    } catch (error) {
      sendApiError(res, error);
    }
  });

  // ── Seller replies ──
  app.post("/api/custom-orders/:id/quote", requireAuth, async (req: AuthRequest, res) => {
    try {
      const got = await load(req, res);
      if (!got) return;
      if (!got.isSeller) return res.status(403).json({ error: "Only the shop can send a price." });
      if (!["sent", "needs_details", "quoted"].includes(got.status)) return res.status(400).json({ error: "This request is closed." });
      const q = validateQuote(req.body);
      if ("error" in q) return res.status(400).json({ error: q.error });
      const row = await storage.updateCustomOrderRequest(got.r.id, {
        status: "quoted",
        quotePrice: q.value.price.toFixed(2),
        quoteDeliveryFee: q.value.deliveryFee.toFixed(2),
        quoteReadyBy: q.value.readyBy,
        quoteNote: q.value.note,
        quotedAt: new Date(),
        quoteExpiresAt: new Date(Date.now() + QUOTE_HOLD_DAYS * 86400000),
      });
      void safeNotify(got.r.buyerId, "order", "Your price is ready",
        `The shop sent a price of GH₵${q.value.price.toFixed(2)} for your ${got.r.piece.toLowerCase()} (${got.r.referenceCode}).`,
        { link: `/custom-orders/${got.r.id}`, customOrderId: got.r.id });
      res.json({ ok: true, status: row?.status });
    } catch (error) {
      sendApiError(res, error);
    }
  });

  app.post("/api/custom-orders/:id/ask", requireAuth, async (req: AuthRequest, res) => {
    try {
      const got = await load(req, res);
      if (!got) return;
      if (!got.isSeller) return res.status(403).json({ error: "Only the shop can ask for details." });
      if (!["sent", "needs_details", "quoted"].includes(got.status)) return res.status(400).json({ error: "This request is closed." });
      const items = (Array.isArray(req.body?.items) ? req.body.items : []).map((x: any) => stripContactDetails(x, 40)).filter(Boolean).slice(0, 10);
      const message = stripContactDetails(req.body?.message, 500);
      if (!items.length && !message) return res.status(400).json({ error: "Say what you need from the buyer." });
      await storage.updateCustomOrderRequest(got.r.id, { status: "needs_details", detailsItems: items, detailsMessage: message || null });
      void safeNotify(got.r.buyerId, "order", "The shop needs a few more details",
        `Add the details for your ${got.r.piece.toLowerCase()} (${got.r.referenceCode}) so they can send a price.`,
        { link: `/custom-orders/${got.r.id}`, customOrderId: got.r.id });
      res.json({ ok: true });
    } catch (error) {
      sendApiError(res, error);
    }
  });

  app.post("/api/custom-orders/:id/decline", requireAuth, async (req: AuthRequest, res) => {
    try {
      const got = await load(req, res);
      if (!got) return;
      if (!got.isSeller) return res.status(403).json({ error: "Only the shop can do this." });
      if (got.paid || got.r.orderId) return res.status(400).json({ error: "The buyer has started paying. Contact support to cancel." });
      await storage.updateCustomOrderRequest(got.r.id, { status: "declined", declineReason: stripContactDetails(req.body?.reason, 300) || null });
      void safeNotify(got.r.buyerId, "order", "The shop can't make this one",
        `Sorry, the shop can't make your ${got.r.piece.toLowerCase()} (${got.r.referenceCode}). Try another shop that makes it.`,
        { link: `/custom-orders/${got.r.id}`, customOrderId: got.r.id });
      res.json({ ok: true });
    } catch (error) {
      sendApiError(res, error);
    }
  });

  // ── Buyer actions ──
  app.patch("/api/custom-orders/:id/details", requireAuth, async (req: AuthRequest, res) => {
    try {
      const got = await load(req, res);
      if (!got) return;
      if (!got.isBuyer) return res.status(403).json({ error: "Only the buyer can change this request." });
      if (!["sent", "needs_details"].includes(got.status)) return res.status(400).json({ error: "This request can't be changed now." });
      const store = await storage.getStoreCustomOrderSettings(got.r.storeId);
      const merged = { ...got.r, ...req.body, piece: got.r.piece };
      const checked = validateRequest(merged, (store?.settings || {}) as any);
      if ("error" in checked) return res.status(400).json({ error: checked.error });
      await storage.updateCustomOrderRequest(got.r.id, { ...checked.value, status: "sent", detailsItems: null, detailsMessage: null } as any);
      void safeNotify(got.r.sellerId, "order", "Details added",
        `The buyer added the details you asked for on ${got.r.referenceCode}. You can send a price now.`,
        { link: `/seller/custom-orders/${got.r.id}`, customOrderId: got.r.id });
      res.json({ ok: true });
    } catch (error) {
      sendApiError(res, error);
    }
  });

  app.post("/api/custom-orders/:id/cancel", requireAuth, async (req: AuthRequest, res) => {
    try {
      const got = await load(req, res);
      if (!got) return;
      if (!got.isBuyer) return res.status(403).json({ error: "Only the buyer can do this." });
      if (got.paid) return res.status(400).json({ error: "This is already paid. Use the order page for help." });
      await storage.updateCustomOrderRequest(got.r.id, { status: "cancelled" });
      if (got.status === "quoted") {
        void safeNotify(got.r.sellerId, "order", "Price not accepted",
          `The buyer said no thanks to your price on ${got.r.referenceCode}.`, { link: `/seller/custom-orders/${got.r.id}` });
      }
      res.json({ ok: true });
    } catch (error) {
      sendApiError(res, error);
    }
  });

  /** Accepting the price creates a normal order; the buyer then pays on /payment/:orderId. */
  app.post("/api/custom-orders/:id/accept", requireAuth, async (req: AuthRequest, res) => {
    try {
      const got = await load(req, res);
      if (!got) return;
      const { r } = got;
      if (!got.isBuyer) return res.status(403).json({ error: "Only the buyer can accept the price." });
      if (got.paid) return res.json({ orderId: r.orderId, paid: true });
      if (got.status !== "quoted") return res.status(400).json({ error: got.status === "expired" ? "This price has expired. Ask the shop for a new one." : "There's no price to accept yet." });

      // Reuse an unpaid order already made for this price (e.g. payment window closed).
      if (r.orderId) {
        const existing: any = await storage.getOrder(r.orderId).catch(() => null);
        const st = String(existing?.status || "");
        if (existing && !["cancelled", "canceled", "refunded"].includes(st)) return res.json({ orderId: existing.id });
      }

      const price = Number(r.quotePrice || 0);
      const deliveryFee = Number(r.quoteDeliveryFee || 0);
      const settings: any = await storage.getPlatformSettings();
      const processingFee = processingFeeFor(price + deliveryFee, Number(settings?.processingFeePercent ?? 1.95));
      const total = Math.round((price + deliveryFee + processingFee) * 100) / 100;

      // A hidden placeholder product carries the piece on the order (never listed, never counted).
      const store = await storage.getStoreCustomOrderSettings(r.storeId);
      const photos = Array.isArray(r.photos) ? r.photos : [];
      const product = r.productId ? await storage.getProduct(r.productId) : null;
      const placeholder = product || await storage.createProduct({
        sellerId: r.sellerId,
        storeId: r.storeId,
        name: `Custom ${r.piece.toLowerCase()} · ${r.referenceCode}`,
        description: r.description,
        price: price.toFixed(2),
        images: photos.length ? photos.slice(0, 5) : (store?.logo ? [store.logo] : []),
        stock: 1000000,
        isActive: false,
        dynamicFields: { archived: true, archivedReason: "custom_order", customOrderId: r.id },
      } as any);

      const order: any = await storage.createOrder({
        buyerId: r.buyerId,
        sellerId: r.sellerId,
        status: "pending" as any,
        deliveryMethod: "rider" as any,
        deliveryAddress: r.deliveryAddress,
        deliveryCity: r.deliveryCity,
        deliveryPhone: r.deliveryPhone,
        deliveryFee: deliveryFee.toFixed(2),
        subtotal: price.toFixed(2),
        processingFee: processingFee.toFixed(2),
        total: total.toFixed(2),
        currency: "GHS",
        paymentStatus: "pending",
      } as any, [{ productId: placeholder.id, quantity: 1, price: price.toFixed(2), total: price.toFixed(2) } as any]);

      await storage.updateCustomOrderRequest(r.id, { orderId: order.id, productId: placeholder.id });
      res.json({ orderId: order.id });
    } catch (error) {
      sendApiError(res, error);
    }
  });
}
