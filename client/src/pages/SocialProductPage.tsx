import { goBack } from "@/lib/navigation";
import { displayOrderNumber } from "@/lib/orderNumber";
import { useState, useEffect, useCallback, useMemo } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { apiRequest, fetchApiJson, fetchSameOriginJson } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, ShoppingBag, ArrowLeft, ChevronLeft, ChevronRight, Star, Download, Share2, X, MapPin, Navigation, Phone, Mail, MessageSquare, CheckCircle2, Store, Truck } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  loadPaystackInlineScript,
  PaystackInlineService,
  resetPaystackGuard,
  verifyPublicPaystackPayment,
} from "@/lib/paystackInline";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { useSubpageDark } from "@/components/mobile/MobileSubpage";
import GuestMobileCheckout, { type GuestMomoSession, type GuestPaymentPrepared } from "@/pages/mobile/GuestMobileCheckout";
import type { CheckoutShopGroup } from "@/pages/mobile/MobileCheckout";
import { computeExactProcessingFee, resolveProcessingFeePercent } from "@/lib/cartTotals";
import type { SavedMobileDelivery } from "@/lib/deliveryLocation";
import type { MomoProvider } from "@/components/mobile/MobilePayScreens";
import { getPreOrderDeliveryEstimate, isPreOrderProduct } from "@shared/productAvailability";
import { loadImageAsPngDataUrl } from "@/lib/pdfReceipt";
import logoLight from "@assets/kiyumart_logo_light.png";

interface ProductModifier {
  id: string;
  name: string;
  options: { label: string; priceAdj: number }[];
  required: boolean;
  maxSelections: number;
}

interface SocialProduct {
  id: string;
  name: string;
  description: string;
  price: string;
  discount?: number | null;
  images: string[];
  dynamicFields?: Record<string, unknown> | null;
  slug: string;
  ratings: string;
  totalRatings: number;
  isActive: boolean;
  modifiers: ProductModifier[];
  store: {
    id: string;
    name: string;
    location?: string | null;
    logo: string | null;
    whatsappNumber: string | null;
    socialLinks: { instagram?: string; facebook?: string; tiktok?: string } | null;
    brandingConfig: { primaryColor?: string; accentColor?: string; logoOverride?: string; tagline?: string } | null;
  } | null;
  seller: { id: string; name: string } | null;
}

interface CompletedOrder {
  orderId: string;
  orderNumber: string;
  total: number;
  productName: string;
  quantity: number;
  storeName: string;
  date: string;
  address: string;
}

