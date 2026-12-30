import { useState, useEffect, useRef, useMemo } from "react";
import { Redirect, useLocation } from "wouter";
import { useQuery, useQueries, useMutation } from "@tanstack/react-query";
import { apiRequest, fetchSameOrigin, fetchSameOriginJson, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertCircle, ArrowLeft, Package, Bike, Building2, CreditCard, Landmark, Loader2, LockKeyhole, MapPin, ShieldCheck, Smartphone, Tag } from "lucide-react";
import AddressMap from "@/components/AddressMap";
import BuyerProtectionNote from "@/components/BuyerProtectionNote";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import PaymentStatusScreen from "@/components/mobile/PaymentStatusScreen";
import { PayMethodSheet, MomoNumberScreen, MomoApproveScreen, type MomoProvider } from "@/components/mobile/MobilePayScreens";
import { useSubpageDark } from "@/components/mobile/MobileSubpage";
import MobileCheckout, { type CheckoutShopGroup } from "@/pages/mobile/MobileCheckout";
import MobileDeliveryDetails from "@/pages/mobile/MobileDeliveryDetails";
import {
  composeDeliveryAddress,
  DELIVERY_COPY,
  readSavedMobileDelivery,
  writeSavedMobileDelivery,
  type MobileDeliveryMethod,
  type SavedMobileDelivery,
} from "@/lib/deliveryLocation";

/** How one shop's parcel reaches the buyer (each shop can differ). */
export interface ShopDeliveryChoice {
  method: MobileDeliveryMethod;
  pickupStationId?: string;
  pickupAtShop?: boolean;
}
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { ensureMapboxRuntimeConfig, resolveMapboxAccessToken } from "@/tracking/mapbox/mapboxLoader";
import {
  clearPersistedCheckoutCoupon,
  readPersistedCheckoutCoupons,
  removePersistedCheckoutCoupon,
  writePersistedCheckoutCoupon,
} from "@/lib/checkoutCoupon";
import { couponDiscountFor } from "@/lib/cartTotals";
import { clearExcludedCartIds, filterCheckoutCartItems, readExcludedCartIds } from "@/lib/cartSelection";
import { loadPaystackInlineScript, PaystackInlineService, resetPaystackGuard } from "@/lib/paystackInline";
import { getPaymentFailureMessage, isInsufficientFundsReason } from "@/lib/paymentFailure";
import { calculateProductPricingSummary, getCurrentSellingPrice, getOriginalDisplayPrice } from "@/lib/pricing";

interface CartItem {
  id: string;
  productId: string;
  quantity: number;
  variantId?: string | null;
  selectedColor?: string | null;
  selectedSize?: string | null;
  selectedImageIndex?: number | null;
  availableStock?: number | null;
}

interface Product {
  id: string;
  name: string;
  price: string;
  costPrice?: string | null;
  images: string[];
  sellerId: string;
  discount: number | null;
}

interface DeliveryZone {
  id: string;
  name: string;
  fee: string;
  city?: string | null;
  region?: string | null;
}

interface Coupon {
  id: string;
  code: string;
  discountType: "percentage" | "fixed";
  discountValue: string;
  minimumPurchase: string;
  usageLimit?: number | null;
  usedCount?: number | null;
  expiryDate?: string | null;
  sellerId?: string;
}

// One coupon per shop; it reduces only that shop's items.
interface AppliedShopCoupon {
  sellerId: string;
  coupon: Coupon;
}

interface PlatformSettings {
  processingFeePercent?: string;
}

interface CheckoutProfile {
  phone?: string | null;
  businessAddress?: string | null;
}

interface AddressSuggestion {
  label: string;
  lat: number;
  lng: number;
}

interface InlinePaymentInitializeResponse {
  reference: string;
  access_code?: string;
  authorization_url?: string;
  inline?: {
    publicKey: string;
    email: string;
    amount: number;
    currency: string;
    reference: string;
    accessCode?: string;
    channels?: string[];
  };
}

interface PaymentVerificationResult {
  verified: boolean;
  message: string;
  orderId?: string;
  transaction?: {
    id: string;
    orderId: string;
    amount: string;
    status: string;
  };
}

function isInGhana(lat: number, lng: number) {
  return lat >= 4.5 && lat <= 11.5 && lng >= -3.5 && lng <= 1.5;
}

function computeExactProcessingFee(chargeableBase: number, feeRate: number) {
  const normalizedBase = Math.max(0, chargeableBase);
  if (normalizedBase <= 0 || feeRate <= 0 || feeRate >= 1) return 0;
  return Math.ceil((normalizedBase * feeRate / (1 - feeRate)) * 100 - 1e-6) / 100;
}

const CHECKOUT_DRAFT_STORAGE_PREFIX = "kiyumart.checkout.draft";
const LAST_PAID_ORDER_STORAGE_KEY = "kiyumart.checkout.lastPaidOrderId";

function normalizeGhanaPhoneNumber(rawValue: string) {
  const digits = String(rawValue || "").replace(/\D/g, "");
  if (digits.startsWith("233") && digits.length === 12) {
    return `+${digits}`;
  }
  if (digits.startsWith("0") && digits.length === 10) {
    return `+233${digits.slice(1)}`;
  }
  return rawValue.trim();
}

function isValidGhanaPhoneNumber(rawValue: string) {
  const digits = String(rawValue || "").replace(/\D/g, "");
  if (digits.length === 10 && digits.startsWith("0")) {
    return /^0(2|5)\d{8}$/.test(digits);
  }
  if (digits.length === 12 && digits.startsWith("233")) {
    return /^233(2|5)\d{8}$/.test(digits);
  }
  return false;
}

