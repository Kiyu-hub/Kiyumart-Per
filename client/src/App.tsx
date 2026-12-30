import { lazyWithRetry } from "@/lib/staleChunkReload";
import PaymentSafeBoundary from "@/components/PaymentSafeBoundary";
import PushPrompt from "@/components/PushPrompt";
import ConfirmReceivedPrompt from "@/components/ConfirmReceivedPrompt";
import ManagedStoreModeBanner from "@/components/ManagedStoreModeBanner";
import { Switch, Route, useLocation, useRoute, Redirect } from "wouter";
import * as React from "react";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/lib/auth";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { NotificationProvider } from "@/contexts/NotificationContext";
import { JitsiCallProvider } from "@/contexts/JitsiCallContext";
import { useBranding } from "@/hooks/useBranding";
import LogoLoadingScreen from "@/components/LogoLoadingScreen";
import { useMobileDevice } from "@/hooks/useMobileDevice";

// Eagerly loaded — needed on first paint or used by route guards
import Home from "@/pages/HomeConnected";
import MultiVendorHome from "@/pages/MultiVendorHome";
import AuthPage from "@/pages/AuthPage";
import MaintenancePage from "@/pages/MaintenancePage";
import NotFound from "@/pages/not-found";

// Lazy-loaded — split into separate chunks, loaded on demand
const SocialProductPage = lazyWithRetry(() => import("@/pages/SocialProductPage"));
const CartLinkCheckout = lazyWithRetry(() => import("@/pages/CartLinkCheckout"));
const ProductDetails = lazyWithRetry(() => import("@/pages/ProductDetails"));
const MobileProductDetails = lazyWithRetry(() => import("@/pages/mobile/MobileProductDetails"));
const MobileFoodDetail = lazyWithRetry(() => import("@/pages/mobile/MobileFoodDetail"));
const Cart = lazyWithRetry(() => import("@/pages/Cart"));
const ResetPassword = lazyWithRetry(() => import("@/pages/ResetPassword"));
const AdminDashboardConnected = lazyWithRetry(() => import("@/pages/AdminDashboardConnected"));
const SellerDashboard = lazyWithRetry(() => import("@/pages/SellerDashboardConnected"));
const SellerCustomOrders = lazyWithRetry(() => import("@/pages/SellerCustomOrders"));
const WholesaleQuotes = lazyWithRetry(() => import("@/pages/WholesaleQuotes"));
const CustomOrderNew = lazyWithRetry(() => import("@/pages/CustomOrderNew"));
const CustomOrders = lazyWithRetry(() => import("@/pages/CustomOrders"));
const RiderDashboard = lazyWithRetry(() => import("@/pages/RiderDashboard"));
const BuyerDashboard = lazyWithRetry(() => import("@/pages/BuyerDashboard"));
const BuyerOrders = lazyWithRetry(() => import("@/pages/buyer/BuyerOrders"));
const PickupAgentDashboard = lazyWithRetry(() => import("@/pages/PickupAgentDashboard"));
const AgentDashboard = lazyWithRetry(() => import("@/pages/AgentDashboard"));
const AgentTickets = lazyWithRetry(() => import("@/pages/AgentTickets"));
const AgentCustomers = lazyWithRetry(() => import("@/pages/AgentCustomers"));
const AgentDirectMessages = lazyWithRetry(() => import("@/pages/AgentDirectMessages"));
const AgentNotifications = lazyWithRetry(() => import("@/pages/AgentNotifications"));
const ChatPage = lazyWithRetry(() => import("@/pages/ChatPageConnected"));
const OrderTracking = lazyWithRetry(() => import("@/pages/OrderTracking"));
const LiveTracking = lazyWithRetry(() => import("@/pages/LiveTracking"));
const Checkout = lazyWithRetry(() => import("@/pages/CheckoutConnected"));
const PaymentPage = lazyWithRetry(() => import("@/pages/PaymentPage"));
const PaymentVerifyPage = lazyWithRetry(() => import("@/pages/PaymentVerifyPage"));
const PaymentSuccess = lazyWithRetry(() => import("@/pages/PaymentSuccess"));
const PaymentFailure = lazyWithRetry(() => import("@/pages/PaymentFailure"));
const Notifications = lazyWithRetry(() => import("@/pages/Notifications"));
const Profile = lazyWithRetry(() => import("@/pages/Profile"));
const Settings = lazyWithRetry(() => import("@/pages/Settings"));
const ChangePassword = lazyWithRetry(() => import("@/pages/ChangePassword"));
const AdminSettings = lazyWithRetry(() => import("@/pages/AdminSettings"));
const AdminStoreManager = lazyWithRetry(() => import("@/pages/AdminStoreManager"));
const AdminBranding = lazyWithRetry(() => import("@/pages/AdminBranding"));
const AdminDeliveryTracking = lazyWithRetry(() => import("@/pages/AdminDeliveryTracking"));
const AdminDeliveryZones = lazyWithRetry(() => import("@/pages/AdminDeliveryZones"));
const AdminPickupStations = lazyWithRetry(() => import("@/pages/AdminPickupStations"));
const AdminBannerManager = lazyWithRetry(() => import("@/pages/AdminBannerManager"));
const AdminHeroBanners = lazyWithRetry(() => import("@/pages/AdminHeroBanners"));
const AdminPromotions = lazyWithRetry(() => import("@/pages/AdminPromotions"));
const AdminCategoryManager = lazyWithRetry(() => import("@/pages/AdminCategoryManager"));
const AdminFooterPagesManager = lazyWithRetry(() => import("@/pages/AdminFooterPagesManager"));
const AdminPlatformEarnings = lazyWithRetry(() => import("@/pages/AdminPlatformEarnings"));
const AdminSellersPayouts = lazyWithRetry(() => import("@/pages/AdminSellersPayouts"));
const AdminRiderPayouts = lazyWithRetry(() => import("@/pages/AdminRiderPayouts"));
const AdminProducts = lazyWithRetry(() => import("@/pages/AdminProducts"));
const AdminProductImageSeparator = lazyWithRetry(() => import("@/pages/AdminProductImageSeparator"));
const AdminBulkProductUpload = lazyWithRetry(() => import("@/pages/AdminBulkProductUpload"));
const AdminFoodProducts = lazyWithRetry(() => import("@/pages/AdminFoodProducts"));
const AdminOrders = lazyWithRetry(() => import("@/pages/AdminOrders"));
const AdminOrderActionPage = lazyWithRetry(() => import("@/pages/AdminOrderActionPage"));
const AdminUsers = lazyWithRetry(() => import("@/pages/AdminUsers"));
const AdminSellers = lazyWithRetry(() => import("@/pages/AdminSellers"));
const AdminRiders = lazyWithRetry(() => import("@/pages/AdminRiders"));
const AdminManualRiderAssignment = lazyWithRetry(() => import("@/pages/AdminManualRiderAssignment"));
const AdminAgents = lazyWithRetry(() => import("@/pages/AdminAgents"));
const AdminMessages = lazyWithRetry(() => import("@/pages/AdminMessages"));
const AdminLiveSupportDashboard = lazyWithRetry(() => import("@/pages/AdminLiveSupportDashboard"));
const AdminAnalytics = lazyWithRetry(() => import("@/pages/AdminAnalytics"));
const AdminSystemActivities = lazyWithRetry(() => import("@/pages/AdminSystemActivities"));
const AdminMediaLibrary = lazyWithRetry(() => import("@/pages/AdminMediaLibrary"));
const AdminNotifications = lazyWithRetry(() => import("@/pages/AdminNotifications"));
const SellerMediaLibrary = lazyWithRetry(() => import("@/pages/SellerMediaLibrary"));
const SellerProducts = lazyWithRetry(() => import("@/pages/SellerProducts"));
const SellerCategories = lazyWithRetry(() => import("@/pages/SellerCategories"));
const SellerOrders = lazyWithRetry(() => import("@/pages/SellerOrders"));
const SellerPromotions = lazyWithRetry(() => import("@/pages/SellerPromotions"));
const SellerDeliveries = lazyWithRetry(() => import("@/pages/SellerDeliveries"));
const SellerVerifyPickup = lazyWithRetry(() => import("@/pages/SellerVerifyPickup"));
const SellerNotifications = lazyWithRetry(() => import("@/pages/SellerNotifications"));
const SellerMessages = lazyWithRetry(() => import("@/pages/SellerMessages"));
const SellerAnalytics = lazyWithRetry(() => import("@/pages/SellerAnalytics"));
const SellerSettings = lazyWithRetry(() => import("@/pages/SellerSettings"));
const MobileStoreProfile = lazyWithRetry(() => import("@/pages/mobile/MobileStoreProfile"));
// Phone: the store profile page; desktop keeps the full Profile page.
function SellerStoreProfileRoute() {
  const { isMobile } = useMobileDevice();
  return isMobile ? <MobileStoreProfile /> : <Redirect to="/profile" />;
}
const SellerPaymentSetup = lazyWithRetry(() => import("@/pages/SellerPaymentSetup"));
const RiderDeliveries = lazyWithRetry(() => import("@/pages/RiderDeliveries"));
const RiderActiveRoute = lazyWithRetry(() => import("@/pages/RiderActiveRoute"));
const RiderNotifications = lazyWithRetry(() => import("@/pages/RiderNotifications"));
const RiderMessages = lazyWithRetry(() => import("@/pages/RiderMessages"));
const RiderEarnings = lazyWithRetry(() => import("@/pages/RiderEarnings"));
const RiderSettings = lazyWithRetry(() => import("@/pages/RiderSettings"));
const CategoryPage = lazyWithRetry(() => import("@/pages/CategoryPage"));
const Wishlist = lazyWithRetry(() => import("@/pages/Wishlist"));
const Orders = lazyWithRetry(() => import("@/pages/Orders"));
const CustomerSupport = lazyWithRetry(() => import("@/pages/CustomerSupport"));
const AllProducts = lazyWithRetry(() => import("@/pages/AllProducts"));
const BrowseStores = lazyWithRetry(() => import("@/pages/BrowseStores"));
const SellerStorePage = lazyWithRetry(() => import("@/pages/SellerStorePage"));
const BecomeSellerPage = lazyWithRetry(() => import("@/pages/BecomeSellerPage"));
const BecomeRiderPage = lazyWithRetry(() => import("@/pages/BecomeRiderPage"));
const AdminStoresList = lazyWithRetry(() => import("@/pages/AdminStoresList"));
const AdminUserEdit = lazyWithRetry(() => import("@/pages/AdminUserEdit"));
const AdminUserCreate = lazyWithRetry(() => import("@/pages/AdminUserCreate"));
const RiderEdit = lazyWithRetry(() => import("@/pages/RiderEdit"));
const RiderDetailsPage = lazyWithRetry(() => import("@/pages/RiderDetailsPage"));
const SellerDetailsPage = lazyWithRetry(() => import("@/pages/SellerDetailsPage"));
const BuyerDetailsPage = lazyWithRetry(() => import("@/pages/BuyerDetailsPage"));
const StoreDetailsPage = lazyWithRetry(() => import("@/pages/StoreDetailsPage"));
const AdminApplications = lazyWithRetry(() => import("@/pages/AdminApplications"));
const AdminProductEdit = lazyWithRetry(() => import("@/pages/AdminProductEdit"));
const AdminProductCreate = lazyWithRetry(() => import("@/pages/AdminProductCreate"));
const SuperAdminPermissions = lazyWithRetry(() => import("@/pages/SuperAdminPermissions"));
const SuperAdminMyStores = lazyWithRetry(() => import("@/pages/SuperAdminMyStores"));
const DynamicPage = lazyWithRetry(() => import("@/pages/DynamicPage"));
const SearchPage = lazyWithRetry(() => import("@/pages/SearchPage"));
const EReceipt = lazyWithRetry(() => import("@/pages/EReceipt"));
const PaidReceipts = lazyWithRetry(() => import("@/pages/PaidReceipts"));
const SellerRatings = lazyWithRetry(() => import("@/pages/SellerRatings"));
const PickupAgentEarnings = lazyWithRetry(() => import("@/pages/PickupAgentEarnings"));
const PickupAgentShift = lazyWithRetry(() => import("@/pages/PickupAgentShift"));
const PickupAgentVerifyPage = lazyWithRetry(() => import("@/pages/PickupAgentVerifyPage"));
const AdminPickupVerifyPage = lazyWithRetry(() => import("@/pages/AdminPickupVerifyPage"));
const AdminPlatformHealth = lazyWithRetry(() => import("@/pages/AdminPlatformHealth"));
const AdminSentryIssues = lazyWithRetry(() => import("@/pages/AdminSentryIssues"));
const AdminPlatformAnalytics = lazyWithRetry(() => import("@/pages/AdminPlatformAnalytics"));
const ReferralPage = lazyWithRetry(() => import("@/pages/ReferralPage"));
const GroupChatPage = lazyWithRetry(() => import("@/pages/GroupChatPage"));
const AdminReportedCases = lazyWithRetry(() => import("@/pages/AdminReportedCases"));
const AdminSuggestions = lazyWithRetry(() => import("@/pages/AdminSuggestions"));
const SuggestionsPage = lazyWithRetry(() => import("@/pages/SuggestionsPage"));
const ReportCasePage = lazyWithRetry(() => import("@/pages/ReportCasePage"));
const MobileAllCategories = lazyWithRetry(() => import("@/pages/mobile/MobileAllCategories"));
const MobileAllStores = lazyWithRetry(() => import("@/pages/mobile/MobileAllStores"));
const MobileAllVendors = lazyWithRetry(() => import("@/pages/mobile/MobileAllVendors"));
const BrowseVendors = lazyWithRetry(() => import("@/pages/BrowseVendors"));