function ModifierGroup({ mod, selected, onChange }: {
  mod: ProductModifier;
  selected: string[];
  onChange: (labels: string[]) => void;
}) {
  const toggle = (label: string) => {
    if (mod.maxSelections === 1) {
      onChange(selected.includes(label) ? [] : [label]);
    } else {
      if (selected.includes(label)) {
        onChange(selected.filter((s) => s !== label));
      } else if (selected.length < mod.maxSelections) {
        onChange([...selected, label]);
      }
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">
        {mod.name}
        {mod.required && <span className="text-red-500 ml-1">*</span>}
        {mod.maxSelections > 1 && <span className="text-muted-foreground font-normal ml-1 text-xs">(up to {mod.maxSelections})</span>}
      </p>
      <div className="flex flex-wrap gap-2">
        {mod.options.map((opt) => (
          <button
            key={opt.label}
            type="button"
            onClick={() => toggle(opt.label)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              selected.includes(opt.label)
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border hover:bg-muted"
            }`}
          >
            {opt.label}
            {opt.priceAdj !== 0 && (
              <span className="ml-1 opacity-75">
                {opt.priceAdj > 0 ? `+` : ``}GHS {Math.abs(opt.priceAdj).toFixed(2)}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

async function generateReceiptPdf(order: CompletedOrder, primaryColor: string, contactEmail?: string | null, contactPhone?: string | null): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a5" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const col = primaryColor.startsWith("#") ? primaryColor : "#16a34a";
  const r = parseInt(col.slice(1, 3), 16);
  const g = parseInt(col.slice(3, 5), 16);
  const b = parseInt(col.slice(5, 7), 16);

  // Header band
  doc.setFillColor(r, g, b);
  doc.rect(0, 0, W, 28, "F");

  const logo = await loadImageAsPngDataUrl(logoLight);
  const aspectRatio = logo.width / logo.height;
  const logoWidth = Math.min(92, 18 * aspectRatio);
  const logoHeight = logoWidth / aspectRatio;
  doc.addImage(logo.dataUrl, "PNG", (W - logoWidth) / 2, (28 - logoHeight) / 2, logoWidth, logoHeight);

  // Order title
  doc.setTextColor(r, g, b);
  doc.setFontSize(13);
  doc.text("Payment Receipt", W / 2, 38, { align: "center" });

  // Divider
  doc.setDrawColor(r, g, b);
  doc.setLineWidth(0.4);
  doc.line(14, 41, W - 14, 41);

  // Receipt rows
  const rows: [string, string][] = [
    ["Order #", order.orderNumber],
    ["Date", order.date],
    ["Item", `${order.productName} × ${order.quantity}`],
    ["Store", order.storeName],
    ["Delivery / pickup", order.address],
  ];

  doc.setFontSize(9);
  let y = 48;
  rows.forEach(([label, value]) => {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(120, 120, 120);
    doc.text(label, 14, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 30, 30);
    const wrapped = doc.splitTextToSize(value, W - 60);
    doc.text(wrapped, W - 14, y, { align: "right" });
    y += wrapped.length > 1 ? wrapped.length * 5 + 3 : 8;
  });

  // Total row
  doc.setLineWidth(0.3);
  doc.setDrawColor(220, 220, 220);
  doc.line(14, y, W - 14, y);
  y += 6;
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(80, 80, 80);
  doc.text("Total Paid", 14, y);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(r, g, b);
  doc.text(`GHS ${order.total.toFixed(2)}`, W - 14, y, { align: "right" });
  y += 12;

  // Contact / support section
  if (contactEmail || contactPhone) {
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(120, 120, 120);
    doc.text("NEED HELP?", 14, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    if (contactEmail) { doc.setTextColor(50, 50, 50); doc.text(contactEmail, 14, y); y += 5; }
    if (contactPhone) { doc.text(contactPhone, 14, y); y += 5; }
    y += 3;
  }

  // Footer
  doc.setFillColor(r, g, b);
  doc.rect(0, H - 12, W, 12, "F");
  doc.setFontSize(7);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(255, 255, 255);
  doc.text("Secured by Paystack", W / 2, H - 5, { align: "center" });

  return doc.output("blob");
}

function ReceiptScreen({
  order,
  primaryColor,
  onClose,
}: {
  order: CompletedOrder;
  primaryColor: string;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const { contactEmail, contactPhone, platformName } = usePlatformSettings();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);

  const receiptText = [
    `===== ORDER RECEIPT =====`,
    `${platformName}`,
    ``,
    `Order #${displayOrderNumber(order)}`,
    `Date: ${order.date}`,
    ``,
    `Item: ${order.productName}`,
    `Qty: ${order.quantity}`,
    `Store: ${order.storeName}`,
    `Delivery / pickup: ${order.address}`,
    ``,
    `Total Paid: GHS ${order.total.toFixed(2)}`,
    ``,
    contactEmail ? `Email: ${contactEmail}` : "",
    contactPhone ? `Phone: ${contactPhone}` : "",
  ].filter(Boolean).join("\n");

  const handleDownload = async () => {
    setGeneratingPdf(true);
    try {
      const blob = await generateReceiptPdf(order, primaryColor, contactEmail, contactPhone);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `receipt-${order.orderNumber}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: "PDF receipt downloaded" });
    } catch {
      // fallback to text
      const blob = new Blob([receiptText], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `receipt-${order.orderNumber}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: "Receipt downloaded" });
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        setGeneratingPdf(true);
        const blob = await generateReceiptPdf(order, primaryColor, contactEmail, contactPhone);
        const file = new File([blob], `receipt-${order.orderNumber}.pdf`, { type: "application/pdf" });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: `Receipt #${displayOrderNumber(order)}` });
          return;
        }
        await navigator.share({ title: `Order Receipt #${displayOrderNumber(order)}`, text: receiptText });
      } catch { /* user cancelled */ } finally {
        setGeneratingPdf(false);
      }
    } else {
      await navigator.clipboard.writeText(receiptText);
      toast({ title: "Receipt copied to clipboard" });
    }
  };

  const handleSubmitReview = async () => {
    if (!comment.trim() && rating === 5) {
      setSubmitted(true);
      return;
    }
    try {
      await apiRequest("POST", "/api/orders/experience-feedback", {
        orderId: order.orderId,
        rating,
        comment: comment.trim(),
      }).catch(() => {});
    } finally {
      setSubmitted(true);
      toast({ title: "Thank you for your feedback!" });
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5" style={{ color: primaryColor }} />
          <span className="font-semibold text-sm">Payment Successful</span>
        </div>
        <button
          onClick={onClose}
          className="rounded-full p-1.5 hover:bg-muted transition-colors"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="max-w-lg mx-auto px-4 py-6 space-y-5">
        {/* Success badge */}
        <div className="flex flex-col items-center gap-3 py-4">
          <div className="rounded-full p-4" style={{ backgroundColor: `${primaryColor}22` }}>
            <CheckCircle2 className="h-12 w-12" style={{ color: primaryColor }} />
          </div>
          <p className="text-xl font-bold">Order Confirmed!</p>
          <p className="text-sm text-muted-foreground text-center">
            Your order has been placed. You'll receive updates via SMS or email.
          </p>
        </div>

        {/* Receipt card */}
        <div className="rounded-2xl border overflow-hidden">
          <div className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground border-b bg-muted/30">
            Receipt
          </div>
          <div className="p-4 space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Order #</span>
              <span className="font-semibold">{order.orderNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Date</span>
              <span>{order.date}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Item</span>
              <span className="font-medium text-right max-w-[60%]">{order.productName} × {order.quantity}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Store</span>
              <span>{order.storeName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Address</span>
              <span className="text-right max-w-[60%]">{order.address}</span>
            </div>
            <div className="border-t pt-3 flex justify-between font-bold">
              <span>Total Paid</span>
              <span style={{ color: primaryColor }}>GHS {order.total.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Download / Share */}
        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" className="gap-2" onClick={handleDownload} disabled={generatingPdf}>
            {generatingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            PDF Receipt
          </Button>
          <Button variant="outline" className="gap-2" onClick={handleShare} disabled={generatingPdf}>
            <Share2 className="h-4 w-4" />
            Share
          </Button>
        </div>

        {/* Experience feedback */}
        {!submitted ? (
          <div className="rounded-2xl border p-4 space-y-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-muted-foreground" />
              <p className="text-sm font-semibold">How was your experience?</p>
            </div>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((s) => (
                <button key={s} type="button" onClick={() => setRating(s)}>
                  <Star className={`h-6 w-6 ${s <= rating ? "fill-yellow-400 text-yellow-400" : "text-gray-300"}`} />
                </button>
              ))}
            </div>
            <Textarea
              placeholder="Leave a comment (optional)…"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={2}
              className="resize-none text-sm"
            />
            <Button
              className="w-full"
              style={{ backgroundColor: primaryColor }}
              onClick={handleSubmitReview}
            >
              Submit Feedback
            </Button>
          </div>
        ) : (
          <div className="rounded-2xl border p-4 flex items-center gap-3 bg-muted/30">
            <CheckCircle2 className="h-5 w-5 text-green-500 shrink-0" />
            <p className="text-sm text-muted-foreground">Thank you for your feedback!</p>
          </div>
        )}

        {/* Platform contact */}
        <div className="rounded-2xl border p-4 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Need Help?</p>
          {contactEmail && (
            <a href={`mailto:${contactEmail}`} className="flex items-center gap-2 text-sm hover:underline">
              <Mail className="h-4 w-4 text-muted-foreground shrink-0" />
              {contactEmail}
            </a>
          )}
          {contactPhone && (
            <a href={`tel:${contactPhone}`} className="flex items-center gap-2 text-sm hover:underline">
              <Phone className="h-4 w-4 text-muted-foreground shrink-0" />
              {contactPhone}
            </a>
          )}
          {!contactEmail && !contactPhone && (
            <p className="text-sm text-muted-foreground">Contact {platformName} support for assistance.</p>
          )}
        </div>

        <Button variant="outline" className="w-full" onClick={onClose}>
          <X className="h-4 w-4 mr-2" />
          Close
        </Button>

        <p className="text-center text-xs text-muted-foreground pb-4">
          Secured by Paystack • Powered by {platformName}
        </p>
      </div>
    </div>
  );
}

export default function SocialProductPage() {
  const { slug } = useParams<{ slug: string }>();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { settings: platformSettings, isExternalRiderSystemEnabled } = usePlatformSettings();
  const { isMobile } = useMobileDevice();
  const isDarkMobile = useSubpageDark();

  const { data: product, isLoading, error } = useQuery<SocialProduct>({
    queryKey: ["/api/p", slug],
    queryFn: () => fetchApiJson<SocialProduct>(`/api/p/${slug}`),
    staleTime: 60_000,
    enabled: Boolean(slug),
  });

  const [imgIdx, setImgIdx] = useState(0);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [fulfillment, setFulfillment] = useState<"delivery" | "pickup">("delivery");
  const [quantity, setQuantity] = useState(1);
  const [selectedModifiers, setSelectedModifiers] = useState<Record<string, string[]>>({});
  const [paying, setPaying] = useState(false);
  const [mobileCheckoutOpen, setMobileCheckoutOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<CompletedOrder | null>(null);
  const [paymentSummary, setPaymentSummary] = useState<{
    subtotal: number; processingFee: number; finalTotal: number;
    cfg: any; orderId: string; orderNumber: string;
  } | null>(null);
  const [confirmingPay, setConfirmingPay] = useState(false);

  useEffect(() => { void loadPaystackInlineScript().catch(() => {}); }, []);

  const branding = product?.store?.brandingConfig;
  const primaryColor = branding?.primaryColor || "#16a34a";
  const isPreOrder = isPreOrderProduct(product?.dynamicFields);
  const preOrderDeliveryEstimate = getPreOrderDeliveryEstimate(product?.dynamicFields);

  const images = product?.images ?? [];
  const basePrice = parseFloat(product?.price ?? "0");

  const modifierAdjustment = Object.values(selectedModifiers).flat().reduce((total, label) => {
    for (const mod of product?.modifiers ?? []) {
      const opt = mod.options.find((o) => o.label === label);
      if (opt) total += opt.priceAdj;
    }
    return total;
  }, 0);

  const discountedBase = basePrice * (1 - (Number(product?.discount) || 0) / 100);
  const unitPrice = Math.max(0, discountedBase + modifierAdjustment);
  const totalAmount = unitPrice * quantity;
  const processingFeePercent = resolveProcessingFeePercent(platformSettings.processingFeePercent);
  const mobileProcessingFee = computeExactProcessingFee(totalAmount, processingFeePercent / 100);
  const mobileDeliveryMethod = fulfillment === "pickup"
    ? "pickup"
    : isExternalRiderSystemEnabled
      ? "third_party"
      : "rider";
  const mobileDeliveryDetails = useMemo<SavedMobileDelivery | null>(() => {
    if (!phone.trim() || (fulfillment === "delivery" && !address.trim())) return null;
    return {
      method: mobileDeliveryMethod,
      phone: phone.trim(),
      lat: null,
      lng: null,
      street: "",
      area: fulfillment === "pickup"
        ? `Pickup at ${product?.store?.location || product?.store?.name || "the store"}`
        : address.trim(),
      region: "",
      landmark: "",
      zoneId: "",
      pickupStationId: "",
      pickupAtShop: fulfillment === "pickup",
      savedAt: Date.now(),
    };
  }, [phone, address, fulfillment, mobileDeliveryMethod, product?.store?.location, product?.store?.name]);
  const mobileGroups = useMemo<CheckoutShopGroup[]>(() => {
    if (!product) return [];
    return [{
      sellerId: product.seller?.id || product.store?.id || product.id,
      name: product.store?.name || product.seller?.name || "Store",
      location: product.store?.location,
      lines: [{
        id: product.id,
        name: product.name,
        image: images[0] || null,
        option: Object.values(selectedModifiers).flat().join(", ") || undefined,
        quantity,
        lineTotal: totalAmount,
      }],
      deliveryLocked: true,
      choice: { method: mobileDeliveryMethod, pickupAtShop: fulfillment === "pickup" },
    }];
  }, [product, images, selectedModifiers, quantity, totalAmount, mobileDeliveryMethod, fulfillment]);

  const handleUseLocation = useCallback(() => {
    if (!navigator.geolocation) {
      toast({ title: "Location not supported", description: "Your browser doesn't support location access.", variant: "destructive" });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(`/api/public/geocode/reverse?lat=${latitude}&lon=${longitude}`);
          const data = await res.json();
          setAddress(data.display_name || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
          toast({ title: "Location detected", description: "Delivery address updated." });
        } catch {
          setAddress(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        toast({ title: "Location access denied", description: "Please enter your address manually.", variant: "destructive" });
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  }, [toast]);

  const validateForm = () => {
    if (!name.trim()) { toast({ title: "Please enter your name", variant: "destructive" }); return false; }
    if (!phone.trim()) { toast({ title: "Please enter your phone number", variant: "destructive" }); return false; }
    if (fulfillment === "delivery" && !address.trim()) { toast({ title: "Please enter your delivery address", variant: "destructive" }); return false; }
    for (const mod of product?.modifiers ?? []) {
      if (mod.required && !(selectedModifiers[mod.id]?.length)) {
        toast({ title: `Please select ${mod.name}`, variant: "destructive" });
        return false;
      }
    }
    return true;
  };

  const requestSocialCheckout = async (momo?: { provider: MomoProvider; phone: string }) => {
    if (!product) throw new Error("Product is no longer available.");
    return fetchSameOriginJson<any>("/api/orders/social-checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId: product.id,
        quantity,
        selectedModifiers,
        customerName: name.trim(),
        customerPhone: phone.trim(),
        customerEmail: email.trim() || undefined,
        deliveryAddress: fulfillment === "pickup"
          ? `Pickup at ${product.store?.location || product.store?.name || "the store"}`
          : address.trim(),
        deliveryMethod: mobileDeliveryMethod,
        amount: totalAmount,
        ...(momo ? { momo } : {}),
      }),
    }, { timeoutMs: momo ? 70_000 : 30_000 });
  };

  const prepareMobileCardPayment = async (): Promise<GuestPaymentPrepared> => {
    if (!validateForm()) throw new Error("Please complete your delivery details.");
    const data = await requestSocialCheckout();
    const prepared = {
      orderId: String(data.orderId || ""),
      orderNumber: String(data.orderNumber || ""),
      subtotal: Number(data.subtotal),
      processingFee: Number(data.processingFee),
      finalTotal: Number(data.finalTotal),
      paystackConfig: data.paystackConfig,
    };
    if (
      !prepared.orderId ||
      !prepared.orderNumber ||
      !prepared.paystackConfig ||
      !Number.isFinite(prepared.subtotal) ||
      !Number.isFinite(prepared.processingFee) ||
      !Number.isFinite(prepared.finalTotal)
    ) {
      throw new Error("Checkout returned incomplete payment details. Please try again.");
    }
    return prepared;
  };

  const startMobileMomoPayment = async (provider: MomoProvider, momoPhone: string): Promise<GuestMomoSession> => {
    if (!validateForm()) throw new Error("Please complete your delivery details.");
    const data = await requestSocialCheckout({ provider, phone: momoPhone });
    const session = {
      orderId: String(data.orderId || ""),
      orderNumber: String(data.orderNumber || ""),
      subtotal: Number(data.subtotal),
      processingFee: Number(data.processingFee),
      finalTotal: Number(data.finalTotal),
      reference: String(data.reference || ""),
      phone: String(data.phone || momoPhone),
      provider,
      status: String(data.status || "pay_offline"),
      guestPaymentAccess: data.guestPaymentAccess,
    };
    if (
      !data.momo ||
      !session.orderId ||
      !session.orderNumber ||
      !session.reference ||
      !session.guestPaymentAccess?.token ||
      !session.guestPaymentAccess?.orderId ||
      !Number.isFinite(session.finalTotal)
    ) {
      throw new Error(data?.userMessage || "Mobile Money request returned incomplete details.");
    }
    return session;
  };

  const handlePayNow = async () => {
    if (!validateForm()) return;
    if (!product) return;
    setPaying(true);
    try {
      const data = await requestSocialCheckout();
      if (data?.paystackConfig) {
        // Show payment breakdown to user BEFORE opening Paystack
        setPaymentSummary({
          subtotal: parseFloat(data.subtotal ?? String(totalAmount)),
          processingFee: parseFloat(data.processingFee ?? "0"),
          finalTotal: parseFloat(data.finalTotal ?? String(data.paystackConfig.amount / 100)),
          cfg: data.paystackConfig,
          orderId: data.orderId,
          orderNumber: data.orderNumber,
        });
      }
    } catch (e: any) {
      toast({ title: e?.message || "Failed to start checkout", variant: "destructive" });
    } finally {
      setPaying(false);
    }
  };

  const handleConfirmPay = async () => {
    if (!paymentSummary || !product) return;
    setConfirmingPay(true);
    const { cfg, orderId, orderNumber, finalTotal } = paymentSummary;
    try {
      const reference = String(cfg?.reference || cfg?.ref || "");
      if (!reference || !(cfg?.key || cfg?.publicKey) || !(cfg?.accessCode || cfg?.access_code)) {
        throw new Error("Payment details are incomplete. Please close this window and try again.");
      }
      resetPaystackGuard();
      const paidReference = await PaystackInlineService.pay({
        publicKey: cfg.key || cfg.publicKey,
        email: cfg.email,
        amount: cfg.amount,
        reference,
        currency: cfg.currency || "GHS",
        accessCode: cfg.accessCode || cfg.access_code,
      });
      await verifyPublicPaystackPayment(paidReference, String(orderId));
      setPaymentSummary(null);
      setCompletedOrder({
        orderId,
        orderNumber,
        total: finalTotal,
        productName: product.name,
        quantity,
        storeName: product.store?.name ?? "",
        date: new Date().toLocaleDateString("en-GH", { year: "numeric", month: "short", day: "numeric" }),
        address: fulfillment === "pickup"
          ? `Pickup at ${product.store?.location || product.store?.name || "the store"}`
          : address.trim(),
      });
    } catch (error: any) {
      const message = String(error?.message || "Payment could not be completed.");
      if (
        /could not load paystack payment tools|payment tools took too long to load/i.test(message) &&
        cfg?.authorization_url
      ) {
        window.location.assign(cfg.authorization_url);
        return;
      }
      toast({ title: "Payment not confirmed", description: message, variant: "destructive" });
    } finally {
      setConfirmingPay(false);
    }
  };

  if (completedOrder) {
    return (
      <ReceiptScreen
        order={completedOrder}
        primaryColor={primaryColor}
        onClose={() => navigate("/")}
      />
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !product?.id) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-4 px-4 text-center">
        <ShoppingBag className="h-16 w-16 text-muted-foreground/40" />
        <h2 className="text-xl font-semibold">Product not found</h2>
        <p className="text-muted-foreground text-sm">This product link may be expired or the item is no longer available.</p>
        <Button variant="outline" onClick={() => navigate("/")}>Browse Store</Button>
      </div>
    );
  }

  if (isMobile && mobileCheckoutOpen) {
    return (
      <GuestMobileCheckout
        isDark={isDarkMobile}
        details={mobileDeliveryDetails}
        externalMode={isExternalRiderSystemEnabled}
        groups={mobileGroups}
        itemCount={quantity}
        subtotal={totalAmount}
        processingFee={mobileProcessingFee}
        total={totalAmount + mobileProcessingFee}
        processingPercent={processingFeePercent}
        formatPrice={(value) => `GHS ${value.toFixed(2)}`}
        onBack={() => setMobileCheckoutOpen(false)}
        onEditDetails={() => setMobileCheckoutOpen(false)}
        prepareCardPayment={prepareMobileCardPayment}
        startMomoPayment={startMobileMomoPayment}
        onComplete={(payment) => {
          setCompletedOrder({
            orderId: payment.orderId,
            orderNumber: payment.orderNumber,
            total: payment.total,
            productName: product.name,
            quantity,
            storeName: product.store?.name ?? "",
            date: new Date().toLocaleDateString("en-GH", { year: "numeric", month: "short", day: "numeric" }),
            address: fulfillment === "pickup"
              ? `Pickup at ${product.store?.location || product.store?.name || "the store"}`
              : address.trim(),
          });
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-background" style={{ "--brand-color": primaryColor } as any}>
      {/* Minimal header */}
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="max-w-lg mx-auto flex items-center justify-between px-4 h-14">
          <button onClick={() => goBack()} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          {product.store && (
            <div className="flex items-center gap-2">
              {(branding?.logoOverride || product.store.logo) && (
                <img src={branding?.logoOverride || product.store.logo!} alt={product.store.name} className="h-7 w-7 rounded-full object-cover" />
              )}
              <span className="text-sm font-semibold">{product.store.name}</span>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 py-6 space-y-6">
        {/* Product images carousel */}
        <div className="relative rounded-2xl overflow-hidden aspect-square bg-muted">
          {images.length > 0 ? (
            <>
              <img src={images[imgIdx]} alt={product.name} className="w-full h-full object-cover" />
              {images.length > 1 && (
                <>
                  <button onClick={() => setImgIdx((i) => (i - 1 + images.length) % images.length)} className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/40 text-white rounded-full p-1.5 hover:bg-black/60 transition-colors">
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button onClick={() => setImgIdx((i) => (i + 1) % images.length)} className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/40 text-white rounded-full p-1.5 hover:bg-black/60 transition-colors">
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
                    {images.map((_, i) => (
                      <button key={i} onClick={() => setImgIdx(i)} className={`h-1.5 rounded-full transition-all ${i === imgIdx ? "w-4 bg-white" : "w-1.5 bg-white/60"}`} />
                    ))}
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <ShoppingBag className="h-16 w-16 text-muted-foreground/30" />
            </div>
          )}
        </div>

        {/* Product info */}
        <div className="space-y-2">
          <h1 className="text-2xl font-bold leading-tight">{product.name}</h1>
          <div className="flex items-center gap-3">
            <span className="text-2xl font-bold" style={{ color: primaryColor }}>GHS {unitPrice.toFixed(2)}</span>
            {modifierAdjustment !== 0 && <span className="text-sm text-muted-foreground">base: GHS {basePrice.toFixed(2)}</span>}
          </div>
          {Number(product.totalRatings) > 0 && (
            <div className="flex items-center gap-1 text-sm text-muted-foreground">
              <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />
              <span>{parseFloat(product.ratings).toFixed(1)}</span>
              <span>({product.totalRatings} reviews)</span>
            </div>
          )}
          {isPreOrder && (
            <div className="rounded-xl border border-primary/25 bg-primary/5 p-3" data-testid="pdp-preorder-estimate">
              <span className="inline-flex rounded-md px-2 py-1 text-[10px] font-extrabold text-white" style={{ backgroundColor: primaryColor }}>PRE-ORDER</span>
              <p className="mt-2 text-sm font-semibold">Pre-order delivery estimate</p>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{preOrderDeliveryEstimate}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Seller-provided estimate based on previous shipping or production experience.</p>
            </div>
          )}
          <p className="text-sm text-muted-foreground leading-relaxed">{product.description}</p>
        </div>

        {/* Modifiers */}
        {(product.modifiers?.length ?? 0) > 0 && (
          <div className="space-y-4 border rounded-xl p-4 bg-muted/30">
            <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Customize your order</p>
            {product.modifiers.map((mod) => (
              <ModifierGroup
                key={mod.id}
                mod={mod}
                selected={selectedModifiers[mod.id] ?? []}
                onChange={(labels) => setSelectedModifiers((prev) => ({ ...prev, [mod.id]: labels }))}
              />
            ))}
          </div>
        )}

        {/* Quantity */}
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium">Quantity</span>
          <div className="flex items-center gap-2 border rounded-lg overflow-hidden">
            <button type="button" onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="px-3 py-2 text-lg hover:bg-muted transition-colors">−</button>
            <span className="px-3 py-2 font-semibold min-w-[2rem] text-center">{quantity}</span>
            <button type="button" onClick={() => setQuantity((q) => q + 1)} className="px-3 py-2 text-lg hover:bg-muted transition-colors">+</button>
          </div>
          <span className="text-sm text-muted-foreground ml-auto font-semibold">Total: GHS {totalAmount.toFixed(2)}</span>
        </div>

        {/* Delivery form */}
        <div className="space-y-4 border rounded-xl p-4">
          <p className="text-sm font-semibold">Your details</p>
          <div className="space-y-3">
            <Input placeholder="Full name *" value={name} onChange={(e) => setName(e.target.value)} />
            <Input placeholder="Phone number *" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input placeholder="Email (optional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">How would you like to receive your order?</legend>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={fulfillment === "delivery"}
                  onClick={() => setFulfillment("delivery")}
                  className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-3 text-sm font-medium transition-colors ${fulfillment === "delivery" ? "border-primary bg-primary/5 text-primary" : "border-border hover:bg-muted"}`}
                  data-testid="social-fulfillment-delivery"
                >
                  <Truck className="h-4 w-4" />
                  Delivery
                </button>
                <button
                  type="button"
                  aria-pressed={fulfillment === "pickup"}
                  onClick={() => setFulfillment("pickup")}
                  className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-3 text-sm font-medium transition-colors ${fulfillment === "pickup" ? "border-primary bg-primary/5 text-primary" : "border-border hover:bg-muted"}`}
                  data-testid="social-fulfillment-pickup"
                >
                  <Store className="h-4 w-4" />
                  Pick up
                </button>
              </div>
            </fieldset>
            {fulfillment === "delivery" ? (
              <div className="space-y-1.5">
                <div className="flex gap-2">
                  <Input
                    placeholder="Delivery address *"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="flex-1"
                  />
                  <button
                    type="button"
                    onClick={handleUseLocation}
                    disabled={locating}
                    title="Use my current location"
                    className="shrink-0 flex items-center justify-center h-10 w-10 rounded-lg border hover:bg-muted transition-colors disabled:opacity-50"
                  >
                    {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Navigation className="h-4 w-4" />}
                  </button>
                </div>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <MapPin className="h-3 w-3 shrink-0" />
                  Tap <Navigation className="h-3 w-3 inline mx-0.5" /> to use your GPS location for accurate delivery.
                </p>
              </div>
            ) : (
              <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
                Collect your order from {product.store?.location || product.store?.name || "the store"}.
              </p>
            )}
          </div>
        </div>

        {/* Payment Summary Confirmation Sheet */}
        {paymentSummary && (
          <div className="rounded-2xl border-2 overflow-hidden" style={{ borderColor: primaryColor + "40" }}>
            <div className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-white" style={{ backgroundColor: primaryColor }}>
              Payment Summary
            </div>
            <div className="p-4 space-y-2.5 text-sm bg-background">
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  {product?.name} × {quantity}
                </span>
                <span className="font-semibold">GHS {paymentSummary.subtotal.toFixed(2)}</span>
              </div>
              {paymentSummary.processingFee > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Paystack (charges)</span>
                  <span className="font-semibold">GHS {paymentSummary.processingFee.toFixed(2)}</span>
                </div>
              )}
              <div className="border-t pt-2.5 flex justify-between font-bold text-base">
                <span>Total you&apos;ll pay</span>
                <span style={{ color: primaryColor }}>GHS {paymentSummary.finalTotal.toFixed(2)}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                This is the exact amount Paystack will charge your card / mobile money.
              </p>
              <div className="flex gap-2 pt-1">
                <Button
                  variant="outline"
                  className="flex-1 rounded-xl"
                  onClick={() => setPaymentSummary(null)}
                  disabled={confirmingPay}
                >
                  Cancel
                </Button>
                <Button
                  className="flex-1 rounded-xl font-bold"
                  style={{ backgroundColor: primaryColor, borderColor: primaryColor }}
                  onClick={handleConfirmPay}
                  disabled={confirmingPay}
                >
                  {confirmingPay
                    ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Opening…</>
                    : <>Confirm &amp; Pay GHS {paymentSummary.finalTotal.toFixed(2)}</>
                  }
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Pay Now Button */}
        {!paymentSummary && (
          <Button
            onClick={() => {
              if (isMobile) {
                if (validateForm()) setMobileCheckoutOpen(true);
                return;
              }
              void handlePayNow();
            }}
            disabled={paying}
            className="w-full py-6 text-base font-bold rounded-2xl shadow-lg"
            style={{ backgroundColor: primaryColor, borderColor: primaryColor }}
          >
            {paying ? (
              <><Loader2 className="h-5 w-5 mr-2 animate-spin" /> Calculating total…</>
            ) : (
              <>{isMobile ? "Continue to Checkout" : `Pay GHS ${totalAmount.toFixed(2)}`}</>
            )}
          </Button>
        )}

        {branding?.tagline && <p className="text-center text-xs text-muted-foreground italic">{branding.tagline}</p>}
        <p className="text-center text-xs text-muted-foreground pb-4">Secured by Paystack • Powered by KiyuMart</p>
      </main>
    </div>
  );
}
