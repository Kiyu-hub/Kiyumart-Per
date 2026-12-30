import { MobileAdminDrawer } from "@/components/mobile/MobileAdminDrawer";
import { canGoBackInApp, goBack } from "@/lib/navigation";
import { ReactNode, useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { MobileSellerDrawer } from "@/components/mobile/MobileSellerDrawer";
import DashboardSidebar from "./DashboardSidebar";
import { MobileBottomTabBar } from "@/components/mobile/MobileBottomTabBar";
import BackButton from "./BackButton";
import { useQuery } from "@tanstack/react-query";
import { useSellerProfileGuard } from "@/hooks/useSellerProfileGuard";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import ThemeToggle from "@/components/ThemeToggle";
import { AlertTriangle, RefreshCw, ShieldAlert, Menu, X } from "lucide-react";
import { useDashboardChrome } from "@/hooks/useDashboardChrome";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { MobileSellerShell } from "@/components/mobile/MobileSellerShell";

// Titles for staff pages that aren't in the menu (phone header).
const PHONE_TITLES: [RegExp, string][] = [
  [/^\/admin\/users\/create/, "Add a user"], [/^\/admin\/users\/[^/]+\/edit/, "Edit user"], [/^\/admin\/users\/[^/]+$/, "User"],
  [/^\/admin\/products\/create/, "Add a product"], [/^\/admin\/products\/[^/]+\/edit/, "Edit product"],
  [/^\/admin\/stores\/[^/]+/, "Shop"], [/^\/admin\/stores$/, "Shops"], [/^\/admin\/store$/, "My shop"],
  [/^\/admin\/branding/, "Brand colours"], [/^\/admin\/hero-banners/, "Home banners"], [/^\/admin\/banners/, "Banners"],
  [/^\/admin\/footer-pages/, "Footer pages"], [/^\/admin\/agents/, "Support agents"], [/^\/admin\/sentry/, "Error monitoring"],
  [/^\/admin\/platform-health/, "Platform health"], [/^\/admin\/platform-analytics/, "Tracking & analytics"],
  [/^\/admin\/applications/, "Applications"], [/^\/admin\/sellers\/[^/]+/, "Seller"],
  [/^\/seller\/custom-orders\/settings/, "Custom order settings"], [/^\/seller\/custom-orders\/[^/]+/, "Custom order"], [/^\/seller\/custom-orders$/, "Custom orders"],
  [/^\/seller\/wholesale-quotes\/[^/]+/, "Wholesale quote"], [/^\/seller\/wholesale-quotes$/, "Wholesale quotes"],
  [/^\/wholesale-quotes\/[^/]+/, "Wholesale quote"], [/^\/wholesale-quotes$/, "My wholesale quotes"],
];
// Sub-pages that get a back arrow (to the given page) instead of the menu on phones.
const PHONE_BACK: [RegExp, string][] = [
  [/^\/seller\/custom-orders\/.+/, "/seller/custom-orders"],
  [/^\/seller\/wholesale-quotes\/.+/, "/seller/wholesale-quotes"],
];

interface User {
  id: string;
  name: string;
  email: string;
  role: "admin" | "seller" | "buyer" | "rider" | "pickup_agent" | "agent" | "super_admin";
  isActive?: boolean;
  isApproved?: boolean;
  rejectionReason?: string | null;
  profileImage?: string;
  roleFeatures?: Record<string, boolean>;
}

interface DashboardLayoutProps {
  children: ReactNode;
  role: "admin" | "seller" | "buyer" | "rider" | "pickup_agent" | "agent" | "super_admin";
  showBackButton?: boolean;
}

const roleBasePaths: Record<string, string> = {
  admin: "/admin",
  super_admin: "/admin",
  seller: "/seller",
  buyer: "/buyer",
  rider: "/rider",
  pickup_agent: "/pickup-agent",
  agent: "/agent",
};

/** Which menu item a path belongs to (desktop sidebar and phone menus). */
export function menuIdForPath(location: string, role?: string): string {
  if (location === "/cart") return "my-cart";
  if (location === "/orders" && role !== "buyer") return "my-purchases";
  if (location === "/wishlist" && role !== "buyer") return "my-wishlist";
  const exactMatch = routeToMenuId[location];
  if (exactMatch) return exactMatch;
  // Most specific match wins ("/seller/custom-orders/x" is custom orders, not "/seller").
  let best = "";
  let bestId = "dashboard";
  for (const [path, menuId] of Object.entries(routeToMenuId)) {
    if (location.startsWith(path + "/") && path.length > best.length) { best = path; bestId = menuId; }
  }
  return bestId;
}

/** Where a dashboard menu item goes (same rules as the desktop sidebar). */
export function dashboardPathFor(role: string, id: string): string {
  const normalizedRole = String(role || "").toLowerCase().trim();
  const basePath = roleBasePaths[normalizedRole] || "/";

    if (id === "dashboard") {
      return (basePath);
    } else if (id === "shop-mode") {
      // Navigate to shop homepage
      return ("/");
    } else if (id === "my-cart") {
      // All roles can access shopping cart
      return ("/cart");
    } else if (id === "my-purchases") {
      return ("/orders");
    } else if (id === "my-custom-orders") {
      return ("/custom-orders");
    } else if (id === "my-wholesale-quotes") {
      return ("/wholesale-quotes");
    } else if (id === "wholesale-quotes") {
      return ("/seller/wholesale-quotes");
    } else if (id === "my-wishlist") {
      // All non-buyer roles access their wishlist at /wishlist
      return ("/wishlist");
    } else if (id === "support") {
      return (normalizedRole === "pickup_agent" ? "/pickup-agent/support" : "/support");
    } else if (id === "all-stores") {
      return "/admin/stores";
    } else if (id === "referral") {
      return ("/referral");
    } else if (id === "staff-chat") {
      return ("/staff-chat");
    } else if (id === "seller-chat") {
      return ("/seller-chat");
    } else if (id === "rider-chat") {
      return ("/rider-chat");
    } else if (id === "reported-cases") {
      return ("/reported-cases");
    } else if (id === "admin-suggestions") {
      return ("/admin/suggestions");
    } else if (id === "suggestions") {
      return ("/suggestions");
    } else if (id === "report-case") {
      return ("/report-case");
    } else if (normalizedRole === "buyer" && id === "orders") {
      return ("/buyer/orders");
    } else if (normalizedRole === "buyer" && (id === "wishlist" || id === "support" || id === "notifications" || id === "settings")) {
      // Buyer uses global routes for these pages
      return (`/${id}`);
    } else {
      return (`${basePath}/${id}`);
    }
  
}

const routeToMenuId: Record<string, string> = {
  "/admin": "dashboard",
  "/admin/branding": "branding",
  "/admin/categories": "categories",
  "/admin/media-library": "media-library",
  "/admin/products": "products",
  "/admin/orders": "orders",
  "/admin/users": "users",
  "/admin/sellers": "sellers",
  "/admin/stores": "all-stores",
  "/admin/my-stores": "my-stores",
  "/admin/riders": "riders",
  "/admin/applications": "applications",
  "/admin/permissions": "permissions",
  "/admin/zones": "zones",
  "/admin/delivery-zones": "zones",
  "/admin/pickup-stations": "pickup-stations",
  "/admin/pickup-verify": "pickup-verify",
  "/admin/delivery-tracking": "delivery-tracking",
  "/admin/manual-rider-assignment": "manual-rider-assignment",
  "/admin/notifications": "notifications",
  "/admin/messages": "messages",
  "/admin/live-support": "live-support",
  "/admin/system-activities": "system-activities",
  "/admin/analytics": "analytics",
  "/admin/platform-analytics": "platform-analytics",
  "/admin/sentry": "sentry",
  "/admin/platform-health": "platform-health",
  "/admin/platform-earnings": "platform-earnings",
  "/admin/settings": "settings",
  "/admin/promotions": "promotions",
  "/admin/banners": "banners",
  "/admin/hero-banners": "hero-banners",
  "/admin/sellers-payouts": "sellers-payouts",
  "/admin/riders-payouts": "riders-payouts",
  "/seller": "dashboard",
  "/seller/media-library": "media-library",
  "/seller/products": "products",
  "/seller/categories": "categories",
  "/seller/orders": "orders",
  "/seller/verify-pickup": "verify-pickup",
  "/seller/coupons": "coupons",
  "/seller/custom-orders": "custom-orders",
  "/seller/wholesale-quotes": "wholesale-quotes",
  "/wholesale-quotes": "my-wholesale-quotes",
  "/seller/promotions": "promotions",
  "/seller/deliveries": "deliveries",
  "/seller/payment-setup": "payment-setup",
  "/seller/notifications": "notifications",
  "/seller/messages": "messages",
  "/seller/analytics": "analytics",
  "/seller/reviews": "reviews",
  "/seller/platform-earnings": "platform-earnings",
  "/seller/payout": "payout",
  "/seller/payouts": "payout",
  "/seller/settings": "settings",
  "/buyer": "dashboard",
  "/buyer/orders": "orders",
  "/orders": "orders",
  "/wishlist": "wishlist",
  "/cart": "my-cart",
  "/notifications": "notifications",
  "/support": "support",
  "/settings": "settings",
  "/rider": "dashboard",
  "/rider/deliveries": "deliveries",
  "/rider/route": "route",
  "/rider/notifications": "notifications",
  "/rider/messages": "messages",
  "/rider/earnings": "earnings",
  "/rider/settings": "settings",
  "/pickup-agent": "dashboard",
  "/pickup-agent/verify": "verify",
  "/pickup-agent/earnings": "earnings",
  "/pickup-agent/shift": "shift",
  "/pickup-agent/notifications": "notifications",
  "/pickup-agent/support": "support",
  "/pickup-agent/settings": "settings",
  "/agent": "dashboard",
  "/agent/tickets": "tickets",
  "/agent/customers": "customers",
  "/agent/messages": "messages",
  "/agent/direct-messages": "direct-messages",
  "/agent/notifications": "notifications",
  "/agent/settings": "settings",
  "/staff-chat": "staff-chat",
  "/seller-chat": "seller-chat",
  "/rider-chat": "rider-chat",
  "/reported-cases": "reported-cases",
  "/admin/suggestions": "admin-suggestions",
  "/suggestions": "suggestions",
  "/report-case": "report-case",
  "/referral": "referral",
};

function InactiveAccountNotice({
  role,
  reason,
}: {
  role: "seller" | "rider";
  reason?: string | null;
}) {
  return (
    <Card className="border-destructive/30 bg-card/95 shadow-sm">
      <CardContent className="p-6 md:p-8">
        <div className="max-w-3xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold">Account Deactivated</h1>
              <p className="text-sm text-muted-foreground">
                Your account dashboard is restricted. Use the support ticket section in the sidebar to submit your appeal.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Badge variant="destructive">Dashboard Access Restricted</Badge>
          </div>

          <div className="rounded-2xl border border-border/70 bg-muted/30 p-4">
            <p className="text-sm font-medium">Reason from admin</p>
            <p className="mt-2 text-sm text-muted-foreground">
                {reason || "Your account was deactivated by admin. Submit an appeal through Support to request reactivation."}
              </p>
            </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function DashboardLayout({
  children,
  role,
  showBackButton = true,
}: DashboardLayoutProps) {
  useDashboardChrome();
  const [location, setLocation] = useLocation();
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const { isMobile } = useMobileDevice();

  const { data: user } = useQuery<User>({
    queryKey: ["/api/auth/me"],
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchInterval: 60000,
    refetchIntervalInBackground: false,
  });

  // Normalize role variants (some tokens may use `superadmin` without underscore)
  const normalizedRole = (role as string) === "superadmin" ? "super_admin" : role;

  // CRITICAL: Enforce profile completion for sellers
  // Hook is always called (React Hooks Rules), but internally exempts /seller/settings
  useSellerProfileGuard(role === "seller" ? location : undefined);

  const { data: sellerTierInfo } = useQuery<any>({
    queryKey: ["/api/seller/tier-info"],
    enabled: normalizedRole === "seller",
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  const sellerRestrictionKind = useMemo(() => {
    if (normalizedRole !== "seller" || !sellerTierInfo) return null;
    const { sellerMonetizationEnabled, planBExpired, productCount, effectiveLimit } = sellerTierInfo as any;
    if (!sellerMonetizationEnabled) return null;
    const atLimit = effectiveLimit > 0 && productCount >= effectiveLimit;
    if (planBExpired && atLimit) return "expired_at_limit" as const;
    if (atLimit) return "free_tier_exhausted" as const;
    if (planBExpired) return "expired_warning" as const;
    return null;
  }, [normalizedRole, sellerTierInfo]);

  const activeItem = useMemo(() => menuIdForPath(location, role), [location, role]);

  const pageTitle = useMemo(() => {
    if (activeItem === "dashboard") {
      const roleLabel =
        normalizedRole === "super_admin"
          ? "Support Staff"
          : normalizedRole === "admin"
            ? "Support Staff"
            : normalizedRole.charAt(0).toUpperCase() + normalizedRole.slice(1);
      return `${roleLabel} Dashboard`;
    }

    return activeItem
      .split("-")
      .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
      .join(" ");
  }, [activeItem, normalizedRole]);

  const inactiveAppealPath = "/support";
  const isInactiveSellerOrRider = Boolean(
    user &&
    (normalizedRole === "seller" || normalizedRole === "rider") &&
    user.role === normalizedRole &&
    user.isActive === false,
  );

  useEffect(() => {
    if (!user) return;
    // Seller/Rider dashboards require explicit admin approval.
    if ((normalizedRole === "seller" || normalizedRole === "rider")) {
      const roleMismatch = user.role !== normalizedRole;
      const pendingApproval = user.role === normalizedRole && user.isApproved !== true;
      if (roleMismatch || pendingApproval) {
        setLocation("/");
        return;
      }
      if (user.isActive === false && location !== inactiveAppealPath) {
        setLocation(inactiveAppealPath);
        return;
      }
    }
    const isSellerMessagesRoute = normalizedRole === "seller" && location.startsWith("/seller/messages");
    const isRiderMessagesRoute = normalizedRole === "rider" && location.startsWith("/rider/messages");
    if (!isSellerMessagesRoute && !isRiderMessagesRoute) return;

    const canViewMessages = user.roleFeatures?.["messages.view"] !== false;
    if (user.isActive !== false && !canViewMessages) {
      const basePath = roleBasePaths[normalizedRole] || "/";
      setLocation(basePath);
    }
  }, [inactiveAppealPath, location, normalizedRole, setLocation, user]);

  const handleItemClick = (id: string) => {
    const basePath = roleBasePaths[normalizedRole];

    if (id === "__back__") {
      if (canGoBackInApp()) {
        goBack();
      } else {
        setLocation(basePath);
      }
      return;
    }
    setLocation(dashboardPathFor(normalizedRole, id));
  };
  const fallbackRoute = roleBasePaths[normalizedRole] || "/";
  const isDashboardHome = location === fallbackRoute;

  const closeMobileSidebar = () => setIsMobileOpen(false);

  // Phones never get the desktop chrome (owner, 6 Dec 2026): staff and seller
  // pages without their own phone layout still use the phone header and menu.
  if (isMobile && ["admin", "super_admin", "agent", "pickup_agent", "seller"].includes(normalizedRole) && !isInactiveSellerOrRider) {
    const mapped = PHONE_TITLES.find(([re]) => re.test(location))?.[1];
    const title = mapped || (activeItem === "dashboard" ? "Dashboard" : pageTitle);
    return (
      <MobileSellerShell title={title} back={PHONE_BACK.find(([re]) => re.test(location))?.[1]} testId="m-staff-page">
        <div className="km-phone-desktop" data-route-scroll-container>{children}</div>
      </MobileSellerShell>
    );
  }

  return (
    <div className="flex h-screen bg-background overflow-hidden" data-dashboard-surface>
      {/* Desktop sidebar — always visible on md+ */}
      <div className="hidden md:flex">
        <DashboardSidebar
          role={normalizedRole as any}
          activeItem={activeItem}
          onItemClick={handleItemClick}
          userName={user?.name || "User"}
          userProfileImage={user?.profileImage}
        />
      </div>

      {/* Phone admin menu (approved design, 6 Dec 2026) */}
      {(normalizedRole === "admin" || normalizedRole === "super_admin") && (
        <div className="md:hidden">
          <MobileAdminDrawer open={isMobileOpen} onClose={closeMobileSidebar} role={normalizedRole} />
        </div>
      )}

      {/* Phone seller menu: same drawer as the phone seller dashboard */}
      {normalizedRole === "seller" && (
        <div className="md:hidden">
          <MobileSellerDrawer open={isMobileOpen} onClose={closeMobileSidebar} />
        </div>
      )}

      {/* Mobile sidebar overlay */}
      {isMobileOpen && !["seller", "admin", "super_admin"].includes(normalizedRole) && (
        <div
          className="mobile-sidebar-overlay md:hidden"
          onClick={closeMobileSidebar}
          aria-hidden="true"
        />
      )}

      {/* Mobile sidebar panel */}
      {isMobileOpen && !["seller", "admin", "super_admin"].includes(normalizedRole) && (
        <div className="mobile-sidebar-panel md:hidden bg-card shadow-2xl">
          <button
            onClick={closeMobileSidebar}
            className="absolute top-4 right-3 z-10 p-2 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
          <DashboardSidebar
            role={normalizedRole as any}
            activeItem={activeItem}
            onItemClick={(id) => { handleItemClick(id); closeMobileSidebar(); }}
            userName={user?.name || "User"}
            userProfileImage={user?.profileImage}
          />
        </div>
      )}

      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <header className="border-b bg-card px-4 md:px-6 py-3 md:py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {/* Hamburger — mobile only */}
              <button
                className="md:hidden p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                onClick={() => setIsMobileOpen(true)}
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <h1 className="text-xl md:text-2xl font-bold truncate" data-testid="text-dashboard-title">
                {pageTitle}
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <Button variant="outline" size="sm" onClick={() => setLocation("/")} data-testid="button-shop" className="hidden sm:inline-flex">
                Shop
              </Button>
            </div>
          </div>
        </header>

        {showBackButton && !isDashboardHome && (
          <div className="border-b px-6 py-3 bg-card">
            <BackButton fallbackRoute={fallbackRoute} />
          </div>
        )}

        {/* Seller plan restriction / expiry banners — shown on every seller page */}
        {sellerRestrictionKind === "expired_at_limit" && (
          <div className="flex items-center gap-3 border-b border-red-300 bg-red-50 dark:bg-red-950/40 dark:border-red-700/50 px-4 py-2.5">
            <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
            <p className="flex-1 text-sm text-red-800 dark:text-red-300 font-medium">
              {sellerTierInfo?.planBExpired
                ? "Plan B expired — product limit restored. Renew to restore unlimited listings and coupon creation."
                : "Free-tier product limit reached. Upgrade your plan to add more products and create coupons."}
            </p>
            <Button
              size="sm"
              className="shrink-0 h-7 gap-1.5 bg-red-600 hover:bg-red-700 text-white border-0 text-xs"
              onClick={() => setLocation("/seller/products")}
            >
              <RefreshCw className="h-3 w-3" />
              {sellerTierInfo?.planBExpired ? "Renew" : "Upgrade"}
            </Button>
          </div>
        )}

        {sellerRestrictionKind === "free_tier_exhausted" && (
          <div className="flex items-center gap-3 border-b border-red-300 bg-red-50 dark:bg-red-950/40 dark:border-red-700/50 px-4 py-2.5">
            <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" />
            <p className="flex-1 text-sm text-red-800 dark:text-red-300 font-medium">
              Free-tier product limit reached ({sellerTierInfo?.productCount}/{sellerTierInfo?.freeTierLimit}). Upgrade to add more products and create coupons.
            </p>
            <Button
              size="sm"
              className="shrink-0 h-7 gap-1.5 bg-red-600 hover:bg-red-700 text-white border-0 text-xs"
              onClick={() => setLocation("/seller/products")}
            >
              <RefreshCw className="h-3 w-3" /> Upgrade
            </Button>
          </div>
        )}

        {sellerRestrictionKind === "expired_warning" && (
          <div className="flex items-center gap-3 border-b border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-700/50 px-4 py-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <p className="flex-1 text-sm text-amber-800 dark:text-amber-400">
              Plan B expired — you can still add products up to the free-tier limit ({sellerTierInfo?.productCount}/{sellerTierInfo?.freeTierLimit} used). Renew to keep unlimited access.
            </p>
            <Button
              size="sm"
              variant="outline"
              className="shrink-0 h-7 gap-1.5 text-xs border-amber-400 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/30"
              onClick={() => setLocation("/seller/products")}
            >
              <RefreshCw className="h-3 w-3" /> Renew
            </Button>
          </div>
        )}

        <main className="flex-1 overflow-y-auto" data-route-scroll-container>
          {isInactiveSellerOrRider ? (
            <div className="space-y-6 p-6 md:p-8">
              <InactiveAccountNotice
                role={normalizedRole as "seller" | "rider"}
                reason={user?.rejectionReason}
              />
              {location === inactiveAppealPath ? children : null}
            </div>
          ) : (
            children
          )}
        </main>
      </div>
      <MobileBottomTabBar />
    </div>
  );
}