// Checkout and payment pages never show a crash: see PaymentSafeBoundary.
function paymentSafe<P extends object>(Page: React.ComponentType<P>) {
  const Wrapped = (props: P) => (
    <PaymentSafeBoundary>
      <Page {...props} />
    </PaymentSafeBoundary>
  );
  return Wrapped;
}
const SafeSocialProductPage = paymentSafe(SocialProductPage);
const SafeCartLinkCheckout = paymentSafe(CartLinkCheckout);
const SafeCheckout = paymentSafe(Checkout);
const SafePaymentVerifyPage = paymentSafe(PaymentVerifyPage);
const SafePaymentSuccess = paymentSafe(PaymentSuccess);
const SafePaymentPage = paymentSafe(PaymentPage);

import { Loader2 } from "lucide-react";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { isSellerPageOn, sellerPageIdForPath } from "@/lib/sellerPages";
import PWAInstallPrompt from "@/components/PWAInstallPrompt";
import PWAUpdateNotifier from "@/components/PWAUpdateNotifier";
import SellerMomoGate from "@/components/SellerMomoGate";
import { MobileBottomTabBar } from "@/components/mobile/MobileBottomTabBar";

function RouteGateLoader() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  );
}

/**
 * Delayed Suspense fallback.
 *
 * When a user navigates between lazy-loaded routes the previous page is
 * unmounted instantly and React shows the Suspense fallback. If the new
 * route resolves quickly (typical: under ~200ms once a chunk is cached) the
 * spinner appears as a one-frame flash. Holding off the fallback for 200ms
 * avoids the flash entirely while still surfacing a spinner when the load
 * is genuinely slow.
 */
