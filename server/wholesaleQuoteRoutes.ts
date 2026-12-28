import { randomBytes } from "node:crypto";
import type { Express, Response } from "express";
import { requireAuth, type AuthRequest } from "./auth";
import { storage } from "./storage";
import { processingFeeFor, shortName, stripContactDetails } from "./customOrders";
import { sendApiError } from "./utils/apiError";
import { effectiveWholesaleQuoteStatus, isValidWholesaleQuantity, parseWholesaleMoney } from "./wholesaleQuoteRules";

type Notify = (userId: string, type: "order" | "system", title: string, message: string, metadata?: Record<string, any>) => Promise<void>;
const QUOTE_HOLD_DAYS = 3;
const PAID = new Set(["paid", "success", "completed"]);
const cleanText = (value: unknown, max: number) => stripContactDetails(value, max);
export function registerWholesaleQuoteRoutes(app: Express, notify: Notify) {
  const safeNotify = (...args: Parameters<Notify>) => notify(...args).catch(() => undefined);
  const recentByBuyer = new Map<string, number[]>();

  async function loadRequest(req: AuthRequest, res: Response) {
    const request = await storage.getWholesaleQuoteRequest(String(req.params.id));
    if (!request || (request.buyerId !== req.user!.id && request.sellerId !== req.user!.id)) {
      res.status(404).json({ error: "Wholesale quote not found." });
      return null;
    }
    const order = request.orderId ? await storage.getOrder(request.orderId) : null;
    const hasActiveOrder = Boolean(order && !["cancelled", "canceled", "refunded"].includes(String(order.status || "").toLowerCase()));
    return {
      request,
      isBuyer: request.buyerId === req.user!.id,
      isSeller: request.sellerId === req.user!.id,
      status: effectiveWholesaleQuoteStatus(request, Boolean(order && PAID.has(String(order.paymentStatus || "").toLowerCase())), Date.now(), hasActiveOrder),
      order,
    };
  }

  async function shape(request: any, status: string, viewer: "buyer" | "seller") {
    const [product, buyer, store] = await Promise.all([
      storage.getProduct(request.productId),
      viewer === "seller" ? storage.getUser(request.buyerId) : Promise.resolve(undefined),
      request.storeId ? storage.getStore(request.storeId) : Promise.resolve(undefined),
    ]);
    const result: Record<string, any> = {
      id: request.id,
      referenceCode: request.referenceCode,
      status,
      quantity: request.quantity,
      selectedColor: request.selectedColor,
      selectedSize: request.selectedSize,
      buyerNote: request.buyerNote,
      quotePrice: request.quotePrice,
      quoteDeliveryFee: request.quoteDeliveryFee,
      quoteNote: request.quoteNote,
      quotedAt: request.quotedAt,
      quoteExpiresAt: request.quoteExpiresAt,
      declineReason: request.declineReason,
      orderId: request.orderId,
      createdAt: request.createdAt,
      updatedAt: request.updatedAt,
      product: product ? {
        id: product.id,
        name: product.name,
        images: product.images,
        price: product.price,
        stock: product.stock,
      } : null,
    };
    if (viewer === "seller") {
      result.buyerName = shortName(buyer?.name);
      result.storeName = store?.name || null;
    } else {
      result.store = store ? { id: store.id, name: store.name, logo: store.logo } : null;
      if (request.quotePrice) {
        const subtotal = Number(request.quotePrice);
        const delivery = Number(request.quoteDeliveryFee || 0);
        const settings: any = await storage.getPlatformSettings();
        const processingFee = processingFeeFor(subtotal + delivery, Number(settings?.processingFeePercent ?? 1.95));
        result.processingFee = processingFee;
        result.payTotal = Math.round((subtotal + delivery + processingFee) * 100) / 100;
      }
    }
    return result;
  }

  app.post("/api/wholesale-quotes", requireAuth, async (req: AuthRequest, res) => {
    try {
      const buyerId = req.user!.id;
      const now = Date.now();
      const recent = (recentByBuyer.get(buyerId) || []).filter((time) => now - time < 3600_000);
      if (recent.length >= 5) return res.status(429).json({ error: "You've sent a lot of requests. Please try again in an hour." });

      const product = await storage.getProduct(String(req.body?.productId || ""));
      if (!product || !product.isActive || !product.wholesaleEnabled) return res.status(404).json({ error: "Wholesale quotes aren't available for this product." });
      if (product.sellerId === buyerId) return res.status(400).json({ error: "You can't request a quote from your own shop." });
      const quantity = Number(req.body?.quantity);
      const minimum = Math.max(2, Number(product.wholesaleMinQuantity) || 10);
      if (!isValidWholesaleQuantity(req.body?.quantity, minimum)) {
        return res.status(400).json({ error: `Enter a quantity from ${minimum} to 10,000.` });
      }
      const variants = await storage.getProductVariants(product.id);
      const variantId = String(req.body?.variantId || "").trim();
      const selectedVariant = variantId ? variants.find((variant) => variant.id === variantId) : undefined;
      if (variants.length > 0 && !variantId) return res.status(400).json({ error: "Choose a product option before requesting a wholesale quote." });
      if (variantId && !selectedVariant) return res.status(400).json({ error: "That product option is no longer available. Refresh and try again." });
      const selectedVariantSizeOptions = String(selectedVariant?.size || "").split(",").map((size) => size.trim()).filter(Boolean);
      const requestedSize = String(req.body?.selectedSize || "").trim();
      if (selectedVariantSizeOptions.length > 1 && !requestedSize) return res.status(400).json({ error: "Choose a size before requesting a wholesale quote." });
      if (requestedSize && !selectedVariantSizeOptions.some((size) => size.toLowerCase() === requestedSize.toLowerCase())) {
        return res.status(400).json({ error: "That size is not available in the selected option." });
      }
      const buyerNote = cleanText(req.body?.buyerNote, 1000);
      const request = await storage.createWholesaleQuoteRequest({
        referenceCode: `WQ-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`,
        productId: product.id,
        variantId: selectedVariant?.id || null,
        selectedColor: selectedVariant?.color || null,
        selectedSize: requestedSize || (selectedVariantSizeOptions.length === 1 ? selectedVariantSizeOptions[0] : null),
        storeId: product.storeId,
        sellerId: product.sellerId,
        buyerId,
        quantity,
        buyerNote: buyerNote || null,
        status: "sent",
      });
      recent.push(now);
      recentByBuyer.set(buyerId, recent);

      const buyer = await storage.getUser(buyerId);
      void safeNotify(product.sellerId, "order", "New wholesale quote request",
        `${shortName(buyer?.name)} requested a quote for ${quantity} × ${product.name}.`,
        { link: `/seller/wholesale-quotes/${request.id}`, wholesaleQuoteId: request.id });
      res.status(201).json({ id: request.id, referenceCode: request.referenceCode });
    } catch (error) {
      sendApiError(res, error);
    }
  });

  app.get("/api/wholesale-quotes/mine", requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await storage.listWholesaleQuoteRequests({ buyerId: req.user!.id });
      const result = [];
      for (const request of rows) {
        const order = request.orderId ? await storage.getOrder(request.orderId) : null;
        const hasActiveOrder = Boolean(order && !["cancelled", "canceled", "refunded"].includes(String(order.status || "").toLowerCase()));
        result.push(await shape(request, effectiveWholesaleQuoteStatus(request, Boolean(order && PAID.has(String(order.paymentStatus || "").toLowerCase())), Date.now(), hasActiveOrder), "buyer"));
      }
      res.json(result);
    } catch (error) {
      sendApiError(res, error);
    }
  });

  app.get("/api/seller/wholesale-quotes", requireAuth, async (req: AuthRequest, res) => {
    try {
      if (String(req.user?.role || "").toLowerCase() !== "seller") return res.status(403).json({ error: "Only sellers can view wholesale quote requests." });
      const rows = await storage.listWholesaleQuoteRequests({ sellerId: req.user!.id });
      const result = [];
      for (const request of rows) {
        const order = request.orderId ? await storage.getOrder(request.orderId) : null;
        const hasActiveOrder = Boolean(order && !["cancelled", "canceled", "refunded"].includes(String(order.status || "").toLowerCase()));
        result.push(await shape(request, effectiveWholesaleQuoteStatus(request, Boolean(order && PAID.has(String(order.paymentStatus || "").toLowerCase())), Date.now(), hasActiveOrder), "seller"));
      }
      res.json(result);
    } catch (error) {
      sendApiError(res, error);
    }
  });

  app.get("/api/wholesale-quotes/:id", requireAuth, async (req: AuthRequest, res) => {
    try {
      const loaded = await loadRequest(req, res);
      if (!loaded) return;
      res.json(await shape(loaded.request, loaded.status, loaded.isSeller ? "seller" : "buyer"));
    } catch (error) {
      sendApiError(res, error);
    }
  });

  app.post("/api/wholesale-quotes/:id/quote", requireAuth, async (req: AuthRequest, res) => {
    try {
      const loaded = await loadRequest(req, res);
      if (!loaded) return;
      if (!loaded.isSeller) return res.status(403).json({ error: "Only the seller can send a quote." });
      if (loaded.order || !["sent", "expired"].includes(loaded.status)) return res.status(400).json({ error: "This request is closed." });
      const quotePrice = parseWholesaleMoney(req.body?.quotePrice);
      const deliveryFee = req.body?.deliveryFee === "" || req.body?.deliveryFee == null ? 0 : parseWholesaleMoney(req.body.deliveryFee);
      if (quotePrice === null || quotePrice <= 0 || deliveryFee === null || deliveryFee < 0) {
        return res.status(400).json({ error: "Enter a valid product total and delivery fee." });
      }
      const quoteNote = cleanText(req.body?.quoteNote, 500);
      await storage.updateWholesaleQuoteRequest(loaded.request.id, {
        status: "quoted",
        quotePrice: quotePrice.toFixed(2),
        quoteDeliveryFee: deliveryFee.toFixed(2),
        quoteNote: quoteNote || null,
        quotedAt: new Date(),
        quoteExpiresAt: new Date(Date.now() + QUOTE_HOLD_DAYS * 86400000),
      });
      void safeNotify(loaded.request.buyerId, "order", "Your wholesale quote is ready",
        `The seller sent a quote for ${loaded.request.quantity} × ${loaded.request.productId ? (await storage.getProduct(loaded.request.productId))?.name || "your item" : "your item"}.`,
        { link: `/wholesale-quotes/${loaded.request.id}`, wholesaleQuoteId: loaded.request.id });
      res.json({ ok: true });
    } catch (error) {
      sendApiError(res, error);
    }
  });

  app.post("/api/wholesale-quotes/:id/decline", requireAuth, async (req: AuthRequest, res) => {
    try {
      const loaded = await loadRequest(req, res);
      if (!loaded) return;
      if (!loaded.isSeller) return res.status(403).json({ error: "Only the seller can decline this request." });
      if (loaded.order || !["sent", "expired"].includes(loaded.status)) return res.status(400).json({ error: "This request is closed." });
      const reason = cleanText(req.body?.reason, 300);
      await storage.updateWholesaleQuoteRequest(loaded.request.id, { status: "declined", declineReason: reason || null });
      void safeNotify(loaded.request.buyerId, "order", "Wholesale request declined",
        `The seller can't fulfill your request (${loaded.request.referenceCode}).`,
        { link: `/wholesale-quotes/${loaded.request.id}`, wholesaleQuoteId: loaded.request.id });
      res.json({ ok: true });
    } catch (error) {
      sendApiError(res, error);
    }
  });

  app.post("/api/wholesale-quotes/:id/cancel", requireAuth, async (req: AuthRequest, res) => {
    try {
      const loaded = await loadRequest(req, res);
      if (!loaded) return;
      if (!loaded.isBuyer) return res.status(403).json({ error: "Only the buyer can close this request." });
      if (loaded.order) return res.status(400).json({ error: "This request already has a checkout. Use the order page for help." });
      if (!["sent", "quoted", "expired"].includes(loaded.status)) return res.status(400).json({ error: "This request is already closed." });
      await storage.updateWholesaleQuoteRequest(loaded.request.id, { status: "cancelled" });
      res.json({ ok: true });
    } catch (error) {
      sendApiError(res, error);
    }
  });

  app.post("/api/wholesale-quotes/:id/accept", requireAuth, async (req: AuthRequest, res) => {
    try {
      const loaded = await loadRequest(req, res);
      if (!loaded) return;
      const { request } = loaded;
      if (!loaded.isBuyer) return res.status(403).json({ error: "Only the buyer can accept this quote." });
      if (loaded.order && PAID.has(String(loaded.order.paymentStatus || "").toLowerCase())) return res.json({ orderId: loaded.order.id, paid: true });
      if (loaded.order && !["cancelled", "canceled", "refunded"].includes(String(loaded.order.status || "").toLowerCase())) {
        return res.json({ orderId: loaded.order.id });
      }
      if (loaded.status !== "quoted") return res.status(400).json({ error: loaded.status === "expired" ? "This quote has expired. Ask the seller for a new one." : "There is no quote to accept yet." });

      const deliveryAddress = cleanText(req.body?.deliveryAddress, 500);
      const deliveryCity = cleanText(req.body?.deliveryCity, 100);
      const deliveryPhone = String(req.body?.deliveryPhone || "").replace(/[^\d+]/g, "").slice(0, 20);
      if (deliveryAddress.length < 5 || !deliveryCity || deliveryPhone.length < 7) {
        return res.status(400).json({ error: "Enter a valid delivery address, city and phone number to continue." });
      }
      const product = await storage.getProduct(request.productId);
      if (!product || !product.isActive) return res.status(400).json({ error: "This product is no longer available." });
      const subtotal = Number(request.quotePrice || 0);
      const deliveryFee = Number(request.quoteDeliveryFee || 0);
      const settings: any = await storage.getPlatformSettings();
      const processingFee = processingFeeFor(subtotal + deliveryFee, Number(settings?.processingFeePercent ?? 1.95));
      const total = Math.round((subtotal + deliveryFee + processingFee) * 100) / 100;
      const unitPrice = (subtotal / request.quantity).toFixed(2);
      const order = await storage.createOrder({
        buyerId: request.buyerId,
        sellerId: request.sellerId,
        storeId: request.storeId,
        status: "pending" as any,
        deliveryMethod: "rider" as any,
        deliveryAddress,
        deliveryCity,
        deliveryPhone,
        deliveryFee: deliveryFee.toFixed(2),
        subtotal: subtotal.toFixed(2),
        processingFee: processingFee.toFixed(2),
        total: total.toFixed(2),
        currency: "GHS",
        paymentStatus: "pending",
      } as any, [{
        productId: product.id,
        quantity: request.quantity,
        price: unitPrice,
        total: subtotal.toFixed(2),
        variantId: request.variantId,
        selectedColor: request.selectedColor,
        selectedSize: request.selectedSize,
      }]);

      await storage.updateWholesaleQuoteRequest(request.id, { orderId: order.id });
      res.json({ orderId: order.id });
    } catch (error) {
      sendApiError(res, error);
    }
  });
}