export default function CheckoutConnected() {
  const [, navigate] = useLocation();
  const { user, isAuthenticated, isLoading: authLoading, ensureAuthenticated } = useAuth();
  const { toast } = useToast();
  const { formatPrice, currency } = useLanguage();
  const { isExternalRiderSystemEnabled, showCheckoutDeliveryMap, hasResolvedSettings } = usePlatformSettings();
  const [deliveryMethod, setDeliveryMethod] = useState<"pickup" | "bus" | "rider">("pickup");
  const [externalDeliveryType, setExternalDeliveryType] = useState<"third_party" | "bus">("third_party");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryPhone, setDeliveryPhone] = useState(user?.phone || "");
  const [deliveryLat, setDeliveryLat] = useState<number | null>(null);
  const [deliveryLng, setDeliveryLng] = useState<number | null>(null);
  const [locationAutoDetected, setLocationAutoDetected] = useState(false);
  const [showLocationChangeWarning, setShowLocationChangeWarning] = useState(false);
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [isAddressSuggesting, setIsAddressSuggesting] = useState(false);
  const [showAddressSuggestions, setShowAddressSuggestions] = useState(false);
  const [selectedZoneId, setSelectedZoneId] = useState("");
  const [selectedPickupStationId, setSelectedPickupStationId] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupons, setAppliedCoupons] = useState<AppliedShopCoupon[]>([]);
  const [isRestoringCoupon, setIsRestoringCoupon] = useState(false);
  const [isPaymentReviewOpen, setIsPaymentReviewOpen] = useState(false);
  const [isPreparingCheckout, setIsPreparingCheckout] = useState(false);
  const [isLaunchingInlinePayment, setIsLaunchingInlinePayment] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  // Phone: a payment that wasn't completed shows a simple sheet instead of a toast.
  const [mobilePaymentNotCompleted, setMobilePaymentNotCompleted] = useState(false);
  const [mobilePaymentFailureReason, setMobilePaymentFailureReason] = useState("");
  const [mobilePaymentFailureMessage, setMobilePaymentFailureMessage] = useState("");
  // True once Paystack's own window is opening; our loading screen steps aside.
  const [paystackWindowStarted, setPaystackWindowStarted] = useState(false);
  // Phone: paying on KiyuMart's own screens (approved proposal 2, 5 Dec 2026).
  const [mobilePayStep, setMobilePayStep] = useState<null | "choose" | "number">(null);
  const [momoSession, setMomoSession] = useState<{ reference: string; phone: string; status: string; provider?: string } | null>(null);
  const [momoError, setMomoError] = useState("");
  const paymentChoiceRef = useRef<null | { method: "card" } | { method: "momo"; provider: MomoProvider; phone: string }>(null);
  const [isVerifyingInlinePayment, setIsVerifyingInlinePayment] = useState(false);
  const [isRedirectingToSuccess, setIsRedirectingToSuccess] = useState(false);
  const lastPayAmountRef = useRef<string>("");
  // Tracks the pending order created in this session — reused on retries to prevent duplicate orders
  const pendingOrderRef = useRef<{ id: string; checkoutSessionId?: string; isMultiVendor?: boolean; orderIds?: string[] } | null>(null);
  const previousExternalModeRef = useRef<boolean | null>(null);
  const suggestionDebounceRef = useRef<number | null>(null);
  const activeSuggestionRequestRef = useRef(0);
  const suppressNextSuggestionLookupRef = useRef(false);
  const hasAttemptedCouponRestoreRef = useRef(false);
  const checkoutSubmissionLockedRef = useRef(false);
  const pendingMapLocationRef = useRef<{ lat: number; lng: number } | null>(null);
  const checkoutDraftStorageKey = user?.id ? `${CHECKOUT_DRAFT_STORAGE_PREFIX}.${user.id}` : null;
  // Phone checkout (approved design 28 Nov 2026): its own screens on top of the same checkout state.
  const { isMobile } = useMobileDevice();
  const isDarkMobile = useSubpageDark();
  const [mobileScreen, setMobileScreen] = useState<"checkout" | "details">("checkout");
  const [mobileDetails, setMobileDetails] = useState<SavedMobileDelivery | null>(null);
  // "Pick up at the shop" — collect from the seller instead of an admin pickup point.
  const [pickupAtShop, setPickupAtShop] = useState(false);
  // Per-shop choices that differ from the default above (keyed by seller id).
  const [shopChoices, setShopChoices] = useState<Record<string, ShopDeliveryChoice>>({});

  function applyMobileDelivery(value: SavedMobileDelivery) {
    suppressNextSuggestionLookupRef.current = true;
    if (value.method === "pickup") {
      setDeliveryMethod("pickup");
      setSelectedPickupStationId(value.pickupAtShop ? "" : value.pickupStationId);
      setPickupAtShop(value.pickupAtShop);
    } else if (value.method === "rider") {
      setDeliveryMethod("rider");
      setSelectedZoneId(value.zoneId);
      setPickupAtShop(false);
    } else {
      setDeliveryMethod("rider");
      setExternalDeliveryType(value.method === "bus" ? "bus" : "third_party");
      setPickupAtShop(false);
    }
    setDeliveryPhone(value.phone);
    if (value.method !== "pickup") {
      setDeliveryAddress(composeDeliveryAddress(value));
      setDeliveryLat(value.lat);
      setDeliveryLng(value.lng);
    }
    setMobileDetails(value);
    // A saved default applies to every shop again.
    setShopChoices({});
  }

  useEffect(() => {
    if (!isAuthenticated && !authLoading) {
      navigate("/auth");
    }
  }, [isAuthenticated, authLoading, navigate]);

  useEffect(() => {
    if (!isAuthenticated) return;
    void loadPaystackInlineScript().catch(() => {
      // Keep checkout usable even if preloading the payment tools fails.
    });
  }, [isAuthenticated]);

  const { data: allCartItemsRaw } = useQuery<CartItem[]>({
    queryKey: ["/api/cart"],
    enabled: isAuthenticated,
    queryFn: () =>
      fetchSameOriginJson<CartItem[]>("/api/cart", {
        cache: "no-store",
      }),
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    staleTime: 0,
  });

  // Lists from the server are only trusted when they really are lists.
  const allCartItems = useMemo(() => (Array.isArray(allCartItemsRaw) ? allCartItemsRaw : []), [allCartItemsRaw]);

  // The phone cart lets buyers untick items; only ticked, in-stock rows are checked out.
  const cartItems = useMemo(
    () => filterCheckoutCartItems(allCartItems, readExcludedCartIds(user?.id)),
    [allCartItems, user?.id],
  );

  const { data: deliveryZonesRaw } = useQuery<DeliveryZone[]>({
    queryKey: ["/api/delivery-zones"],
    enabled: hasResolvedSettings && !isExternalRiderSystemEnabled,
    queryFn: () =>
      fetchSameOriginJson<DeliveryZone[]>("/api/delivery-zones", {
        cache: "no-store",
      }),
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    staleTime: 0,
  });

  const { data: pickupStationsRaw } = useQuery<DeliveryZone[]>({
    queryKey: ["/api/pickup-stations"],
    enabled: hasResolvedSettings,
    queryFn: () =>
      fetchSameOriginJson<DeliveryZone[]>("/api/pickup-stations", {
        cache: "no-store",
      }),
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    staleTime: 0,
  });

  const deliveryZones = Array.isArray(deliveryZonesRaw) ? deliveryZonesRaw : [];
  const pickupStations = Array.isArray(pickupStationsRaw) ? pickupStationsRaw : [];

  // Each cart product is loaded on its own. A product that was removed (404) is
  // reported as unavailable instead of emptying the whole checkout, and brief
  // server hiccups (e.g. the server waking up) are retried.
  const {
    data: cartProductsResult,
    isLoading: productsLoading,
    isError: productsFailed,
    refetch: refetchCartProducts,
  } = useQuery<{ products: Product[]; missingIds: string[] }>({
    queryKey: ["/api/cart/products", cartItems],
    queryFn: async () => {
      if (!cartItems.length) return { products: [], missingIds: [] };
      const loadOne = async (productId: string): Promise<Product | null> => {
        let lastError: unknown = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const product = await fetchSameOriginJson<Product>(`/api/products/${productId}`, { cache: "no-store" });
            return product && typeof product === "object" && (product as any).id ? product : null;
          } catch (error: any) {
            if (/^404\b/.test(String(error?.message || ""))) return null;
            lastError = error;
            await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
          }
        }
        throw lastError;
      };
      const uniqueIds = Array.from(new Set(cartItems.map((item) => item.productId)));
      const results = await Promise.allSettled(uniqueIds.map((id) => loadOne(id)));
      const products: Product[] = [];
      const missingIds: string[] = [];
      let networkFailures = 0;
      results.forEach((result, index) => {
        if (result.status === "fulfilled" && result.value) products.push(result.value);
        else if (result.status === "fulfilled") missingIds.push(uniqueIds[index]);
        else networkFailures++;
      });
      // Nothing could be loaded because of connection problems: show "Try again".
      if (networkFailures > 0 && products.length === 0) throw new Error("Could not load your items");
      // Products that failed after retries are treated as unavailable for now.
      results.forEach((result, index) => {
        if (result.status === "rejected") missingIds.push(uniqueIds[index]);
      });
      return { products, missingIds };
    },
    enabled: cartItems.length > 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    staleTime: 0,
  });
  const cartProducts = cartProductsResult?.products ?? [];
  const unavailableCartItems = cartItems.filter((item) => (cartProductsResult?.missingIds ?? []).includes(item.productId));
  const [removingUnavailable, setRemovingUnavailable] = useState(false);
  const removeUnavailableItems = async () => {
    setRemovingUnavailable(true);
    try {
      await Promise.all(unavailableCartItems.map((item) => apiRequest("DELETE", `/api/cart/${item.id}`)));
      await queryClient.invalidateQueries({ queryKey: ["/api/cart"] });
    } catch {
      toast({ title: "Couldn't remove the item", description: "Please try again.", variant: "destructive" });
    } finally {
      setRemovingUnavailable(false);
    }
  };

  const { data: settings } = useQuery<PlatformSettings>({
    queryKey: ["/api/settings"],
    queryFn: () =>
      fetchSameOriginJson<PlatformSettings>("/api/settings", {
        cache: "no-store",
      }),
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    staleTime: 0,
  });

  const { data: profile } = useQuery<CheckoutProfile>({
    queryKey: ["/api/profile"],
    enabled: isAuthenticated,
    queryFn: () =>
      fetchSameOriginJson<CheckoutProfile>("/api/profile", {
        cache: "no-store",
      }),
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    staleTime: 0,
  });

  useEffect(() => {
    if (!checkoutDraftStorageKey || typeof window === "undefined") return;
    try {
      const rawDraft = window.localStorage.getItem(checkoutDraftStorageKey);
      if (!rawDraft) return;
      const draft = JSON.parse(rawDraft) as Record<string, any>;
      if (typeof draft.deliveryMethod === "string") {
        setDeliveryMethod(draft.deliveryMethod as any);
      }
      if (typeof draft.externalDeliveryType === "string") {
        setExternalDeliveryType(draft.externalDeliveryType as any);
      }
      if (typeof draft.deliveryAddress === "string" && !deliveryAddress.trim()) {
        setDeliveryAddress(draft.deliveryAddress);
      }
      if (typeof draft.deliveryPhone === "string" && !deliveryPhone.trim()) {
        setDeliveryPhone(draft.deliveryPhone);
      }
      if (typeof draft.selectedZoneId === "string") {
        setSelectedZoneId(draft.selectedZoneId);
      }
      if (typeof draft.selectedPickupStationId === "string") {
        setSelectedPickupStationId(draft.selectedPickupStationId);
      }
      if (typeof draft.couponCode === "string" && !couponCode.trim()) {
        setCouponCode(draft.couponCode);
      }
      if (Number.isFinite(Number(draft.deliveryLat))) {
        setDeliveryLat(Number(draft.deliveryLat));
      }
      if (Number.isFinite(Number(draft.deliveryLng))) {
        setDeliveryLng(Number(draft.deliveryLng));
      }
    } catch {
      // Ignore local draft parsing issues.
    }
  }, [checkoutDraftStorageKey]);

  useEffect(() => {
    if (!checkoutDraftStorageKey || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        checkoutDraftStorageKey,
        JSON.stringify({
          deliveryMethod,
          externalDeliveryType,
          deliveryAddress,
          deliveryPhone,
          selectedZoneId,
          selectedPickupStationId,
          couponCode,
          deliveryLat,
          deliveryLng,
        }),
      );
    } catch {
      // Ignore local draft write failures.
    }
  }, [
    checkoutDraftStorageKey,
    couponCode,
    deliveryAddress,
    deliveryLat,
    deliveryLng,
    deliveryMethod,
    deliveryPhone,
    externalDeliveryType,
    selectedPickupStationId,
    selectedZoneId,
  ]);

  // Phone: bring back the delivery details saved on this device, once settings are known.
  useEffect(() => {
    if (!isMobile || !user?.id || !hasResolvedSettings || mobileDetails) return;
    const saved = readSavedMobileDelivery(user.id);
    if (!saved) return;
    const fitsMode = isExternalRiderSystemEnabled ? saved.method !== "rider" : saved.method === "rider" || saved.method === "pickup";
    if (fitsMode) applyMobileDelivery(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMobile, user?.id, hasResolvedSettings, isExternalRiderSystemEnabled]);

  useEffect(() => {
    const savedPhone = String(profile?.phone || user?.phone || "").trim();
    const savedAddress = String(profile?.businessAddress || "").trim();

    if (savedPhone && !String(deliveryPhone || "").trim()) {
      setDeliveryPhone(savedPhone);
    }

    if (savedAddress && !String(deliveryAddress || "").trim()) {
      setDeliveryAddress(savedAddress);
    }
  }, [profile?.businessAddress, profile?.phone, user?.phone]);

  useEffect(() => {
    if (!hasResolvedSettings) return;
    if (previousExternalModeRef.current === null) {
      previousExternalModeRef.current = isExternalRiderSystemEnabled;
    } else if (previousExternalModeRef.current !== isExternalRiderSystemEnabled) {
      setSelectedZoneId("");
      setExternalDeliveryType("third_party");
      setDeliveryMethod((current) => (current === "pickup" ? "pickup" : "rider"));
      previousExternalModeRef.current = isExternalRiderSystemEnabled;
    }

    if (isExternalRiderSystemEnabled) {
      setSelectedZoneId("");
      if (deliveryMethod === "bus") {
        setDeliveryMethod("rider");
      }
    }
  }, [deliveryMethod, hasResolvedSettings, isExternalRiderSystemEnabled]);

  useEffect(() => {
    const query = deliveryAddress.trim();

    if (suppressNextSuggestionLookupRef.current) {
      suppressNextSuggestionLookupRef.current = false;
      return;
    }

    if (suggestionDebounceRef.current) {
      window.clearTimeout(suggestionDebounceRef.current);
      suggestionDebounceRef.current = null;
    }

    if (query.length < 3 || deliveryMethod === "pickup") {
      setAddressSuggestions([]);
      setShowAddressSuggestions(false);
      setIsAddressSuggesting(false);
      return;
    }

    const requestId = ++activeSuggestionRequestRef.current;
    setShowAddressSuggestions(true);
    setIsAddressSuggesting(true);
    suggestionDebounceRef.current = window.setTimeout(() => {
      void fetchAddressSuggestions(query)
        .then((results) => {
          if (requestId !== activeSuggestionRequestRef.current) return;
          setAddressSuggestions(results);
        })
        .finally(() => {
          if (requestId === activeSuggestionRequestRef.current) {
            setIsAddressSuggesting(false);
          }
        });
    }, 120);

    return () => {
      if (suggestionDebounceRef.current) {
        window.clearTimeout(suggestionDebounceRef.current);
        suggestionDebounceRef.current = null;
      }
    };
  }, [deliveryAddress, deliveryMethod]);

  async function fetchAddressSuggestions(query: string): Promise<AddressSuggestion[]> {
    try {
      await ensureMapboxRuntimeConfig();
      const mapboxToken = resolveMapboxAccessToken();
      if (mapboxToken) {
        const proximity = `${-0.1869644},${5.6037168}`;
        const mapboxUrl = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?country=gh&types=address,poi,street,neighborhood,locality,place,postcode&autocomplete=true&limit=5&proximity=${proximity}&access_token=${mapboxToken}`;
        const response = await fetch(mapboxUrl, { headers: { Accept: "application/json" } });
        const data = await response.json();
        const features = Array.isArray(data?.features) ? data.features : [];
        return features
          .map((feature: any) => {
            const center = Array.isArray(feature?.center) ? feature.center : [];
            const lng = Number(center[0]);
            const lat = Number(center[1]);
            if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isInGhana(lat, lng)) return null;
            return {
              label: String(feature.place_name || feature.text || query).trim(),
              lat,
              lng,
            } satisfies AddressSuggestion;
          })
          .filter((item: AddressSuggestion | null): item is AddressSuggestion => Boolean(item));
      }

      const fallbackUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5&countrycodes=gh&bounded=1`;
      const response = await fetch(fallbackUrl, { headers: { Accept: "application/json" } });
      const data = await response.json();
      if (!Array.isArray(data)) return [];
      return data
        .map((item: any) => {
          const lat = Number(item?.lat);
          const lng = Number(item?.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isInGhana(lat, lng)) return null;
          return {
            label: String(item.display_name || query).trim(),
            lat,
            lng,
          } satisfies AddressSuggestion;
        })
        .filter((item: AddressSuggestion | null): item is AddressSuggestion => Boolean(item));
    } catch {
      return [];
    }
  }

  function handleSelectAddressSuggestion(suggestion: AddressSuggestion) {
    suppressNextSuggestionLookupRef.current = true;
    setDeliveryAddress(suggestion.label);
    setDeliveryLat(suggestion.lat);
    setDeliveryLng(suggestion.lng);
    setAddressSuggestions([]);
    setShowAddressSuggestions(false);
  }

  // Finds which shop in this checkout a code belongs to and checks it against that shop's items.
  const validateCouponMutation = useMutation({
    mutationFn: async (data: { code: string; sellers: Array<{ sellerId: string; subtotal: number }> }) => {
      let lastMessage = "This coupon code is not valid";
      for (const seller of data.sellers) {
        const result = await fetchSameOriginJson<any>("/api/coupons/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: data.code, sellerId: seller.sellerId, orderTotal: seller.subtotal.toFixed(2) }),
        });
        if (result?.valid && result?.coupon) return { valid: true, coupon: result.coupon as Coupon, sellerId: seller.sellerId };
        if (result?.message && !/not valid for this seller/i.test(result.message)) lastMessage = result.message;
      }
      return { valid: false, message: lastMessage };
    },
    onSuccess: (data: any) => {
      if (data.valid && data.coupon) {
        const code = String(data.coupon.code || couponCode || "").trim().toUpperCase();
        setAppliedCoupons((current) => [...current.filter((c) => c.sellerId !== data.sellerId), { sellerId: data.sellerId, coupon: data.coupon }]);
        setCouponCode("");
        writePersistedCheckoutCoupon(user?.id, { code, sellerId: data.sellerId, savedAt: Date.now() });
        toast({
          title: "Coupon Applied",
          description: `${data.coupon.discountType === "percentage" ? `${data.coupon.discountValue}%` : formatPrice(parseFloat(data.coupon.discountValue))} off that shop's items.`,
        });
      } else {
        toast({
          title: "Invalid Coupon",
          description: data.message || "This coupon code is not valid",
          variant: "destructive",
        });
      }
    },
    onError: (error: any) => {
      toast({
        title: "Validation Failed",
        description: error.message || "Failed to validate coupon",
        variant: "destructive",
      });
    },
  });

  const removeAppliedCoupon = (sellerId: string) => {
    setAppliedCoupons((current) => current.filter((c) => c.sellerId !== sellerId));
    removePersistedCheckoutCoupon(user?.id, sellerId);
  };

  // Everything that happens once a payment is confirmed (Paystack window or
  // Mobile Money on our own screens): clear checkout state and go to success.
  const finishPaidCheckout = (resolvedOrderId: string, reference?: string) => {
    // Clear the pending order ref on success
    pendingOrderRef.current = null;
    setCheckoutError("");
    setIsPreparingCheckout(false);
    clearPersistedCheckoutCoupon(user?.id);
    if (checkoutDraftStorageKey && typeof window !== "undefined") {
      window.localStorage.removeItem(checkoutDraftStorageKey);
    }
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(LAST_PAID_ORDER_STORAGE_KEY, resolvedOrderId);
    }
    setIsPaymentReviewOpen(false);
    setIsRedirectingToSuccess(true);
    // Remove only what was bought; unticked items stay in the cart.
    const purchasedCartIds = new Set(cartItems.map((item) => item.id));
    queryClient.setQueryData(["/api/cart"], allCartItems.filter((item) => !purchasedCartIds.has(item.id)));
    clearExcludedCartIds(user?.id);
    navigate(`/payment/success?orderId=${encodeURIComponent(resolvedOrderId)}${reference ? `&reference=${encodeURIComponent(reference)}` : ""}`);
    purchasedCartIds.forEach((cartId) => {
      void fetchSameOrigin(`/api/cart/${encodeURIComponent(cartId)}`, { method: "DELETE", credentials: "include" }).catch(() => {});
    });
    void queryClient.invalidateQueries({ queryKey: ["/api/cart"] });
    void queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
    void queryClient.invalidateQueries({ queryKey: [`/api/orders/${resolvedOrderId}`] });
  };

  const initializeAndPay = async (data: { id?: string; checkoutSessionId?: string; isMultiVendor?: boolean; orderIds?: string[] }) => {
    try {
      // Store the order reference so retries can reuse it without creating a new order
      if (data.id) {
        pendingOrderRef.current = {
          id: data.id,
          checkoutSessionId: data.checkoutSessionId,
          isMultiVendor: data.isMultiVendor,
          orderIds: data.orderIds,
        };
      }

      const choice = paymentChoiceRef.current;
      const paymentPayload = {
        ...(data.isMultiVendor && data.checkoutSessionId
          ? { checkoutSessionId: data.checkoutSessionId, orderIds: data.orderIds, inline: true }
          : { orderId: data.id, inline: true }),
        ...(choice?.method === "momo"
          ? { momo: { provider: choice.provider, phone: choice.phone }, forceRetry: true }
          : choice?.method === "card"
            ? { channel: "card", forceRetry: true }
            : {}),
      };

      const paymentData = await fetchSameOriginJson<InlinePaymentInitializeResponse>("/api/payments/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(paymentPayload),
      }, { timeoutMs: choice?.method === "momo" ? 70_000 : 30_000 });

      // Mobile Money on our own screens: the request is on the buyer's phone now.
      if ((paymentData as any)?.momo && (paymentData as any)?.reference) {
        const momoChoice = choice as { method: "momo"; phone: string; provider?: string };
        setMomoError("");
        setMobilePayStep(null);
        setMomoSession({ reference: String((paymentData as any).reference), phone: momoChoice.phone, provider: momoChoice.provider, status: String((paymentData as any).status || "pay_offline") });
        return;
      }

      const inline = paymentData.inline;
      if (!inline?.publicKey || !inline.reference || !inline.amount) {
        throw new Error("Payment system returned incomplete payment details. Please try again.");
      }

      resetPaystackGuard();
      setIsLaunchingInlinePayment(true);
      await Promise.resolve();

      let reference: string;
      try {
        reference = await PaystackInlineService.pay({
          publicKey: inline.publicKey,
          email: inline.email,
          amount: inline.amount,
          currency: inline.currency || "GHS",
          reference: inline.reference,
          accessCode: inline.accessCode,
          channels: inline.channels,
          onStart: () => setPaystackWindowStarted(true),
          onOpen: () => {
            setIsPaymentReviewOpen(false);
          },
        });
      } catch (inlineError: any) {
        const inlineMessage = String(inlineError?.message || "");
        const canFallbackToHostedCheckout =
          /could not load paystack payment tools|paystack payment tools took too long to load/i.test(
            inlineMessage,
          ) && paymentData.authorization_url;
        if (canFallbackToHostedCheckout) {
          window.location.assign(paymentData.authorization_url!);
          return;
        }
        throw inlineError;
      }

      setIsLaunchingInlinePayment(false);
      setIsPreparingCheckout(false);
      setIsVerifyingInlinePayment(true);

      let verification: PaymentVerificationResult;
      try {
        verification = await fetchSameOriginJson<PaymentVerificationResult>(
          `/api/payments/verify/${encodeURIComponent(reference)}`,
          { cache: "no-store" },
          { timeoutMs: 30_000 },
        );
      } catch {
        verification = await fetchSameOriginJson<PaymentVerificationResult>(
          `/api/payments/verify-public/${encodeURIComponent(reference)}`,
          { cache: "no-store" },
          { timeoutMs: 30_000 },
        );
      }

      const resolvedOrderId = verification.orderId || verification.transaction?.orderId;

      if (!verification.verified || !resolvedOrderId) {
        throw new Error(verification.message || "Payment could not be confirmed.");
      }

      finishPaidCheckout(resolvedOrderId, reference);
    } catch (error: any) {
      const rawMessage = String(error?.message || "");
      const normalizedMessage = rawMessage.replace(/^\d+:\s*/, "").trim();
      const wasCancelled = /cancelled/i.test(normalizedMessage);
      const failureReason = `${normalizedMessage} ${String(error?.userMessage || "")}`;
      const insufficientFunds = isInsufficientFundsReason(failureReason);
      const orderReleased = /order was cancelled and items restored/i.test(failureReason);
      const isPaystackLoadIssue =
        /could not load paystack payment tools|paystack payment tools took too long to load/i.test(
          normalizedMessage,
        );
      const friendlyMessage = rawMessage.startsWith("401:")
        ? "Your session expired while preparing payment. Please log in again and retry checkout."
        : wasCancelled
          ? "Payment was cancelled. Your order is still pending — tap Pay Again to retry."
          : isPaystackLoadIssue
            ? "Secure payment is taking longer than expected to open. Please try again in a moment."
            : insufficientFunds
              ? getPaymentFailureMessage(failureReason)
              : String(error?.userMessage || normalizedMessage || "Failed to initialize payment. Please try again.");
      if (isMobile && paymentChoiceRef.current?.method === "momo" && !rawMessage.startsWith("401:")) {
        // Stay on the number screen with a plain message.
        if (orderReleased) pendingOrderRef.current = null;
        const reason = String(error?.userMessage || normalizedMessage);
        setMomoError(insufficientFunds
          ? getPaymentFailureMessage(failureReason || reason)
          : String(error?.userMessage || "") || "We couldn't send the payment request. Check the number and try again.");
        void queryClient.invalidateQueries({ queryKey: ["/api/cart"] });
        void queryClient.invalidateQueries({ queryKey: ["/api/cart/products"] });
        setMobilePayStep("number");
      } else if (isMobile && !rawMessage.startsWith("401:")) {
        setMobilePaymentFailureReason(normalizedMessage);
        setMobilePaymentFailureMessage(friendlyMessage);
        setMobilePaymentNotCompleted(true);
      } else {
        setCheckoutError(friendlyMessage);
        setIsPaymentReviewOpen(true);
      }
    } finally {
      setIsPreparingCheckout(false);
      setIsLaunchingInlinePayment(false);
      setIsVerifyingInlinePayment(false);
      setPaystackWindowStarted(false);
      checkoutSubmissionLockedRef.current = false;
    }
  };

  const createOrderMutation = useMutation({
    mutationFn: (orderData: any) =>
      fetchSameOriginJson<any>("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(orderData),
      }),
    onSuccess: async (data) => {
      await initializeAndPay(data);
    },
    onError: (error: any) => {
      const rawMessage = String(error?.userMessage || error?.message || error?.error || "");
      const friendlyMessage = rawMessage.startsWith("401:")
        ? "Your session expired. Please log in again before placing the order."
        : rawMessage.replace(/^\d+:\s*/, "") || "Failed to create order";
      if (isMobile && paymentChoiceRef.current?.method === "momo") {
        setMomoError(friendlyMessage);
        setMobilePayStep("number");
      } else if (isMobile) {
        setMobilePaymentFailureReason(rawMessage);
        setMobilePaymentFailureMessage(friendlyMessage);
        setMobilePaymentNotCompleted(true);
      } else {
        setCheckoutError(friendlyMessage);
        setIsPaymentReviewOpen(true);
      }
      setIsPreparingCheckout(false);
      checkoutSubmissionLockedRef.current = false;
    },
  });


  // Compute cart-derived values before any early return so hooks below are
  // always called in the same order regardless of cart state.
  const itemsWithProducts = cartItems.map(item => {
    const product = cartProducts.find(p => p.id === item.productId);
    return { ...item, product };
  }).filter(item => item.product);

  const pricingSummary = calculateProductPricingSummary(
    itemsWithProducts.map((item) => ({
      ...item.product!,
      quantity: item.quantity,
    })),
  );
  const subtotal = pricingSummary.subtotal;
  const originalSubtotal = pricingSummary.originalSubtotal;
  const productSavings = pricingSummary.productSavings;
  // Shop coupons: each shop may have one, applied to that shop's items only.
  const cartSellerIds = Array.from(
    new Set(itemsWithProducts.map((item) => item.product?.sellerId).filter(Boolean) as string[]),
  );
  const sellerSubtotalOf = (sellerId: string) =>
    calculateProductPricingSummary(
      itemsWithProducts
        .filter((item) => item.product?.sellerId === sellerId)
        .map((item) => ({ ...item.product!, quantity: item.quantity })),
    ).subtotal;
  const sellerSubtotalsKey = cartSellerIds.map((id) => `${id}:${sellerSubtotalOf(id).toFixed(2)}`).join("|");
  const sellersWithoutCoupon = cartSellerIds.filter((id) => !appliedCoupons.some((c) => c.sellerId === id));

  const { data: availableCoupons = [] } = useQuery<Coupon[]>({
    queryKey: ["/api/coupons/available", "checkout", sellerSubtotalsKey],
    enabled: isAuthenticated && cartSellerIds.length > 0 && subtotal > 0,
    queryFn: async () => {
      const lists = await Promise.all(
        cartSellerIds.map((sellerId) =>
          fetchSameOriginJson<Coupon[]>(
            `/api/coupons/available?sellerId=${encodeURIComponent(sellerId)}&orderTotal=${encodeURIComponent(
              sellerSubtotalOf(sellerId).toFixed(2),
            )}`,
            { cache: "no-store" },
          )
            .then((list) => (Array.isArray(list) ? list.map((c) => ({ ...c, sellerId })) : []))
            .catch(() => [] as Coupon[]),
        ),
      );
      return lists.flat();
    },
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    staleTime: 0,
  });
  const offeredCoupons = availableCoupons.filter((c) => c.sellerId && sellersWithoutCoupon.includes(c.sellerId));

  // Shop names and locations for the phone checkout (public store fields only).
  const shopStoreQueries = useQueries({
    queries: cartSellerIds.map((sellerId) => ({
      queryKey: ["/api/stores/by-seller", sellerId],
      staleTime: 5 * 60_000,
      retry: false,
      queryFn: () => fetchSameOriginJson<{ name?: string; location?: string | null }>(`/api/stores/by-seller/${encodeURIComponent(sellerId)}`),
    })),
  });

  // Bring back coupons applied in the cart (or earlier at checkout) that still fit.
  useEffect(() => {
    if (!user?.id) return;
    if (hasAttemptedCouponRestoreRef.current) return;
    if (!itemsWithProducts.length || !cartSellerIds.length || subtotal <= 0) return;

    hasAttemptedCouponRestoreRef.current = true;
    const saved = readPersistedCheckoutCoupons(user.id).filter((c) => c.sellerId && cartSellerIds.includes(c.sellerId));
    if (!saved.length) return;

    setIsRestoringCoupon(true);
    void Promise.all(
      saved.map((entry) =>
        fetchSameOriginJson<any>("/api/coupons/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: entry.code, sellerId: entry.sellerId, orderTotal: sellerSubtotalOf(entry.sellerId!).toFixed(2) }),
        })
          .then((data) => (data?.valid && data?.coupon ? ({ sellerId: entry.sellerId!, coupon: data.coupon } as AppliedShopCoupon) : null))
          .catch(() => null),
      ),
    )
      .then((results) => {
        const valid = results.filter(Boolean) as AppliedShopCoupon[];
        setAppliedCoupons(valid);
        saved
          .filter((entry) => !valid.some((v) => v.sellerId === entry.sellerId))
          .forEach((entry) => removePersistedCheckoutCoupon(user.id, entry.sellerId!));
      })
      .finally(() => { setIsRestoringCoupon(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sellerSubtotalsKey, itemsWithProducts.length, subtotal, user?.id]);

  // Items couldn't be loaded at all (connection problem): offer a retry instead of
  // showing an empty checkout.
  if (cartItems.length > 0 && productsFailed && !productsLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <div className="max-w-sm text-center" data-testid="checkout-load-failed">
          <h1 className="text-xl font-bold">We couldn't load your items</h1>
          <p className="text-sm text-muted-foreground mt-2">Check your connection and try again. Nothing has been charged.</p>
          <div className="mt-6 flex flex-col gap-2">
            <Button onClick={() => void refetchCartProducts()} data-testid="button-checkout-retry">Try again</Button>
            <Button variant="outline" onClick={() => navigate("/cart")}>Back to cart</Button>
          </div>
        </div>
      </div>
    );
  }

  // While a payment is in progress the cart can empty under us (the server clears
  // bought items once Paystack confirms, and the cart reloads when the shopper comes
  // back from their MoMo prompt). Keep the payment screens up instead of swapping to
  // an empty-cart page.
  const paymentInFlight = Boolean(
    momoSession || mobilePayStep || isRedirectingToSuccess || isVerifyingInlinePayment ||
    isPreparingCheckout || isLaunchingInlinePayment || paystackWindowStarted || createOrderMutation.isPending,
  );

  // Early return AFTER all hooks — cart empty and loading done
  if (!cartItems.length && !productsLoading && !paymentInFlight) {
    if (isMobile) {
      // Phones have their own empty-cart page.
      return <Redirect to="/cart" replace />;
    }
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>Cart is Empty</CardTitle>
            <CardDescription>Add some products to your cart before checking out</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => navigate("/")} className="w-full">
              Continue Shopping
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const selectedZone = deliveryZones.find(z => z.id === selectedZoneId);
  const selectedPickupStation = pickupStations.find((station) => station.id === selectedPickupStationId);
  const usingExternalDeliveryFlow = isExternalRiderSystemEnabled && deliveryMethod !== "pickup";
  const deliveryFeeCommission = !isExternalRiderSystemEnabled ? Number((settings as any)?.deliveryFeeCommission ?? 0) : 0;
  // Each shop's parcel can arrive its own way. The default comes from the
  // choice above; a shop can override it.
  const defaultShopChoice: ShopDeliveryChoice =
    deliveryMethod === "pickup"
      ? { method: "pickup", pickupStationId: selectedPickupStationId, pickupAtShop }
      : isExternalRiderSystemEnabled
        ? { method: externalDeliveryType === "bus" ? "bus" : "third_party" }
        : deliveryMethod === "bus"
          ? { method: "bus" }
          : { method: "rider" };
  const choiceForShop = (sellerId: string): ShopDeliveryChoice => shopChoices[sellerId] ?? defaultShopChoice;
  const shopChoiceList = cartSellerIds.map((sellerId) => ({ sellerId, choice: choiceForShop(sellerId) }));
  const anyShopNeedsAddress = shopChoiceList.length
    ? shopChoiceList.some(({ choice }) => choice.method !== "pickup")
    : deliveryMethod !== "pickup";
  // Own-rider parcels pay the zone fee each (the server works out the same amount).
  const riderShopCount = shopChoiceList.filter(({ choice }) => choice.method === "rider" || (!isExternalRiderSystemEnabled && choice.method === "bus")).length;
  const deliveryShopCount = Math.max(1, riderShopCount);
  const deliveryFeePerShop =
    isExternalRiderSystemEnabled || !selectedZone || riderShopCount === 0
      ? 0
      : Math.round((parseFloat(selectedZone.fee) + deliveryFeeCommission) * 100) / 100;
  const deliveryFee = deliveryFeePerShop * riderShopCount;
  // One summary line per way of receiving (same wording on phone and desktop).
  const deliverySummaryLines = (["rider", "third_party", "bus", "pickup"] as const)
    .map((m) => ({ m, count: shopChoiceList.filter(({ choice }) => choice.method === m).length }))
    .filter(({ count }) => count > 0)
    .map(({ m, count }) => ({
      key: m,
      label: `${m === "pickup" ? "Pickup" : m === "bus" ? "Bus" : "Delivery"} (${count} ${count === 1 ? "parcel" : "parcels"})`,
      value:
        m === "pickup"
          ? "Free"
          : m === "rider" || !isExternalRiderSystemEnabled
            ? formatPrice(deliveryFeePerShop * count)
            : m === "bus"
              ? "Pay the bus"
              : "Pay the rider",
    }));
  const deliveryLabelSuffix = deliveryFeePerShop > 0 && riderShopCount > 1 ? ` (${riderShopCount} shops)` : "";

  // Each coupon is worked out on its own shop's items, as the server does.
  const couponDiscountBySeller = new Map(
    appliedCoupons.map((c) => {
      const shopSubtotal = sellerSubtotalOf(c.sellerId);
      const meetsMinimum = shopSubtotal >= (Number(c.coupon.minimumPurchase) || 0);
      return [c.sellerId, meetsMinimum ? couponDiscountFor(c.coupon, shopSubtotal) : 0] as const;
    }),
  );
  const couponDiscount = Array.from(couponDiscountBySeller.values()).reduce((sum, value) => sum + value, 0);
  const discountedSubtotal = Math.max(0, subtotal - couponDiscount);
  const processingFeePercent = Number(settings?.processingFeePercent ?? "1.95");
  const processingFeeRate = Number.isFinite(processingFeePercent) ? processingFeePercent / 100 : 0.0195;
  // The server charges Paystack's fee per shop order (each rounded up to the
  // pesewa), so add it up per shop here too: the total shown is what's charged.
  const shopDeliveryFee = (sellerId: string) => {
    const choice = choiceForShop(sellerId);
    return choice.method === "rider" || (!isExternalRiderSystemEnabled && choice.method === "bus") ? deliveryFeePerShop : 0;
  };
  const processingFee = cartSellerIds.length > 0
    ? cartSellerIds.reduce(
        (sum, sellerId) =>
          sum +
          computeExactProcessingFee(
            Math.max(0, sellerSubtotalOf(sellerId) - (couponDiscountBySeller.get(sellerId) || 0)) + shopDeliveryFee(sellerId),
            processingFeeRate,
          ),
        0,
      )
    : computeExactProcessingFee(discountedSubtotal + deliveryFee, processingFeeRate);
  const total = discountedSubtotal + deliveryFee + processingFee;
  const isInlinePaymentBusy =
    createOrderMutation.isPending || isPreparingCheckout || isLaunchingInlinePayment || isVerifyingInlinePayment;

  const handleApplyCoupon = () => {
    if (!couponCode.trim()) {
      toast({
        title: "Invalid Input",
        description: "Please enter a coupon code",
        variant: "destructive",
      });
      return;
    }
    if (!sellersWithoutCoupon.length) {
      toast({ title: "Coupons applied", description: "Every shop in this order already has a coupon." });
      return;
    }
    validateCouponMutation.mutate({
      code: couponCode.trim().toUpperCase(),
      sellers: sellersWithoutCoupon.map((sellerId) => ({ sellerId, subtotal: sellerSubtotalOf(sellerId) })),
    });
  };

  const handleQuickApplyCoupon = (coupon: Coupon) => {
    if (!coupon.sellerId) return;
    validateCouponMutation.mutate({
      code: String(coupon.code || "").trim().toUpperCase(),
      sellers: [{ sellerId: coupon.sellerId, subtotal: sellerSubtotalOf(coupon.sellerId) }],
    });
  };

  const syncCheckoutDetailsToProfile = async () => {
    const trimmedPhone = normalizeGhanaPhoneNumber(String(deliveryPhone || "").trim());
    const trimmedAddress = String(deliveryAddress || "").trim();
    const currentPhone = String(profile?.phone || user?.phone || "").trim();
    const currentAddress = String(profile?.businessAddress || "").trim();

    const updatePayload: Record<string, string> = {};

    if (trimmedPhone && trimmedPhone !== currentPhone) {
      updatePayload.phone = trimmedPhone;
    }

    if (anyShopNeedsAddress && trimmedAddress && trimmedAddress !== currentAddress) {
      updatePayload.businessAddress = trimmedAddress;
    }

    if (!Object.keys(updatePayload).length) return;

    await fetchSameOriginJson("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatePayload),
    });

    await queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
    await queryClient.invalidateQueries({ queryKey: ["/api/profile"] });
  };

  const validateCheckoutBeforePayment = async () => {
    const authenticated = await ensureAuthenticated();
    if (!authenticated) {
      toast({
        title: "Session expired",
        description: "Please log in again to continue with checkout.",
        variant: "destructive",
      });
      navigate("/auth");
      return;
    }

    const normalizedPhone = normalizeGhanaPhoneNumber(deliveryPhone);
    if (!String(deliveryPhone || "").trim()) {
      toast({
        title: "Missing Information",
        description: "Please provide a contact phone number before checkout.",
        variant: "destructive",
      });
      return false;
    }

    if (!isValidGhanaPhoneNumber(normalizedPhone)) {
      toast({
        title: "Invalid Phone Number",
        description: "Please enter a valid Ghana phone number such as 0241234567 or +233241234567.",
        variant: "destructive",
      });
      return false;
    }

    if (normalizedPhone !== deliveryPhone) {
      setDeliveryPhone(normalizedPhone);
    }

    if (anyShopNeedsAddress && !String(deliveryAddress || "").trim()) {
      toast({
        title: "Missing Information",
        description: "Please provide a delivery address",
        variant: "destructive",
      });
      return false;
    }

    if (!isExternalRiderSystemEnabled && riderShopCount > 0 && !selectedZoneId) {
      toast({
        title: "Missing Information",
        description: "Please select a delivery zone",
        variant: "destructive",
      });
      return false;
    }
    if (anyShopNeedsAddress && (deliveryLat == null || deliveryLng == null)) {
      toast({
        title: "Location Required",
        description: usingExternalDeliveryFlow
          ? "Pin your exact delivery location on the map so customer service can coordinate external delivery."
          : "Pin your exact delivery location on the map so rider navigation works.",
        variant: "destructive",
      });
      return false;
    }
    if (
      anyShopNeedsAddress &&
      (deliveryLat! < -90 || deliveryLat! > 90 || deliveryLng! < -180 || deliveryLng! > 180)
    ) {
      toast({
        title: "Invalid Location",
        description: "Selected map coordinates are invalid. Please choose location again.",
        variant: "destructive",
      });
      return false;
    }

    const pickupShopMissingPoint = shopChoiceList.some(
      ({ choice }) => choice.method === "pickup" && pickupStations.length > 0 && !choice.pickupStationId && !choice.pickupAtShop,
    );
    if (pickupShopMissingPoint) {
      toast({
        title: "Missing Information",
        description: "Please choose a pickup station",
        variant: "destructive",
      });
      return false;
    }

    return true;
  };

  const submitCheckoutForInlinePayment = async () => {
    if (checkoutSubmissionLockedRef.current || isInlinePaymentBusy) {
      return;
    }
    setCheckoutError("");
    checkoutSubmissionLockedRef.current = true;
    setIsPreparingCheckout(true);
    let isValid: boolean | undefined;
    try {
      isValid = await validateCheckoutBeforePayment();
    } catch (error: any) {
      setIsPreparingCheckout(false);
      checkoutSubmissionLockedRef.current = false;
      toast({
        title: "Checkout could not start",
        description: error?.message || "Please check your connection and try again.",
        variant: "destructive",
      });
      return;
    }
    if (!isValid) {
      setIsPreparingCheckout(false);
      checkoutSubmissionLockedRef.current = false;
      return;
    }

    // Saving a convenience copy to the profile must not block payment if that
    // request is slow or unavailable.
    void syncCheckoutDetailsToProfile().catch((profileError) => {
      console.warn("[checkout] Could not save checkout details to profile:", profileError);
    });

    const sellerId = itemsWithProducts[0]?.product?.sellerId || user?.id;
    const toOrderDelivery = (choice: ShopDeliveryChoice) =>
      choice.method === "pickup"
        ? { deliveryMethod: "pickup", externalDeliveryType: null, externalDeliveryByBus: false, deliveryZoneId: choice.pickupAtShop ? null : choice.pickupStationId || null }
        : isExternalRiderSystemEnabled
          ? { deliveryMethod: "rider", externalDeliveryType: choice.method === "bus" ? "bus" : "third_party", externalDeliveryByBus: choice.method === "bus", deliveryZoneId: null }
          : { deliveryMethod: choice.method === "bus" ? "bus" : "rider", externalDeliveryType: null, externalDeliveryByBus: false, deliveryZoneId: selectedZoneId || null };
    const deliveryBySeller = Object.fromEntries(shopChoiceList.map(({ sellerId: id, choice }) => [id, toOrderDelivery(choice)]));
    // The order-level choice: the first shop that needs delivery, otherwise pickup.
    const primaryChoice = shopChoiceList.find(({ choice }) => choice.method !== "pickup")?.choice ?? shopChoiceList[0]?.choice ?? defaultShopChoice;
    const topLevelDelivery = toOrderDelivery(primaryChoice);

    const orderData = {
      items: itemsWithProducts.map(item => {
        const discountedPrice = getCurrentSellingPrice(item.product!);
        return {
          productId: item.productId,
          variantId: item.variantId || null,
          selectedColor: item.selectedColor || null,
          selectedSize: item.selectedSize || null,
          selectedImageIndex: Number.isFinite(Number(item.selectedImageIndex))
            ? Math.max(0, Number(item.selectedImageIndex) || 0)
            : 0,
          quantity: item.quantity,
          price: discountedPrice.toFixed(2),
          total: (discountedPrice * item.quantity).toFixed(2),
        };
      }),
      sellerId,
      ...topLevelDelivery,
      // Each shop's parcel and how it reaches the buyer.
      deliveryBySeller,
      pickupAtShop: shopChoiceList.some(({ choice }) => choice.method === "pickup" && choice.pickupAtShop),
      deliveryAddress: deliveryAddress.trim() || null,
      deliveryPhone: normalizeGhanaPhoneNumber(deliveryPhone.trim()) || null,
      deliveryLatitude: deliveryLat,
      deliveryLongitude: deliveryLng,
      deliveryFee: deliveryFee.toFixed(2),
      subtotal: subtotal.toFixed(2),
      couponCode: appliedCoupons[0]?.coupon.code || null,
      couponCodes: appliedCoupons.filter((c) => (couponDiscountBySeller.get(c.sellerId) || 0) > 0).map((c) => c.coupon.code),
      couponDiscount: couponDiscount > 0 ? couponDiscount.toFixed(2) : null,
      processingFee: processingFee.toFixed(2),
      total: total.toFixed(2),
      currency: currency,
      status: "pending",
    };

    // If we already have a pending order from a prior attempt, reuse it to avoid duplicates
    if (pendingOrderRef.current) {
      checkoutSubmissionLockedRef.current = true;
      await initializeAndPay(pendingOrderRef.current);
      return;
    }

    createOrderMutation.mutate(orderData);
  };

  const handlePlaceOrder = async () => {
    if (checkoutSubmissionLockedRef.current || isInlinePaymentBusy) return;
    setIsPreparingCheckout(true);
    let isValid: boolean | undefined;
    try {
      isValid = await validateCheckoutBeforePayment();
    } catch (error: any) {
      setIsPreparingCheckout(false);
      toast({
        title: "Checkout could not start",
        description: error?.message || "Please check your connection and try again.",
        variant: "destructive",
      });
      return;
    }
    setIsPreparingCheckout(false);
    if (!isValid) return;
    setIsPaymentReviewOpen(true);
  };

  if (isMobile) {
    const shops = cartSellerIds.map((sellerId, index) => {
      const store = shopStoreQueries[index]?.data;
      return { sellerId, name: String(store?.name || "Shop"), location: store?.location ? String(store.location) : null };
    });
    if (mobileScreen === "details") {
      return (
        <MobileDeliveryDetails
          isDark={isDarkMobile}
          externalMode={isExternalRiderSystemEnabled}
          showMap={showCheckoutDeliveryMap}
          initial={mobileDetails}
          defaultPhone={deliveryPhone || String(profile?.phone || user?.phone || "")}
          pickupStations={pickupStations}
          zones={deliveryZones}
          deliveryFeeCommission={Number((settings as any)?.deliveryFeeCommission ?? 0)}
          shops={shops}
          formatPrice={formatPrice}
          onBack={() => setMobileScreen("checkout")}
          onSave={(value) => {
            applyMobileDelivery(value);
            writeSavedMobileDelivery(user?.id, value);
            setMobileScreen("checkout");
            window.scrollTo(0, 0);
          }}
        />
      );
    }
    const groups: CheckoutShopGroup[] = shops.map((shop) => {
      const applied = appliedCoupons.find((entry) => entry.sellerId === shop.sellerId);
      const appliedAmount = couponDiscountBySeller.get(shop.sellerId) || 0;
      const offer = !applied ? offeredCoupons.find((coupon) => coupon.sellerId === shop.sellerId) : undefined;
      return {
        ...shop,
        lines: itemsWithProducts
          .filter((item) => item.product?.sellerId === shop.sellerId)
          .map((item) => {
            const imageIndex = Number(item.selectedImageIndex) || 0;
            const images = Array.isArray(item.product!.images) ? item.product!.images : [];
            return {
              id: item.id,
              name: item.product!.name,
              image: images[imageIndex] || images[0] || null,
              option: [item.selectedSize ? `Size ${item.selectedSize}` : "", item.selectedColor || ""].filter(Boolean).join(" · "),
              quantity: item.quantity,
              lineTotal: getCurrentSellingPrice(item.product!) * item.quantity,
            };
          }),
        choice: choiceForShop(shop.sellerId),
        coupon: applied && appliedAmount > 0 ? { code: String(applied.coupon.code), amount: appliedAmount } : null,
        onRemoveCoupon: applied ? () => removeAppliedCoupon(shop.sellerId) : undefined,
        offer: offer
          ? {
              code: offer.code,
              label: `${offer.code} · ${offer.discountType === "percentage" ? `${offer.discountValue}% off` : `${formatPrice(parseFloat(offer.discountValue))} off`} this shop`,
              onApply: () => handleQuickApplyCoupon(offer),
            }
          : null,
      };
    });
    const payingByMomo = paymentChoiceRef.current?.method === "momo";
    if (cartItems.length > 0 && total > 0) lastPayAmountRef.current = formatPrice(total);
    const payAmountLabel = cartItems.length > 0 ? formatPrice(total) : (lastPayAmountRef.current || formatPrice(total));
    const mobilePaymentState: "opening" | "confirming" | null =
      isVerifyingInlinePayment || isRedirectingToSuccess
        ? "confirming"
        : (createOrderMutation.isPending || isPreparingCheckout || isLaunchingInlinePayment) && !paystackWindowStarted && !payingByMomo
          ? "opening"
          : null;
    const startMobilePay = async () => {
      if (isInlinePaymentBusy) return;
      setIsPreparingCheckout(true);
      let ok: boolean | undefined;
      try {
        ok = await validateCheckoutBeforePayment();
      } catch (error: any) {
        setIsPreparingCheckout(false);
        toast({
          title: "Checkout could not start",
          description: error?.message || "Please check your connection and try again.",
          variant: "destructive",
        });
        return;
      }
      setIsPreparingCheckout(false);
      if (!ok) return;
      setMobilePaymentNotCompleted(false);
      setMobilePaymentFailureReason("");
      setMobilePaymentFailureMessage("");
      setMobilePayStep("choose");
    };
    return (
      <>
      {mobilePaymentState === "opening" && <PaymentStatusScreen state="opening" isDark={isDarkMobile} />}
      {mobilePaymentState === "confirming" && (
        <PaymentStatusScreen state="confirming" isDark={isDarkMobile} amountLabel={payAmountLabel}
          methodLabel={paymentChoiceRef.current?.method === "momo" ? "Mobile Money" : "Card"} />
      )}
      {!mobilePaymentState && mobilePaymentNotCompleted && (
        <PaymentStatusScreen
          state="failed"
          isDark={isDarkMobile}
          amountLabel={payAmountLabel}
          failureMessage={mobilePaymentFailureMessage || getPaymentFailureMessage(mobilePaymentFailureReason)}
          onRetry={() => { setMobilePaymentNotCompleted(false); setMobilePaymentFailureReason(""); setMobilePaymentFailureMessage(""); setMobilePayStep("choose"); }}
          onClose={() => { setMobilePaymentNotCompleted(false); setMobilePaymentFailureMessage(""); }}
        />
      )}
      {!mobilePaymentState && mobilePayStep === "choose" && (
        <PayMethodSheet
          isDark={isDarkMobile}
          amountLabel={payAmountLabel}
          onClose={() => setMobilePayStep(null)}
          onMobileMoney={() => { setMomoError(""); setMobilePayStep("number"); }}
          onCard={() => {
            paymentChoiceRef.current = { method: "card" };
            setMobilePayStep(null);
            void submitCheckoutForInlinePayment();
          }}
        />
      )}
      {!mobilePaymentState && mobilePayStep === "number" && !momoSession && (
        <MomoNumberScreen
          isDark={isDarkMobile}
          amountLabel={payAmountLabel}
          initialNumber={(paymentChoiceRef.current as any)?.phone || mobileDetails?.phone || ""}
          initialNetwork={(paymentChoiceRef.current as any)?.provider || ""}
          busy={isInlinePaymentBusy}
          error={momoError}
          onBack={() => setMobilePayStep("choose")}
          onPay={(provider, phone) => {
            paymentChoiceRef.current = { method: "momo", provider, phone };
            setMomoError("");
            void submitCheckoutForInlinePayment();
          }}
        />
      )}
      {!mobilePaymentState && momoSession && (
        <MomoApproveScreen
          isDark={isDarkMobile}
          reference={momoSession.reference}
          phone={momoSession.phone}
          initialStatus={momoSession.status}
          provider={momoSession.provider}
          amountLabel={payAmountLabel}
          onPaid={(orderId) => { setMomoSession(null); paymentChoiceRef.current = null; finishPaidCheckout(orderId, momoSession.reference); }}
          onFailed={(reason) => {
            setMomoSession(null);
            pendingOrderRef.current = null;
            setMobilePaymentFailureReason(reason || "");
            setMobilePaymentNotCompleted(true);
            void queryClient.invalidateQueries({ queryKey: ["/api/cart"] });
            void queryClient.invalidateQueries({ queryKey: ["/api/cart/products"] });
            void queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
          }}
          onChangeNumber={() => { setMomoSession(null); setMobilePayStep("number"); }}
        />
      )}
      <MobileCheckout
        isDark={isDarkMobile}
        details={mobileDetails}
        externalMode={isExternalRiderSystemEnabled}
        pickupStations={pickupStations}
        onChooseDelivery={(sellerId, choice) => setShopChoices((current) => ({ ...current, [sellerId]: choice }))}
        groups={groups}
        itemCount={itemsWithProducts.reduce((sum, item) => sum + item.quantity, 0)}
        subtotal={subtotal}
        couponTotal={couponDiscount}
        deliveryFee={deliveryFee}
        processingPercent={processingFeePercent}
        processingFee={processingFee}
        total={total}
        busy={isInlinePaymentBusy || isRedirectingToSuccess}
        busyLabel={isVerifyingInlinePayment || isRedirectingToSuccess ? "Confirming payment…" : "Opening secure payment…"}
        formatPrice={formatPrice}
        onBack={() => navigate("/cart")}
        onEditDetails={() => { setMobileScreen("details"); window.scrollTo(0, 0); }}
        onPay={() => void startMobilePay()}
        unavailableCount={unavailableCartItems.length}
        onRemoveUnavailable={() => void removeUnavailableItems()}
        removingUnavailable={removingUnavailable}
      />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Location change warning modal */}
      {showLocationChangeWarning && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-background shadow-2xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-900/40">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
              </div>
              <div>
                <p className="font-semibold text-sm">Change Detected Location?</p>
                <p className="text-xs text-muted-foreground mt-0.5">Your location was automatically detected</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              Our system has already detected your accurate location. Providing an incorrect delivery address can lead to failed or delayed deliveries. Are you sure you want to change it?
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowLocationChangeWarning(false)}
                className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium py-2.5 transition-colors"
              >
                Keep
              </button>
              <button
                onClick={() => {
                  setLocationAutoDetected(false);
                  setShowLocationChangeWarning(false);
                  if (pendingMapLocationRef.current) {
                    setDeliveryLat(pendingMapLocationRef.current.lat);
                    setDeliveryLng(pendingMapLocationRef.current.lng);
                    pendingMapLocationRef.current = null;
                  } else {
                    setDeliveryLat(null);
                    setDeliveryLng(null);
                  }
                }}
                className="flex-1 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium py-2.5 transition-colors"
              >
                Change Location
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="container max-w-7xl mx-auto px-4 py-8">
        <Button
          variant="ghost"
          onClick={() => navigate("/")}
          className="mb-6"
          data-testid="button-back"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Shopping
        </Button>

        <div className="grid md:grid-cols-3 gap-8">
          <div className="md:col-span-2 space-y-6">
            {unavailableCartItems.length > 0 && (
              <div className="flex items-start gap-3 rounded-xl border p-4" data-testid="checkout-unavailable">
                <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold text-sm">
                    {unavailableCartItems.length === 1 ? "1 item in your cart is no longer available" : `${unavailableCartItems.length} items in your cart are no longer available`}
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">The shop may have removed it. You can still pay for the rest.</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => void removeUnavailableItems()} disabled={removingUnavailable}>
                  {removingUnavailable ? "Removing…" : "Remove"}
                </Button>
              </div>
            )}
            <Card data-testid="card-delivery-method">
              <CardHeader>
                <CardTitle>Delivery Method</CardTitle>
                <CardDescription>
                  {hasResolvedSettings ? "Choose how you want to receive your order" : "Loading delivery options..."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!hasResolvedSettings ? (
                  <div className="rounded-xl border border-white/10 bg-muted/20 px-4 py-5 text-sm text-muted-foreground">
                    Checking the current delivery configuration...
                  </div>
                ) : (
                <RadioGroup
                  key={isExternalRiderSystemEnabled ? "external-delivery-mode" : "internal-rider-mode"}
                  value={deliveryMethod}
                  onValueChange={(value) => setDeliveryMethod(value as any)}
                  className="space-y-3"
                >
                  <div className="flex items-center space-x-3 rounded-lg border px-4 py-4">
                    <RadioGroupItem value="pickup" id="pickup" data-testid="radio-pickup" />
                    <Label htmlFor="pickup" className="flex-1 cursor-pointer flex items-center gap-3">
                      <Package className="h-5 w-5 text-muted-foreground" />
                      <div>
                        <div className="font-medium">Pickup</div>
                        <div className="text-sm text-muted-foreground">Collect it yourself from the shop · Free</div>
                      </div>
                    </Label>
                  </div>

                  {deliveryMethod === "pickup" && (
                    <div className="space-y-2 rounded-lg border border-border px-4 py-4">
                      <Label htmlFor="pickup-station" className="text-sm font-medium">
                        Pickup location
                      </Label>
                      {pickupStations.length > 0 ? (
                        <Select
                          value={pickupAtShop ? "__shop__" : selectedPickupStationId || undefined}
                          onValueChange={(value) => {
                            if (value === "__shop__") {
                              setPickupAtShop(true);
                              setSelectedPickupStationId("");
                            } else {
                              setPickupAtShop(false);
                              setSelectedPickupStationId(value);
                            }
                          }}
                        >
                          <SelectTrigger id="pickup-station" data-testid="select-pickup-station">
                            <SelectValue placeholder="Select a pickup location" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__shop__">At the shop</SelectItem>
                            {pickupStations.map((station) => {
                              const locationBits = [station.name, station.city, station.region]
                                .map((value) => String(value || "").trim())
                                .filter(Boolean);
                              return (
                                <SelectItem key={station.id} value={station.id}>
                                  {locationBits.join(", ")}
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          You collect from the shop. Each shop tells you when your order is ready.
                        </p>
                      )}
                      <div className="space-y-2 pt-2">
                        <Label htmlFor="pickup-phone" className="text-sm font-medium">
                          Contact phone number
                        </Label>
                        <Input
                          id="pickup-phone"
                          type="tel"
                          placeholder="0241234567 or +233241234567"
                          value={deliveryPhone}
                          onChange={(e) => setDeliveryPhone(e.target.value)}
                          data-testid="input-pickup-phone"
                        />
                      </div>
                    </div>
                  )}

                  {isExternalRiderSystemEnabled ? (
                    <>
                      <div className="flex items-center space-x-3 rounded-lg border px-4 py-4">
                        <RadioGroupItem value="rider" id="external-delivery" data-testid="radio-external-delivery" />
                        <Label htmlFor="external-delivery" className="flex-1 cursor-pointer flex items-center gap-3">
                          <Bike className="h-5 w-5 text-muted-foreground" />
                          <div>
                            <div className="font-medium">Delivery</div>
                            <div className="text-sm text-muted-foreground">
                              {externalDeliveryType === "bus"
                                ? DELIVERY_COPY.bus.title
                                : "Yango or Bolt rider, booked by the shop"}
                            </div>
                          </div>
                        </Label>
                      </div>

                      {deliveryMethod === "rider" && (
                        <div className="space-y-2 rounded-lg border border-border px-4 py-4">
                          <Label htmlFor="external-delivery-type" className="text-sm font-medium">
                            Delivery arrangement
                          </Label>
                          <Select
                            value={externalDeliveryType}
                            onValueChange={(value) => setExternalDeliveryType(value as "third_party" | "bus")}
                          >
                            <SelectTrigger id="external-delivery-type" data-testid="select-external-delivery-type">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="third_party">{DELIVERY_COPY.third_party.title}</SelectItem>
                              <SelectItem value="bus">{DELIVERY_COPY.bus.title}</SelectItem>
                            </SelectContent>
                          </Select>
                          <p className="text-sm text-muted-foreground">
                            {externalDeliveryType === "bus"
                              ? DELIVERY_COPY.bus.sub
                              : DELIVERY_COPY.third_party.sub}
                          </p>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="flex items-center space-x-3 rounded-lg border px-4 py-4">
                        <RadioGroupItem value="bus" id="bus" data-testid="radio-bus" />
                        <Label htmlFor="bus" className="flex-1 cursor-pointer flex items-center gap-3">
                          <Building2 className="h-5 w-5 text-muted-foreground" />
                          <div>
                            <div className="font-medium">Bus Delivery</div>
                            <div className="text-sm text-muted-foreground">Delivered via bus</div>
                          </div>
                        </Label>
                      </div>

                      <div className="flex items-center space-x-3 rounded-lg border px-4 py-4">
                        <RadioGroupItem value="rider" id="rider" data-testid="radio-rider" />
                        <Label htmlFor="rider" className="flex-1 cursor-pointer flex items-center gap-3">
                          <Bike className="h-5 w-5 text-muted-foreground" />
                          <div>
                            <div className="font-medium">Rider Delivery</div>
                            <div className="text-sm text-muted-foreground">Fast delivery by rider</div>
                          </div>
                        </Label>
                      </div>
                    </>
                  )}
                </RadioGroup>
                )}
              </CardContent>
            </Card>

            {cartSellerIds.length > 1 && hasResolvedSettings && (
              <Card data-testid="card-shop-delivery">
                <CardHeader>
                  <CardTitle>Each shop's parcel</CardTitle>
                  <CardDescription>Shops pack and send separately. Choose how each parcel reaches you.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {cartSellerIds.map((sellerId, index) => {
                    const store = shopStoreQueries[index]?.data;
                    const choice = choiceForShop(sellerId);
                    const value =
                      choice.method === "pickup"
                        ? choice.pickupAtShop || !choice.pickupStationId ? "pickup-shop" : `station:${choice.pickupStationId}`
                        : choice.method;
                    return (
                      <div key={sellerId} className="flex flex-col gap-2 rounded-lg border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <div className="font-medium truncate">{String(store?.name || "Shop")}</div>
                          <div className="text-sm text-muted-foreground">
                            {choice.method === "pickup"
                              ? store?.location ? `Free · collect at ${store.location}` : "Free · collect at the shop"
                              : choice.method === "rider"
                                ? "A KiyuMart rider brings it"
                                : choice.method === "bus"
                                  ? isExternalRiderSystemEnabled ? "The shop books the bus · you pay the bus fee" : "Delivered via bus"
                                  : "The shop books a rider · pay the rider on arrival"}
                          </div>
                        </div>
                        <Select
                          value={value}
                          onValueChange={(next) => {
                            const nextChoice: ShopDeliveryChoice = next === "pickup-shop"
                              ? { method: "pickup", pickupAtShop: true }
                              : next.startsWith("station:")
                                ? { method: "pickup", pickupStationId: next.slice(8), pickupAtShop: false }
                                : { method: next as MobileDeliveryMethod };
                            setShopChoices((current) => ({ ...current, [sellerId]: nextChoice }));
                          }}
                        >
                          <SelectTrigger className="sm:w-72" data-testid={`select-shop-delivery-${sellerId}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {isExternalRiderSystemEnabled ? (
                              <>
                                <SelectItem value="third_party">{DELIVERY_COPY.third_party.title}</SelectItem>
                                <SelectItem value="bus">{DELIVERY_COPY.bus.title}</SelectItem>
                              </>
                            ) : (
                              <>
                                <SelectItem value="rider">Rider Delivery</SelectItem>
                                <SelectItem value="bus">Bus Delivery</SelectItem>
                              </>
                            )}
                            <SelectItem value="pickup-shop">{DELIVERY_COPY.pickup.title}</SelectItem>
                            {pickupStations.map((station) => (
                              <SelectItem key={station.id} value={`station:${station.id}`}>Pick up at {station.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            )}

            {anyShopNeedsAddress && (
              <Card data-testid="card-delivery-address">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <MapPin className="h-5 w-5" />
                    Delivery Details
                  </CardTitle>
                  <CardDescription>Where should we deliver your order?</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {usingExternalDeliveryFlow && (
                    <p
                      className="text-sm leading-6 text-muted-foreground"
                      data-testid="external-delivery-notice"
                    >
                      {externalDeliveryType === "bus"
                        ? DELIVERY_COPY.bus.sub
                        : DELIVERY_COPY.third_party.sub}
                    </p>
                  )}

                  <div className="relative space-y-2">
                    <Label htmlFor="address">Full Address</Label>
                    <Input
                      id="address"
                      placeholder="Enter your full delivery address"
                      value={deliveryAddress}
                      readOnly={locationAutoDetected}
                      onClick={() => {
                        if (locationAutoDetected) setShowLocationChangeWarning(true);
                      }}
                      onChange={(e) => {
                        if (locationAutoDetected) {
                          setShowLocationChangeWarning(true);
                          return;
                        }
                        setDeliveryAddress(e.target.value);
                        setDeliveryLat(null);
                        setDeliveryLng(null);
                        setShowAddressSuggestions(true);
                      }}
                      onFocus={() => {
                        if (deliveryAddress.trim().length >= 3 || addressSuggestions.length > 0) {
                          setShowAddressSuggestions(true);
                        }
                      }}
                      onBlur={() => {
                        window.setTimeout(() => setShowAddressSuggestions(false), 220);
                      }}
                      autoComplete="street-address"
                      data-testid="input-address"
                    />
                    {showAddressSuggestions && deliveryAddress.trim().length >= 3 ? (
                      <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-border/70 bg-background/95 shadow-2xl backdrop-blur-sm">
                        {isAddressSuggesting ? (
                          <div className="px-3 py-2.5 text-sm text-muted-foreground">
                            Finding matching places in Ghana...
                          </div>
                        ) : addressSuggestions.length === 0 ? (
                          <div className="px-3 py-2.5 text-sm text-muted-foreground">
                            No matching places found yet. Try adding a nearby area, street, or landmark in Ghana.
                          </div>
                        ) : (
                          <div className="max-h-72 overflow-y-auto py-1">
                            {addressSuggestions.map((suggestion, index) => (
                              <button
                                key={`${suggestion.label}-${index}`}
                                type="button"
                                className="flex w-full flex-col items-start gap-1 px-3 py-2.5 text-left transition hover:bg-muted/70"
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => handleSelectAddressSuggestion(suggestion)}
                                data-testid={`address-suggestion-${index}`}
                              >
                                <span className="text-sm font-medium text-foreground">{suggestion.label.split(",").slice(0, 2).join(", ")}</span>
                                <span className="text-xs text-muted-foreground">{suggestion.label}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="phone">Contact Phone Number</Label>
                    <Input
                      id="phone"
                      type="tel"
                      placeholder="0241234567 or +233241234567"
                      value={deliveryPhone}
                      onChange={(e) => setDeliveryPhone(e.target.value)}
                      data-testid="input-delivery-phone"
                    />
                    <p className="text-xs text-muted-foreground">
                      Use a valid Ghana number so delivery and payment support can reach you quickly.
                    </p>
                  </div>

                  {showCheckoutDeliveryMap ? (
                    <div className="mt-3">
                      <AddressMap
                        address={deliveryAddress}
                        onAddressChange={(addr) => {
                          setDeliveryAddress(addr);
                          setLocationAutoDetected(true);
                        }}
                        onLocationChange={(lat, lng) => {
                          if (locationAutoDetected) {
                            pendingMapLocationRef.current = { lat, lng };
                            setShowLocationChangeWarning(true);
                          } else {
                            setDeliveryLat(lat);
                            setDeliveryLng(lng);
                            setLocationAutoDetected(true);
                          }
                        }}
                        selectedCoordinates={deliveryLat != null && deliveryLng != null ? [deliveryLat, deliveryLng] : null}
                        hideCurrentLocationButton={true}
                      />
                    </div>
                  ) : null}
                  {!usingExternalDeliveryFlow && (
                    <div className="space-y-2">
                      <Label htmlFor="zone">Delivery Zone</Label>
                      <Select
                        value={selectedZoneId || undefined}
                        onValueChange={setSelectedZoneId}
                      >
                        <SelectTrigger id="zone" data-testid="select-zone">
                          <SelectValue placeholder="Select a zone" />
                        </SelectTrigger>
                        <SelectContent>
                        {deliveryZones.map((zone) => (
                          <SelectItem key={zone.id} value={zone.id}>
                            {zone.name} ({formatPrice(parseFloat(zone.fee))})
                          </SelectItem>
                        ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            <Card data-testid="card-coupon">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Tag className="h-5 w-5" />
                  Coupon Code
                </CardTitle>
                <CardDescription>Have a coupon? Apply it to get a discount</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {offeredCoupons.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">Available coupons for this order</p>
                    <div className="flex flex-wrap gap-2">
                      {offeredCoupons.map((coupon) => (
                        <button
                          key={coupon.id}
                          type="button"
                          onClick={() => handleQuickApplyCoupon(coupon)}
                          className="rounded-full border border-border/70 bg-muted/30 px-3 py-1.5 text-left text-xs transition hover:border-primary hover:bg-primary/5"
                          data-testid={`button-available-coupon-${coupon.id}`}
                        >
                          <span className="font-semibold">{coupon.code}</span>
                          <span className="ml-2 text-muted-foreground">
                            {coupon.discountType === "percentage"
                              ? `${coupon.discountValue}% off`
                              : `${formatPrice(parseFloat(coupon.discountValue || "0"))} off`}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
                {appliedCoupons.map((applied) => (
                  <div key={applied.sellerId} className="flex items-center justify-between p-3 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800">
                    <div className="flex items-center gap-3">
                      <Badge variant="secondary" className="bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-100" data-testid="badge-coupon-applied">
                        {applied.coupon.code}
                      </Badge>
                      <span className="text-sm font-medium text-green-700 dark:text-green-300" data-testid="text-coupon-discount">
                        {applied.coupon.discountType === "percentage"
                          ? `${applied.coupon.discountValue}% off`
                          : `${formatPrice(parseFloat(applied.coupon.discountValue))} off`}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      {(couponDiscountBySeller.get(applied.sellerId) || 0) > 0 && (
                        <span className="text-sm text-green-600 dark:text-green-400 font-medium" data-testid="text-coupon-amount">
                          -{formatPrice(couponDiscountBySeller.get(applied.sellerId) || 0)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => removeAppliedCoupon(applied.sellerId)}
                        className="text-xs font-medium text-muted-foreground hover:text-destructive"
                        data-testid="button-remove-coupon"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
                {sellersWithoutCoupon.length > 0 ? (
                  <div className="flex gap-2">
                    <Input
                      placeholder="Enter coupon code"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      onKeyPress={(e) => e.key === 'Enter' && handleApplyCoupon()}
                      disabled={validateCouponMutation.isPending || isRestoringCoupon}
                      data-testid="input-coupon"
                    />
                    <Button
                      onClick={handleApplyCoupon}
                      disabled={validateCouponMutation.isPending || isRestoringCoupon || !couponCode.trim()}
                      data-testid="button-apply-coupon"
                    >
                      {validateCouponMutation.isPending || isRestoringCoupon ? "Validating..." : "Apply"}
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>

          <div className="md:col-span-1">
            <Card className="sticky top-4" data-testid="card-order-summary">
              <CardHeader>
                <CardTitle>Order Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-3">
                  {itemsWithProducts.map((item) => {
                    const originalPrice = getOriginalDisplayPrice(item.product!);
                    const discountedPrice = getCurrentSellingPrice(item.product!);
                    const computedDiscount =
                      originalPrice > discountedPrice
                        ? Math.round(((originalPrice - discountedPrice) / originalPrice) * 100)
                        : 0;
                    const discount = computedDiscount > 0 ? computedDiscount : (item.product!.discount || 0);
                    const hasDiscount = discount > 0;
                    
                    return (
                      <div key={item.id} className="flex gap-3" data-testid={`summary-item-${item.id}`}>
                        <div className="flex-1 space-y-1">
                          <div className="text-sm font-medium line-clamp-2">{item.product!.name}</div>
                          <div className="text-sm text-muted-foreground">Qty: {item.quantity}</div>
                          {hasDiscount && (
                            <Badge variant="destructive" className="bg-red-600 text-white dark:bg-red-600 dark:text-white" data-testid={`badge-discount-${item.id}`}>
                              {discount}% OFF
                            </Badge>
                          )}
                        </div>
                        <div className="text-sm text-right flex flex-col justify-start">
                          {hasDiscount && (
                            <div className="text-muted-foreground line-through text-xs mb-1" data-testid={`text-original-price-${item.id}`}>
                              {formatPrice(originalPrice * item.quantity)}
                            </div>
                          )}
                          <div className={`font-medium ${hasDiscount ? 'text-green-600 dark:text-green-400' : ''}`} data-testid={`text-item-total-${item.id}`}>
                            {formatPrice(discountedPrice * item.quantity)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <Separator />

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Items Total</span>
                    <span data-testid="text-checkout-original-subtotal">{formatPrice(originalSubtotal)}</span>
                  </div>
                  {productSavings > 0 && (
                    <div className="flex justify-between text-green-600 dark:text-green-400">
                      <span className="font-medium">Product Discounts</span>
                      <span data-testid="text-product-discounts">-{formatPrice(productSavings)}</span>
                    </div>
                  )}
                  {couponDiscount > 0 && (
                    <div className="flex justify-between text-green-600 dark:text-green-400">
                      <span className="font-medium">Coupon Discount</span>
                      <span data-testid="text-coupon-discount-summary">-{formatPrice(couponDiscount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span data-testid="text-checkout-subtotal">{formatPrice(discountedSubtotal)}</span>
                  </div>
                  {deliverySummaryLines.map((line) => (
                    <div key={line.key} className="flex justify-between">
                      <span className="text-muted-foreground">{line.label}</span>
                      <span data-testid={`text-checkout-delivery-${line.key}`}>{line.value}</span>
                    </div>
                  ))}
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Paystack (charges)</span>
                    <span data-testid="text-checkout-processing">{formatPrice(processingFee)}</span>
                  </div>
                  <Separator />
                  <div className="flex justify-between text-lg font-bold">
                    <span>Total</span>
                    <span data-testid="text-checkout-total">{formatPrice(total)}</span>
                  </div>
                </div>

                <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-md space-y-2">
                  <p className="text-xs font-medium text-blue-900 dark:text-blue-100">
                    Available Payment Methods
                  </p>
                  <div className="space-y-2 text-xs text-blue-700 dark:text-blue-300">
                    <div className="flex items-center gap-2">
                      <CreditCard className="h-4 w-4 shrink-0" />
                      <span>Card (Visa, Mastercard)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Landmark className="h-4 w-4 shrink-0" />
                      <span>Bank Transfer</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Smartphone className="h-4 w-4 shrink-0" />
                      <span>Mobile Money (MTN, Vodafone/Telecel, AirtelTigo)</span>
                    </div>
                  </div>
                </div>

                <Button
                  className="w-full"
                  size="lg"
                  onClick={handlePlaceOrder}
                  disabled={isInlinePaymentBusy}
                  data-testid="button-pay"
                >
                  {isInlinePaymentBusy ? "Preparing secure payment..." : "Review & Pay"}
                </Button>

                <BuyerProtectionNote compact />
                <p className="text-xs text-center text-muted-foreground">
                  By placing your order, you agree to our <a href="/page/terms" className="underline">Terms &amp; Conditions</a>
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <Dialog open={isPaymentReviewOpen} onOpenChange={(open) => !isInlinePaymentBusy && setIsPaymentReviewOpen(open)}>
          <DialogContent className="flex max-h-[92vh] w-[min(96vw,34rem)] flex-col overflow-hidden border-border bg-background p-0 shadow-2xl">
          <div className="border-b border-primary/20 bg-primary/10 px-6 py-5 dark:bg-primary/12">
            <DialogHeader className="space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <DialogTitle className="text-2xl font-semibold tracking-tight">Confirm Secure Payment</DialogTitle>
                  <DialogDescription className="max-w-md text-sm leading-6 text-muted-foreground">
                    Review your order total and continue with your checkout.
                  </DialogDescription>
                </div>
                <div className="rounded-2xl border border-border bg-card p-3 text-muted-foreground dark:text-foreground">
                  <ShieldCheck className="h-5 w-5" />
                </div>
              </div>
            </DialogHeader>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {checkoutError && (
              <div
                role="alert"
                aria-live="assertive"
                className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
                data-testid="checkout-payment-error"
              >
                <p className="font-semibold">We couldn't start your payment</p>
                <p className="mt-1 leading-5">{checkoutError}</p>
              </div>
            )}
            <div className="rounded-2xl border border-border/70 bg-card/70 p-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">Paying now</p>
                  <p className="mt-2 text-3xl font-semibold text-foreground">{formatPrice(total)}</p>
                </div>
                <div className="text-right text-sm text-muted-foreground">
                  <p>{itemsWithProducts.length} item{itemsWithProducts.length === 1 ? "" : "s"}</p>
                  <p>{user?.email || "Signed-in customer"}</p>
                </div>
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-border/70 bg-card/50 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Items subtotal</span>
                <span className="font-medium">{formatPrice(subtotal)}</span>
              </div>
              {couponDiscount > 0 && (
                <div className="flex items-center justify-between text-sm text-primary">
                  <span>Coupon discount</span>
                  <span className="font-medium">-{formatPrice(couponDiscount)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-medium">{formatPrice(discountedSubtotal)}</span>
              </div>
              {deliverySummaryLines.map((line) => (
                <div key={line.key} className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{line.label}</span>
                  <span className="font-medium">{line.value}</span>
                </div>
              ))}

              {deliveryMethod === "pickup" && selectedPickupStation ? (
                <div className="flex items-start justify-between gap-4 text-sm">
                  <span className="text-muted-foreground">Pickup location</span>
                  <div className="text-right">
                    <div className="font-medium">{selectedPickupStation.name}</div>
                    <div className="text-muted-foreground">
                      {[selectedPickupStation.city, selectedPickupStation.region].filter(Boolean).join(", ")}
                    </div>
                  </div>
                </div>
              ) : null}
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Paystack checkout fee</span>
                <span className="font-medium">{formatPrice(processingFee)}</span>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
              <LockKeyhole className="h-4 w-4 shrink-0 text-primary" />
              <span>Secure payment powered by Paystack</span>
            </div>

            {(isLaunchingInlinePayment || isVerifyingInlinePayment) && (
              <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
                Please do not go back, refresh, or leave this page while we complete and confirm your payment.
              </div>
            )}

            <div className="flex justify-center pt-1">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 200 40"
                className="h-8 w-auto"
                role="img"
                aria-label="Paystack"
              >
                <rect width="200" height="40" rx="6" fill="#00B14F" />
                <text
                  x="100"
                  y="26"
                  fill="#FFFFFF"
                  fontFamily="Inter, Arial, sans-serif"
                  fontWeight="700"
                  fontSize="18"
                  textAnchor="middle"
                >
                  Paystack
                </text>
              </svg>
            </div>
          </div>

          <DialogFooter className="border-t border-border/70 bg-muted/20 px-6 py-4 sm:justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsPaymentReviewOpen(false)}
              disabled={isInlinePaymentBusy}
              className="sm:min-w-[9rem]"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void submitCheckoutForInlinePayment()}
              disabled={isInlinePaymentBusy}
              className="sm:min-w-[12rem]"
            >
              {createOrderMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Preparing payment...
                </>
              ) : isPreparingCheckout ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Preparing your order...
                </>
              ) : isLaunchingInlinePayment ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Opening Paystack...
                </>
              ) : isVerifyingInlinePayment ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Confirming payment...
                </>
              ) : (
                <>
                  <CreditCard className="mr-2 h-4 w-4" />
                  Pay {formatPrice(total)}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {(isPreparingCheckout || isLaunchingInlinePayment) && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="w-[min(92vw,24rem)] rounded-3xl border border-white/10 bg-background/95 p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-300">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
            <h3 className="mt-4 text-xl font-semibold">
              {isPreparingCheckout ? "Preparing your order" : "Opening secure payment"}
            </h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {isPreparingCheckout
                ? "Please wait while we prepare your checkout."
                : "Paystack is loading inside the app. Please complete your payment in the popup window that just opened."}
            </p>
          </div>
        </div>
      )}

      {(isVerifyingInlinePayment || isRedirectingToSuccess) && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-[min(92vw,28rem)] rounded-3xl border border-white/10 bg-background/95 p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Loader2 className="h-7 w-7 animate-spin" />
            </div>
            <h3 className="mt-4 text-xl font-semibold">
              {isRedirectingToSuccess ? "Payment confirmed" : "Confirming your payment"}
            </h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {isRedirectingToSuccess
                ? "Your payment is successful. Please stay on this page while we redirect you to the success page."
                : "Please do not go back, close this page, or refresh while we verify your payment and complete your order."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