function DelayedRouteFallback() {
  const [shown, setShown] = React.useState(false);
  React.useEffect(() => {
    const id = window.setTimeout(() => setShown(true), 200);
    return () => window.clearTimeout(id);
  }, []);
  if (!shown) return null;
  return <RouteGateLoader />;
}

// Injects GA4 and Microsoft Clarity scripts from DB settings — no hardcoded IDs needed
function AnalyticsInjector() {
  const { data } = useQuery<{ googleAnalyticsId: string | null; microsoftClarityId: string | null }>({
    queryKey: ["/api/public/analytics-config"],
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  React.useEffect(() => {
    const gaId = data?.googleAnalyticsId;
    if (gaId && !document.getElementById("ga4-script")) {
      const s1 = document.createElement("script");
      s1.id = "ga4-script";
      s1.async = true;
      s1.src = `https://www.googletagmanager.com/gtag/js?id=${gaId}`;
      document.head.appendChild(s1);
      const s2 = document.createElement("script");
      s2.id = "ga4-inline";
      s2.textContent = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}');`;
      document.head.appendChild(s2);
    }
  }, [data?.googleAnalyticsId]);

  React.useEffect(() => {
    const clarityId = data?.microsoftClarityId;
    if (clarityId && !document.getElementById("clarity-script")) {
      const s = document.createElement("script");
      s.id = "clarity-script";
      s.textContent = `(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y)})(window,document,"clarity","script","${clarityId}");`;
      document.head.appendChild(s);
    }
  }, [data?.microsoftClarityId]);

  return null;
}

function FaviconInjector() {
  const { favicon, primaryColor } = usePlatformSettings();

  React.useEffect(() => {
    if (!favicon) return;

    // Browser tab icon
    document.querySelectorAll<HTMLLinkElement>("link[rel~='icon'], link[rel='shortcut icon']").forEach((el) => {
      el.href = favicon;
    });

    // iOS / Android home screen icon (apple-touch-icon)
    document.querySelectorAll<HTMLLinkElement>("link[rel~='apple-touch-icon']").forEach((el) => {
      el.href = favicon;
    });
  }, [favicon]);

  // Keep PWA status-bar color in sync with admin brand color
  React.useEffect(() => {
    const color = primaryColor || "#ffffff";
    document.querySelectorAll<HTMLMetaElement>("meta[name='theme-color']").forEach((el) => {
      el.content = color;
    });
    document.querySelectorAll<HTMLMetaElement>("meta[name='msapplication-TileColor']").forEach((el) => {
      el.content = color;
    });
  }, [primaryColor]);

  return null;
}

function ProductDetailsRoute() {
  return <React.Suspense fallback={null}><ProductDetailDecider /></React.Suspense>;
}

// Decides which detail UI to render for /product/:id. Food vendor / restaurant
// products use the Bolt-style MobileFoodDetail on BOTH mobile AND desktop (the
// component centres itself in a phone-width column on wide screens). Everything
// else uses the standard desktop ProductDetails or mobile MobileProductDetails.
// A small product+store fetch happens first so we can branch without flashing
// the wrong UI; the same query keys are reused by the chosen page (cache hit).
function ProductDetailDecider() {
  const { isMobile } = useMobileDevice();
  const [, params] = useRoute<{ id: string }>("/product/:id");
  const productId = params?.id || "";
  const { data: product, isLoading: productLoading } = useQuery<{ id: string; storeId?: string | null } & Record<string, any>>({
    queryKey: ["/api/products", productId],
    queryFn: async () => {
      const r = await fetch(`/api/products/${productId}`);
      if (!r.ok) throw new Error("Not found");
      return r.json();
    },
    enabled: !!productId,
  });
  const needStore = !!product?.storeId;
  const { data: store, isLoading: storeLoading } = useQuery<{ id: string; storeType?: string | null; businessType?: string | null; merchantCategory?: string | null } | null>({
    queryKey: ["/api/stores", product?.storeId, "lite-router"],
    queryFn: async () => {
      if (!product?.storeId) return null;
      const r = await fetch(`/api/stores/${product.storeId}`);
      if (!r.ok) return null;
      return r.json();
    },
    enabled: needStore,
    staleTime: 5 * 60_000,
  });

  // Wait until we know the store type before choosing a layout — avoids
  // rendering (and fetching for) the wrong detail page for a frame.
  if (productLoading || (needStore && storeLoading)) {
    return null;
  }

  const isFood =
    store?.businessType === "restaurant" ||
    store?.businessType === "local_vendor" ||
    store?.storeType === "food_beverages" ||
    store?.storeType === "restaurant" ||
    store?.merchantCategory === "QUICK_EATS";

  if (isFood) {
    return <React.Suspense fallback={null}><MobileFoodDetail /></React.Suspense>;
  }
  if (isMobile) {
    return <React.Suspense fallback={null}><MobileProductDetails /></React.Suspense>;
  }
  return <React.Suspense fallback={null}><ProductDetails /></React.Suspense>;
}

function withExternalRiderRouteGuard(Component: React.ComponentType) {
  return function GuardedExternalRiderRoute() {
    const [, navigate] = useLocation();
    const { isExternalRiderSystemEnabled, hasResolvedSettings } = usePlatformSettings();

    React.useEffect(() => {
      if (hasResolvedSettings && isExternalRiderSystemEnabled) {
        navigate("/");
      }
    }, [hasResolvedSettings, isExternalRiderSystemEnabled, navigate]);

    if (!hasResolvedSettings || isExternalRiderSystemEnabled) {
      return <RouteGateLoader />;
    }

    return <Component />;
  };
}

function withAdminExternalRiderFeatureGuard(Component: React.ComponentType) {
  return function GuardedAdminExternalRiderFeatureRoute() {
    const [, navigate] = useLocation();
    const { isExternalRiderSystemEnabled, hasResolvedSettings } = usePlatformSettings();

    React.useEffect(() => {
      if (hasResolvedSettings && isExternalRiderSystemEnabled) {
        navigate("/admin");
      }
    }, [hasResolvedSettings, isExternalRiderSystemEnabled, navigate]);

    if (!hasResolvedSettings || isExternalRiderSystemEnabled) {
      return <RouteGateLoader />;
    }

    return <Component />;
  };
}

// Hides food/restaurant discovery routes when the platform-wide food experience
// is switched off in Super Admin → Settings → Advanced Features.
function withRestaurantsRouteGuard(Component: React.ComponentType, redirectTo = "/") {
  return function GuardedRestaurantsRoute() {
    const [, navigate] = useLocation();
    const { restaurantsEnabled, hasResolvedSettings } = usePlatformSettings();

    React.useEffect(() => {
      if (hasResolvedSettings && !restaurantsEnabled) {
        navigate(redirectTo);
      }
    }, [hasResolvedSettings, restaurantsEnabled, navigate]);

    if (!hasResolvedSettings || !restaurantsEnabled) {
      return <RouteGateLoader />;
    }

    return <Component />;
  };
}

function withSellerFeatureRouteGuard(
  Component: React.ComponentType,
  options: { requireMultiVendor?: boolean; requireInternalRider?: boolean },
) {
  return function GuardedSellerFeatureRoute() {
    const [, navigate] = useLocation();
    const { isExternalRiderSystemEnabled, hasResolvedSettings, isMultiVendor } = usePlatformSettings();
    const { requireMultiVendor = false, requireInternalRider = false } = options;

    const blockedByStoreMode = requireMultiVendor && !isMultiVendor;
    const blockedByRiderMode = requireInternalRider && isExternalRiderSystemEnabled;
    const shouldBlock = hasResolvedSettings && (blockedByStoreMode || blockedByRiderMode);

    React.useEffect(() => {
      if (shouldBlock) {
        navigate("/seller");
      }
    }, [navigate, shouldBlock]);

    if (!hasResolvedSettings || shouldBlock) {
      return <RouteGateLoader />;
    }

    return <Component />;
  };
}

const GuardedRiderDashboard = withExternalRiderRouteGuard(RiderDashboard);
const GuardedRiderDeliveries = withExternalRiderRouteGuard(RiderDeliveries);
const GuardedRiderActiveRoute = withExternalRiderRouteGuard(RiderActiveRoute);
const GuardedRiderNotifications = withExternalRiderRouteGuard(RiderNotifications);
const GuardedRiderMessages = withExternalRiderRouteGuard(RiderMessages);
const GuardedRiderEarnings = withExternalRiderRouteGuard(RiderEarnings);
const GuardedRiderSettings = withExternalRiderRouteGuard(RiderSettings);
const GuardedBecomeRiderPage = withExternalRiderRouteGuard(BecomeRiderPage);
const GuardedAdminRiderPayouts = withAdminExternalRiderFeatureGuard(AdminRiderPayouts);
const GuardedAdminRiders = withAdminExternalRiderFeatureGuard(AdminRiders);
const GuardedRiderEdit = withAdminExternalRiderFeatureGuard(RiderEdit);
const GuardedRiderDetailsPage = withAdminExternalRiderFeatureGuard(RiderDetailsPage);
const GuardedAdminManualRiderAssignment = withAdminExternalRiderFeatureGuard(AdminManualRiderAssignment);
const GuardedAdminDeliveryTracking = withAdminExternalRiderFeatureGuard(AdminDeliveryTracking);
const GuardedAdminDeliveryZones = withAdminExternalRiderFeatureGuard(AdminDeliveryZones);
const GuardedMobileAllVendors = withRestaurantsRouteGuard(MobileAllVendors);
const GuardedBrowseVendors = withRestaurantsRouteGuard(BrowseVendors);
const GuardedAdminFoodProducts = withRestaurantsRouteGuard(AdminFoodProducts, "/admin");
const GuardedSellerPromotions = withSellerFeatureRouteGuard(SellerPromotions, { requireMultiVendor: true });
const GuardedSellerDeliveries = withSellerFeatureRouteGuard(SellerDeliveries, { requireInternalRider: true });

function EmailVerificationGuard({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const [location] = useLocation();
  const currentPath = location.split("?")[0];

  if (!isLoading && user?.emailVerified === false && currentPath !== "/auth") {
    return <Redirect to={`/auth?redirect=${encodeURIComponent(location)}`} />;
  }
  return <>{children}</>;
}

function MaintenanceGuard({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin" || user?.role === "super_admin";
  const [forceMaintenance, setForceMaintenance] = React.useState(false);

  // Listen for instant maintenance signal from any API call that receives a 503
  React.useEffect(() => {
    const handler = () => setForceMaintenance(true);
    window.addEventListener("kiyumart:maintenance", handler);
    return () => window.removeEventListener("kiyumart:maintenance", handler);
  }, []);

  const { data: maintenanceRaw, refetch } = useQuery<{ isMaintenanceMode: boolean; isManualMaintenance?: boolean; isAutoMaintenance: boolean; maintenanceMessage: string | null; maintenanceScheduledEnd: string | null }>({
    queryKey: ["/api/maintenance/status"],
    queryFn: async () => {
      const res = await fetch("/api/maintenance/status", { cache: "no-store" });
      if (!res.ok) return { isMaintenanceMode: false, isAutoMaintenance: false, maintenanceMessage: null, maintenanceScheduledEnd: null };
      return res.json();
    },
    refetchInterval: 60000,
    staleTime: 30000,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    retry: false,
  });

  // Only the super admin's switch counts as maintenance; any automatic flag is ignored.
  const maintenance = maintenanceRaw
    ? {
        ...maintenanceRaw,
        isMaintenanceMode:
          maintenanceRaw.isManualMaintenance !== undefined
            ? Boolean(maintenanceRaw.isManualMaintenance)
            : Boolean(maintenanceRaw.isMaintenanceMode) && !maintenanceRaw.isAutoMaintenance,
      }
    : maintenanceRaw;

  // When the event fires, immediately refetch to get full maintenance status
  React.useEffect(() => {
    if (forceMaintenance) refetch();
  }, [forceMaintenance, refetch]);

  // Clear force flag once server confirms maintenance is off
  React.useEffect(() => {
    if (maintenance && !maintenance.isMaintenanceMode) setForceMaintenance(false);
  }, [maintenance]);

  // Force a full reload when maintenance mode lifts so users see fresh content
  const prevMaintenanceRef = React.useRef<boolean | undefined>(undefined);
  React.useEffect(() => {
    if (prevMaintenanceRef.current === true && maintenance?.isMaintenanceMode === false) {
      window.location.reload();
    }
    prevMaintenanceRef.current = maintenance?.isMaintenanceMode;
  }, [maintenance?.isMaintenanceMode]);

  // While the first status check is in-flight, show nothing — the LogoLoadingScreen
  // is already covering the screen during app init, so there's no visible blank gap.
  // Once the prefetch in App.initializeApp resolves, `maintenance` will be defined
  // immediately and this guard renders in one pass without any flash.
  if (!maintenance && !forceMaintenance) return null;

  if ((forceMaintenance || maintenance?.isMaintenanceMode) && !isAdmin) {
    return <MaintenancePage />;
  }

  return <>{children}</>;
}

function RouteScrollManager() {
  const [location] = useLocation();

  React.useEffect(() => {
    const [pathPart, hashPart] = location.split("#");
    const hasHash = Boolean(hashPart && hashPart.trim().length > 0);

    // Always reset top on route/query changes for both window and dashboard scroll containers.
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    document
      .querySelectorAll<HTMLElement>("[data-route-scroll-container]")
      .forEach((el) => el.scrollTo({ top: 0, left: 0, behavior: "auto" }));

    // If a hash target exists, scroll to that specific section after render.
    if (hasHash) {
      const targetId = decodeURIComponent(hashPart!);
      requestAnimationFrame(() => {
        const target =
          document.getElementById(targetId) ||
          document.querySelector<HTMLElement>(`[data-scroll-target="${targetId}"]`);
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    }
  }, [location]);

  return null;
}

// /buyer: on phones the buyer's account page is Profile (same orders, active
// count and referral as the desktop buyer dashboard).
function BuyerHomeRoute() {
  const { isMobile } = useMobileDevice();
  return isMobile ? <Redirect to="/profile" /> : <BuyerDashboard />;
}

// Old /buyer/tracking/:id links open the one order tracking page.
function BuyerTrackingRedirect() {
  const [, params] = useRoute("/buyer/tracking/:orderId");
  return <Redirect to={`/orders/${params?.orderId ?? ""}`} />;
}

// /stores: phones get the approved storefront-tiles page (MobileAllStores), the
// same page the mobile "See all stores" links open; desktop keeps BrowseStores.
function StoresRoute() {
  const { isMobile } = useMobileDevice();
  return isMobile ? <MobileAllStores /> : <BrowseStores />;
}

function HomeRouter() {
  const { isMultiVendor } = usePlatformSettings();
  return isMultiVendor ? <MultiVendorHome /> : <Home />;
}

/** Sends a seller back to the dashboard when the super admin has switched the current page off. */
function SellerPageGate() {
  const [location] = useLocation();
  const { user } = useAuth();
  const blocked = !isSellerPageOn(user as any, sellerPageIdForPath(location));
  return blocked ? <Redirect to="/seller" /> : null;
}

function Router() {
  // Apply branding colors from database settings
  useBranding();
  
  return (
    <>
      <RouteScrollManager />
      <SellerPageGate />
      <React.Suspense fallback={<DelayedRouteFallback />}>
      <Switch>
        <Route path="/" component={HomeRouter} />
      <Route path="/search" component={SearchPage} />
      <Route path="/products" component={AllProducts} />
      <Route path="/stores" component={StoresRoute} />
      <Route path="/categories" component={MobileAllCategories} />
      <Route path="/mobile/stores" component={MobileAllStores} />
      <Route path="/mobile/vendors" component={GuardedMobileAllVendors} />
      <Route path="/vendors" component={GuardedBrowseVendors} />
      <Route path="/sellers/:id" component={SellerStorePage} />
      <Route path="/product/:id" component={ProductDetailsRoute} />
      <Route path="/p/:slug" component={SafeSocialProductPage} />
      <Route path="/cart/:token" component={SafeCartLinkCheckout} />
      <Route path="/category/:id" component={CategoryPage} />
      <Route path="/cart" component={Cart} />
      <Route path="/auth" component={AuthPage} />
      <Route path="/reset-password" component={ResetPassword} />
      <Route path="/checkout" component={SafeCheckout} />
      <Route path="/payment/verify" component={SafePaymentVerifyPage} />
      <Route path="/payment/success" component={SafePaymentSuccess} />
      <Route path="/payment/failure" component={PaymentFailure} />
      <Route path="/payment/:orderId" component={SafePaymentPage} />
      <Route path="/notifications" component={Notifications} />
      <Route path="/profile" component={Profile} />
      <Route path="/custom-order/:storeId" component={CustomOrderNew} />
      <Route path="/custom-orders/:id" component={CustomOrders} />
      <Route path="/custom-orders" component={CustomOrders} />
      <Route path="/wholesale-quotes/:id" component={WholesaleQuotes} />
      <Route path="/wholesale-quotes" component={WholesaleQuotes} />
      <Route path="/settings" component={Settings} />
      <Route path="/change-password" component={ChangePassword} />
      <Route path="/wishlist" component={Wishlist} />
      <Route path="/profile/receipts" component={PaidReceipts} />
      <Route path="/orders/:id/receipt" component={EReceipt} />
      <Route path="/orders/:id" component={OrderTracking} />
      <Route path="/orders" component={Orders} />
      <Route path="/support" component={CustomerSupport} />
      <Route path="/become-seller" component={BecomeSellerPage} />
      <Route path="/become-rider" component={GuardedBecomeRiderPage} />
      <Route path="/admin" component={AdminDashboardConnected} />
      <Route path="/admin/stores" component={AdminStoresList} />
      <Route path="/admin/stores/:id" component={StoreDetailsPage} />
      <Route path="/admin/my-stores" component={SuperAdminMyStores} />
      <Route path="/admin/store" component={AdminStoreManager} />
      <Route path="/admin/settings" component={AdminSettings} />
      <Route path="/admin/sellers-payouts" component={AdminSellersPayouts} />
      <Route path="/admin/riders-payouts" component={GuardedAdminRiderPayouts} />
      <Route path="/admin/branding" component={AdminBranding} />
      <Route path="/admin/delivery-tracking" component={GuardedAdminDeliveryTracking} />
      <Route path="/admin/zones" component={GuardedAdminDeliveryZones} />
      <Route path="/admin/delivery-zones" component={GuardedAdminDeliveryZones} />
      <Route path="/admin/pickup-stations" component={AdminPickupStations} />
      <Route path="/admin/pickup-verify" component={AdminPickupVerifyPage} />
      <Route path="/admin/banners" component={AdminBannerManager} />
      <Route path="/admin/hero-banners" component={AdminHeroBanners} />
      <Route path="/admin/promotions" component={AdminPromotions} />
      <Route path="/admin/categories" component={AdminCategoryManager} />
      <Route path="/admin/footer-pages" component={AdminFooterPagesManager} />
      <Route path="/admin/platform-earnings" component={AdminPlatformEarnings} />
      <Route path="/admin/media-library" component={AdminMediaLibrary} />
      <Route path="/admin/products/create" component={AdminProductCreate} />
      <Route path="/admin/products/bulk-upload" component={AdminBulkProductUpload} />
      <Route path="/admin/products/image-separator" component={AdminProductImageSeparator} />
      <Route path="/admin/products/:id/edit" component={AdminProductEdit} />
      <Route path="/admin/food-products" component={GuardedAdminFoodProducts} />
      <Route path="/admin/products" component={AdminProducts} />
      <Route path="/admin/orders/:id/action" component={AdminOrderActionPage} />
      <Route path="/admin/orders" component={AdminOrders} />
      <Route path="/admin/users/create" component={AdminUserCreate} />
      <Route path="/admin/users/:id/edit" component={AdminUserEdit} />
      <Route path="/admin/users/:id" component={BuyerDetailsPage} />
      <Route path="/admin/users" component={AdminUsers} />
      <Route path="/admin/sellers" component={AdminSellers} />
      <Route path="/admin/riders/:id/edit" component={GuardedRiderEdit} />
      <Route path="/admin/riders/:id" component={GuardedRiderDetailsPage} />
      <Route path="/admin/riders" component={GuardedAdminRiders} />
      <Route path="/admin/sellers/:id" component={SellerDetailsPage} />
      <Route path="/admin/manual-rider-assignment" component={GuardedAdminManualRiderAssignment} />
      <Route path="/admin/agents" component={AdminAgents} />
      <Route path="/admin/applications" component={AdminApplications} />
      <Route path="/admin/permissions" component={SuperAdminPermissions} />
       <Route path="/admin/messages" component={AdminMessages} />
       <Route path="/admin/live-support" component={AdminLiveSupportDashboard} />
       <Route path="/admin/system-activities" component={AdminSystemActivities} />
       <Route path="/admin/analytics" component={AdminAnalytics} />
       <Route path="/admin/platform-health" component={AdminPlatformHealth} />
       <Route path="/admin/sentry" component={AdminSentryIssues} />
       <Route path="/admin/platform-analytics" component={AdminPlatformAnalytics} />
      <Route path="/admin/notifications" component={AdminNotifications} />
      <Route path="/seller/products" component={SellerProducts} />
      <Route path="/seller/categories" component={SellerCategories} />
      <Route path="/seller/media-library" component={SellerMediaLibrary} />
      <Route path="/seller/personal-orders/:id" component={SellerOrders} />
      <Route path="/seller/orders/:id" component={SellerOrders} />
      <Route path="/seller/personal-orders" component={SellerOrders} />
      <Route path="/seller/orders" component={SellerOrders} />
      <Route path="/seller/coupons" component={SellerDashboard} />
      <Route path="/seller/custom-orders/:id" component={SellerCustomOrders} />
      <Route path="/seller/custom-orders" component={SellerCustomOrders} />
      <Route path="/seller/wholesale-quotes/:id" component={WholesaleQuotes} />
      <Route path="/seller/wholesale-quotes" component={WholesaleQuotes} />
      <Route path="/seller/promotions" component={GuardedSellerPromotions} />
      <Route path="/seller/deliveries" component={GuardedSellerDeliveries} />
      <Route path="/seller/verify-pickup" component={SellerVerifyPickup} />
      <Route path="/seller/notifications" component={SellerNotifications} />
      <Route path="/seller/messages" component={SellerMessages} />
      <Route path="/seller/analytics" component={SellerAnalytics} />
      <Route path="/seller/platform-earnings" component={SellerAnalytics} />
      <Route path="/seller/payout" component={SellerPaymentSetup} />
      <Route path="/seller/payouts" component={SellerPaymentSetup} />
      <Route path="/seller/settings" component={SellerSettings} />
      <Route path="/seller/store-profile" component={SellerStoreProfileRoute} />
      <Route path="/seller/payment-setup" component={SellerPaymentSetup} />
      <Route path="/seller/reviews" component={SellerRatings} />
      <Route path="/seller" component={SellerDashboard} />
      <Route path="/rider" component={GuardedRiderDashboard} />
      <Route path="/rider/deliveries" component={GuardedRiderDeliveries} />
      <Route path="/rider/route" component={GuardedRiderActiveRoute} />
      <Route path="/rider/notifications" component={GuardedRiderNotifications} />
      <Route path="/rider/messages" component={GuardedRiderMessages} />
      <Route path="/rider/earnings" component={GuardedRiderEarnings} />
      <Route path="/rider/settings" component={GuardedRiderSettings} />
      <Route path="/buyer" component={BuyerHomeRoute} />
      <Route path="/buyer/orders" component={BuyerOrders} />
      <Route path="/buyer/tracking/:orderId" component={BuyerTrackingRedirect} />
      <Route path="/referral" component={ReferralPage} />
      <Route path="/staff-chat" component={() => <GroupChatPage group="staff" />} />
      <Route path="/seller-chat" component={() => <GroupChatPage group="sellers" />} />
      <Route path="/rider-chat" component={() => <GroupChatPage group="riders" />} />
      <Route path="/reported-cases" component={AdminReportedCases} />
      <Route path="/admin/suggestions" component={AdminSuggestions} />
      <Route path="/suggestions" component={SuggestionsPage} />
      <Route path="/report-case" component={ReportCasePage} />
      <Route path="/pickup-agent" component={PickupAgentDashboard} />
      <Route path="/pickup-agent/verify" component={PickupAgentVerifyPage} />
      <Route path="/pickup-agent/earnings" component={PickupAgentEarnings} />
      <Route path="/pickup-agent/shift" component={PickupAgentShift} />
      <Route path="/pickup-agent/support" component={CustomerSupport} />
      <Route path="/pickup-agent/notifications" component={Notifications} />
      <Route path="/pickup-agent/settings" component={Settings} />
      <Route path="/agent" component={AgentDashboard} />
      <Route path="/agent/tickets" component={AgentTickets} />
      <Route path="/agent/messages" component={CustomerSupport} />
      <Route path="/agent/direct-messages" component={AgentDirectMessages} />
      <Route path="/agent/customers" component={AgentCustomers} />
      <Route path="/agent/notifications" component={AgentNotifications} />
      <Route path="/agent/settings" component={Settings} />
      <Route path="/chat" component={ChatPage} />
      <Route path="/track/:id" component={OrderTracking} />
      <Route path="/track" component={OrderTracking} />
      <Route path="/live-tracking" component={LiveTracking} />
      <Route path="/page/:slug" component={DynamicPage} />
        <Route component={NotFound} />
      </Switch>
      </React.Suspense>
    </>
  );
}

function App() {
  const [isAppReady, setIsAppReady] = React.useState(false);
  const backendRecoveredRef = React.useRef(true);
  const { isMobile, isTablet } = useMobileDevice();

  React.useEffect(() => {
    // Initialize app - preload critical resources and detect backend availability
    const withTimeout = <T,>(p: Promise<T>, ms = 5000) => {
      const timeout = new Promise<T>((_res, rej) => setTimeout(() => rej(new Error(`Request timed out after ${ms}ms`)), ms));
      return Promise.race([p, timeout]);
    };

    const initializeApp = async () => {
      try {
        // Warm the cache without blocking the whole application if a request is slow.
        // Maintenance status is fetched first so MaintenanceGuard has data the moment
        // the loading screen lifts — prevents any flash of normal app during maintenance.
        await Promise.allSettled([
          withTimeout(queryClient.prefetchQuery({
            queryKey: ["/api/maintenance/status"],
            queryFn: async () => {
              const res = await fetch("/api/maintenance/status", { cache: "no-store" });
              if (!res.ok) return { isMaintenanceMode: false, isAutoMaintenance: false, maintenanceMessage: null, maintenanceScheduledEnd: null };
              return res.json();
            },
          }), 3000),
          withTimeout(queryClient.prefetchQuery({ queryKey: ["/api/platform-settings"] }), 5000),
          withTimeout(queryClient.prefetchQuery({ queryKey: ["/api/public/platform-settings"] }), 5000),
          withTimeout(queryClient.prefetchQuery({ queryKey: ["/api/categories"] }), 5000),
        ]);
      } catch (error: any) {
        console.warn("Preload completed with errors:", error?.message || error);
        // Fire a lightweight client log to the server (development-only). Don't block the UI on this.
        (async () => {
          try {
            await fetch('/api/test/client-log', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({
                type: 'init_timeout',
                message: error?.message || String(error),
                url: window.location.href,
                userAgent: navigator.userAgent,
                timestamp: new Date().toISOString(),
              }),
            });
          } catch (e) {
            // swallow network/logging errors - we don't want to worsen user experience
            console.debug('Client log failed to send:', (e as any)?.message || (e as any));
          }
        })();
      } finally {
        setIsAppReady(true);
      }
    };

    initializeApp();
  }, []);

  React.useEffect(() => {
    let isMounted = true;

    const checkBackendHealth = async () => {
      try {
        const response = await fetch("/api/health", {
          credentials: "include",
          cache: "no-store",
        });
        const isHealthy = response.ok;

        if (isHealthy && !backendRecoveredRef.current && isMounted) {
          // Server just came back — invalidate all cached queries so data refreshes
          // without a full page reload, preserving the user's current position.
          backendRecoveredRef.current = true;
          queryClient.invalidateQueries();
        } else if (!isHealthy) {
          backendRecoveredRef.current = false;
        }
      } catch {
        backendRecoveredRef.current = false;
      }
    };

    checkBackendHealth();
    const intervalId = window.setInterval(checkBackendHealth, 5000);
    window.addEventListener("focus", checkBackendHealth);

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", checkBackendHealth);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <AuthProvider>
          <NotificationProvider>
            <JitsiCallProvider>
            <TooltipProvider>
              {/* LogoLoadingScreen branches internally — desktop gets the full
                  animated splash, mobile gets the compact wordmark splash.
                  Always mount it so both surfaces actually render. */}
              <LogoLoadingScreen
                isLoading={!isAppReady}
                minDisplayTime={isMobile || isTablet ? 1400 : 2000}
                message="Preparing your experience"
              />
              <Toaster />
              <MaintenanceGuard>
                <EmailVerificationGuard>
                  <>
                    <ManagedStoreModeBanner />
                    <Router />
                  </>
                </EmailVerificationGuard>
              </MaintenanceGuard>
              <AnalyticsInjector />
              <FaviconInjector />
              <PushPrompt />
              <ConfirmReceivedPrompt />
              <MobileBottomTabBar />
              <PWAInstallPrompt />
              <PWAUpdateNotifier />
              <SellerMomoGate />
            </TooltipProvider>
            </JitsiCallProvider>
          </NotificationProvider>
        </AuthProvider>
      </LanguageProvider>
    </QueryClientProvider>
  );
}

export default App;
