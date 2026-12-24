import CustomOrderCard from "@/components/customOrders/CustomOrderCard";
import { goBack } from "@/lib/navigation";
import { lazyWithRetry } from "@/lib/staleChunkReload";
import { useEffect, useState, Suspense } from "react";
import { useRoute, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductCard from "@/components/ProductCard";
import MediaUploadInput from "@/components/MediaUploadInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Store, Package, Star, Instagram, Globe, Facebook, Loader2, Pencil } from "lucide-react";
import { FaWhatsapp, FaTiktok } from "react-icons/fa";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import type { Product } from "@shared/schema";
import { isFoodVendorStore } from "@/lib/foodVendors";

// Bolt-style restaurant detail page for mobile food vendors.
const MobileStoreAtelier = lazyWithRetry(() => import("@/components/mobile/MobileStoreAtelier"));
const MobileFoodStorePage = lazyWithRetry(() => import("@/pages/mobile/MobileFoodStorePage"));

const TEAL = '#009688';
const F = '-apple-system,"SF Pro Text","SF Pro",system-ui,sans-serif';

interface StoreData {
  id: string;
  name: string;
  description?: string;
  logo?: string;
  banner?: string;
  sellerProfileImage?: string | null;
  updatedAt?: string | null;
  category?: string;
  primarySellerId?: string;
  isActive?: boolean;
  isApproved?: boolean;
  whatsappNumber?: string | null;
  merchantCategory?: string | null;
  socialLinks?: { instagram?: string; facebook?: string; tiktok?: string; twitter?: string; website?: string } | null;
  brandingConfig?: { primaryColor?: string; accentColor?: string; logoOverride?: string; coverImage?: string; tagline?: string; coverPosition?: string } | null;
}

const withImageVersion = (url?: string | null, version?: string | null): string | undefined => {
  const normalizedUrl = typeof url === "string" ? url.trim() : "";
  if (!normalizedUrl) return undefined;
  const normalizedVersion = typeof version === "string" ? version.trim() : "";
  if (!normalizedVersion) return normalizedUrl;
  const separator = normalizedUrl.includes("?") ? "&" : "?";
  return `${normalizedUrl}${separator}v=${encodeURIComponent(normalizedVersion)}`;
};

export default function SellerStorePage() {
  const [, params] = useRoute("/sellers/:id");
  const [, navigate] = useLocation();
  const storeOrSellerId = params?.id;
  const { isAuthenticated, isLoading: authLoading, user } = useAuth();
  const { toast } = useToast();
  const { isMobile } = useMobileDevice();
  const [isStorefrontEditorOpen, setIsStorefrontEditorOpen] = useState(false);
  const [storefrontDraft, setStorefrontDraft] = useState({
    name: "",
    description: "",
    banner: "",
    logo: "",
    tagline: "",
    primaryColor: "",
    accentColor: "",
    isActive: true,
    isApproved: false,
  });

  const [isDark, setIsDark] = useState(() => {
    const s = localStorage.getItem('theme');
    return s ? s === 'dark' : document.documentElement.classList.contains('dark');
  });
  useEffect(() => {
    const read = () => {
      const s = localStorage.getItem('theme');
      setIsDark(s ? s === 'dark' : document.documentElement.classList.contains('dark'));
    };
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  const { data: wishlist = [] } = useQuery<Array<{ id: string; productId: string }>>({
    queryKey: ["/api/wishlist"],
    enabled: isAuthenticated && !authLoading,
    queryFn: () => fetch("/api/wishlist", { credentials: "include", cache: "no-store" }).then(r => (r.ok ? r.json() : [])).then((d) => (Array.isArray(d) ? d : [])),
    staleTime: 0,
    refetchOnMount: "always",
  });

  const addToWishlistMutation = useMutation({
    mutationFn: (productId: string) =>
      fetch("/api/wishlist", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productId }) }).then(r => r.json()),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/wishlist"] }),
    onError: () => toast({ title: "Error", description: "Could not add to wishlist", variant: "destructive" }),
  });

  const removeFromWishlistMutation = useMutation({
    mutationFn: (productId: string) =>
      fetch(`/api/wishlist/${productId}`, { method: "DELETE", credentials: "include" }).then(r => r.json()),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/wishlist"] }),
    onError: () => toast({ title: "Error", description: "Could not remove from wishlist", variant: "destructive" }),
  });

  const handleToggleWishlist = (productId: string) => {
    if (!isAuthenticated) { toast({ title: "Sign in required", description: "Please sign in to use wishlist." }); return; }
    wishlist.some((w) => w.productId === productId)
      ? removeFromWishlistMutation.mutate(productId)
      : addToWishlistMutation.mutate(productId);
  };

  // First try to load as a store (for promoted store links)
  const { data: store, isLoading: storeLoading } = useQuery<StoreData>({
    queryKey: ["/api/stores", storeOrSellerId],
    queryFn: async () => {
      const res = await fetch(`/api/stores/${storeOrSellerId}`);
      if (!res.ok) return null as any;
      return res.json();
    },
    enabled: !!storeOrSellerId,
    retry: false,
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: 15000,
  });

  // Determine the seller ID — either from the store's primarySellerId, or the URL param itself
  const sellerId = store?.primarySellerId || storeOrSellerId;

  // Load seller profile (public endpoint)
  const { data: seller, isLoading: sellerLoading, isFetched: sellerFetched } = useQuery<any>({
    queryKey: ["/api/seller-profile", sellerId],
    queryFn: async () => {
      // Try the public seller profile endpoint first
      const res = await fetch(`/api/stores/by-seller/${sellerId}`);
      if (res.ok) {
        const storeData = await res.json();
        const normalizedStoreLogo =
          storeData.logo && storeData.logo !== storeData.banner
            ? storeData.logo
            : null;
        // Merge store + basic seller info (preserve branding fields for CSS injection)
        return {
          id: sellerId,
          storeId: storeData.id || null,
          name: storeData.name || "Store",
          storeName: storeData.name,
          storeBanner: storeData.banner,
          storeUpdatedAt: storeData.updatedAt || null,
          storeBio: storeData.description,
          profilePicture: storeData.sellerProfileImage || normalizedStoreLogo,
          ratings: "0",
          whatsappNumber: storeData.whatsappNumber || null,
          socialLinks: storeData.socialLinks || null,
          brandingConfig: storeData.brandingConfig || null,
          merchantCategory: storeData.merchantCategory || null,
        };
      }
      return null;
    },
    enabled: !!sellerId && !storeLoading,
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: 15000,
  });

  // Use store data directly if we have it
  const displayData = store ? {
    id: storeOrSellerId,
    name: store.name,
    storeName: store.name,
    storeBanner: store.banner,
    storeUpdatedAt: store.updatedAt || null,
    storeBio: store.description,
    profilePicture:
      seller?.profilePicture ||
      store.sellerProfileImage ||
      (store.logo && store.logo !== store.banner ? store.logo : null),
    ratings: "0",
  } : seller;

  const { data: products = [], isLoading: productsLoading } = useQuery<Product[]>({
    queryKey: ["/api/products", "seller", sellerId],
    queryFn: async () => {
      const res = await fetch(`/api/products?sellerId=${sellerId}`);
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!sellerId,
  });

  const canEditStorefront = (user?.role === "admin" || user?.role === "super_admin") && Boolean(store?.id);
  const saveStorefrontMutation = useMutation({
    mutationFn: async () => {
      if (!store?.id) throw new Error("Store not found");
      const response = await apiRequest("PATCH", `/api/stores/${store.id}`, {
        name: storefrontDraft.name.trim(),
        description: storefrontDraft.description.trim(),
        banner: storefrontDraft.banner.trim() || null,
        logo: storefrontDraft.logo.trim() || null,
        brandingConfig: {
          ...store.brandingConfig,
          primaryColor: storefrontDraft.primaryColor.trim() || null,
          accentColor: storefrontDraft.accentColor.trim() || null,
          logoOverride: storefrontDraft.logo.trim() || null,
          coverImage: storefrontDraft.banner.trim() || null,
          tagline: storefrontDraft.tagline.trim() || null,
        },
        ...(user?.role === "super_admin"
          ? { isActive: storefrontDraft.isActive, isApproved: storefrontDraft.isApproved }
          : {}),
      });
      return response.json();
    },
    onSuccess: async () => {
      if (store?.id) {
        await queryClient.invalidateQueries({ queryKey: ["/api/stores", store.id] });
      }
      if (sellerId) {
        await queryClient.invalidateQueries({ queryKey: ["/api/seller-profile", sellerId] });
        await queryClient.invalidateQueries({ queryKey: ["/api/stores/by-seller", sellerId] });
      }
      await queryClient.invalidateQueries({ queryKey: ["/api/stores/my-store"] });
      toast({ title: "Storefront updated" });
      setIsStorefrontEditorOpen(false);
    },
    onError: (error: unknown) => {
      toast({
        title: "Could not update storefront",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    },
  });

  const openStorefrontEditor = () => {
    if (!store) return;
    const currentBranding = store.brandingConfig;
    setStorefrontDraft({
      name: store.name || "",
      description: store.description || "",
      banner: currentBranding?.coverImage || store.banner || "",
      logo: currentBranding?.logoOverride || store.logo || "",
      tagline: currentBranding?.tagline || "",
      primaryColor: currentBranding?.primaryColor || "",
      accentColor: currentBranding?.accentColor || "",
      isActive: store.isActive !== false,
      isApproved: store.isApproved === true,
    });
    setIsStorefrontEditorOpen(true);
  };

  const storefrontEditor = canEditStorefront && store ? (
    <Dialog open={isStorefrontEditorOpen} onOpenChange={setIsStorefrontEditorOpen}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit storefront</DialogTitle>
          <DialogDescription>Update the same store profile buyers see. Super admins can also change approval and active status.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="storefront-name">Store name</Label>
            <Input
              id="storefront-name"
              value={storefrontDraft.name}
              onChange={(event) => setStorefrontDraft((draft) => ({ ...draft, name: event.target.value }))}
              maxLength={120}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="storefront-description">Description</Label>
            <Textarea
              id="storefront-description"
              value={storefrontDraft.description}
              onChange={(event) => setStorefrontDraft((draft) => ({ ...draft, description: event.target.value }))}
              rows={4}
              maxLength={2000}
            />
          </div>
          <MediaUploadInput
            id="storefront-banner"
            label="Storefront banner"
            value={storefrontDraft.banner}
            onChange={(banner) => setStorefrontDraft((draft) => ({ ...draft, banner }))}
            mediaCategory="banner"
            accept="image"
            skip4KValidation
            minDimensions={{ width: 800, height: 300 }}
          />
          <MediaUploadInput
            id="storefront-logo"
            label="Store logo"
            value={storefrontDraft.logo}
            onChange={(logo) => setStorefrontDraft((draft) => ({ ...draft, logo }))}
            mediaCategory="logo"
            accept="image"
            skip4KValidation
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="storefront-primary-color">Primary color</Label>
              <Input
                id="storefront-primary-color"
                value={storefrontDraft.primaryColor}
                onChange={(event) => setStorefrontDraft((draft) => ({ ...draft, primaryColor: event.target.value }))}
                placeholder="#00796B"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="storefront-accent-color">Accent color</Label>
              <Input
                id="storefront-accent-color"
                value={storefrontDraft.accentColor}
                onChange={(event) => setStorefrontDraft((draft) => ({ ...draft, accentColor: event.target.value }))}
                placeholder="#0EA5E9"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="storefront-tagline">Tagline</Label>
            <Input
              id="storefront-tagline"
              value={storefrontDraft.tagline}
              onChange={(event) => setStorefrontDraft((draft) => ({ ...draft, tagline: event.target.value }))}
              maxLength={160}
            />
          </div>
          {user?.role === "super_admin" ? (
            <div className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={storefrontDraft.isActive}
                  onChange={(event) => setStorefrontDraft((draft) => ({ ...draft, isActive: event.target.checked }))}
                />
                Store is active
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={storefrontDraft.isApproved}
                  onChange={(event) => setStorefrontDraft((draft) => ({ ...draft, isApproved: event.target.checked }))}
                />
                Store is approved
              </label>
            </div>
          ) : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setIsStorefrontEditorOpen(false)} disabled={saveStorefrontMutation.isPending}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => saveStorefrontMutation.mutate()}
            disabled={saveStorefrontMutation.isPending || !storefrontDraft.name.trim()}
          >
            {saveStorefrontMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save storefront
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ) : null;

  const s = displayData || {} as any;
  const branding = store?.brandingConfig ?? (seller as any)?.brandingConfig ?? null;
  const imageVersion = s.storeUpdatedAt || s.updatedAt || s.id || "";
  const bannerSrc = withImageVersion(branding?.coverImage || s.storeBanner, imageVersion);
  const profileSrc = withImageVersion(s.profilePicture, imageVersion);
  const primaryColor = branding?.primaryColor || "#16a34a";
  const accentColor = branding?.accentColor || "#0ea5e9";
  const effectiveLogo = branding?.logoOverride || store?.logo || undefined;
  const whatsappNumber = store?.whatsappNumber ?? (seller as any)?.whatsappNumber ?? null;
  const socialLinks = store?.socialLinks ?? (seller as any)?.socialLinks ?? null;

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--store-brand-primary", primaryColor);
    root.style.setProperty("--store-brand-accent", accentColor);
    return () => {
      root.style.removeProperty("--store-brand-primary");
      root.style.removeProperty("--store-brand-accent");
    };
  }, [primaryColor, accentColor]);

  // ── Mobile theme tokens ──────────────────────────────────────────────────────
  const bg    = isDark ? '#111111' : '#F2F2F7';
  const card  = isDark ? '#1C1C1E' : '#FFFFFF';
  const txt   = isDark ? '#FFFFFF' : '#111111';
  const muted = isDark ? 'rgba(235,235,245,0.45)' : 'rgba(60,60,67,0.5)';
  const bdr   = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
  const skel  = isDark ? '#2C2C2E' : '#E5E5EA';

  if ((storeLoading || sellerLoading) && isMobile) {
    return (
      <div style={{ minHeight: '100dvh', background: bg, fontFamily: F }}>
        <div style={{ height: 220, background: skel }} />
        <div style={{ padding: '44px 16px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ width: '60%', height: 22, borderRadius: 6, background: skel }} />
          <div style={{ width: '40%', height: 14, borderRadius: 4, background: skel }} />
          <div style={{ width: '80%', height: 12, borderRadius: 4, background: skel }} />
        </div>
        <div style={{ padding: '0 12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {[1,2,3,4].map(i => <div key={i} style={{ aspectRatio: '1', borderRadius: 10, background: skel }} />)}
        </div>
        <button onClick={() => goBack('/mobile/stores')} style={{
          position: 'fixed', top: 'max(14px, env(safe-area-inset-top, 14px))', left: 16,
          width: 36, height: 36, borderRadius: 18,
          background: 'rgba(0,0,0,0.45)', border: 'none', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>
        </button>
      </div>
    );
  }

  if (storeLoading || sellerLoading) {
    return (
      <div className="min-h-screen flex flex-col bg-background dark:bg-gray-900">
        <Header />
        <main className="flex-1">
          <div className="container max-w-7xl mx-auto px-4 py-6">
            <Skeleton className="h-48 w-full rounded-lg mb-6" />
            <Skeleton className="h-12 w-3/4 mb-4" />
            <Skeleton className="h-6 w-1/2" />
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // Only show "Store Not Found" once BOTH lookups have definitively
  // resolved without data. sellerFetched guards against a race where
  // sellerLoading transitions through true→false while the seller query
  // re-runs with a derived sellerId.
  if (!displayData && !storeLoading && !sellerLoading && sellerFetched) {
    if (isMobile) {
      return (
        <div style={{ minHeight: '100dvh', background: bg, fontFamily: F, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 32 }}>
          <button onClick={() => goBack('/mobile/stores')} style={{ position: 'fixed', top: 'max(14px, env(safe-area-inset-top, 14px))', left: 16, width: 36, height: 36, borderRadius: 18, background: isDark ? '#2C2C2E' : '#E5E5EA', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={txt} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>
          </button>
          <p style={{ fontSize: 16, fontWeight: 700, color: txt, marginBottom: 6 }}>Store Not Found</p>
          <p style={{ fontSize: 13, color: muted, textAlign: 'center' }}>The store you're looking for doesn't exist.</p>
        </div>
      );
    }
    return (
      <div className="min-h-screen flex flex-col bg-background dark:bg-gray-900">
        <Header />
        <main className="flex-1">
          <div className="container max-w-7xl mx-auto px-4 py-16 text-center">
            <Store className="w-20 h-20 mx-auto mb-4 opacity-50 text-muted-foreground" />
            <h2 className="text-2xl font-bold mb-2">Store Not Found</h2>
            <p className="text-muted-foreground">The store you're looking for doesn't exist.</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // ── Mobile layout ─────────────────────────────────────────────────────────────
  // Food vendors and restaurants render the Bolt-style menu page instead.
  if (isMobile && isFoodVendorStore(store as any)) {
    return (
      <>
        <Suspense fallback={(
          <div style={{ minHeight: '100dvh', background: bg, fontFamily: F }}>
            <div style={{ width: '100%', aspectRatio: '5 / 3', background: skel }} />
          </div>
        )}>
          <MobileFoodStorePage storeId={params?.id || ''} store={s} products={products as any[]} />
        </Suspense>
        {canEditStorefront ? (
          <Button className="fixed bottom-24 right-4 z-50 shadow-lg" onClick={openStorefrontEditor}>
            <Pencil className="mr-2 h-4 w-4" /> Edit storefront
          </Button>
        ) : null}
        {storefrontEditor}
      </>
    );
  }

  if (isMobile) {
    // Approved "Atelier" store page (26 Nov 2026): the seller's own store
    // background and profile picture, real numbers only, same product cards.
    return (
      <>
        <Suspense fallback={<div style={{ minHeight: '100dvh', background: bg }}><div style={{ height: '70dvh', background: skel }} /></div>}>
          <MobileStoreAtelier
            store={{
              id: store?.id || seller?.storeId || null,
              name: s.storeName || s.name || "Store",
              banner: bannerSrc || null,
              coverPosition: (branding as any)?.coverPosition || null,
              logo: effectiveLogo || profileSrc || null,
              tagline: branding?.tagline || null,
              description: s.storeBio || null,
              primaryColor: branding?.primaryColor || null,
            }}
            products={products as any[]}
            isLoading={productsLoading}
            isDark={isDark}
            isWishlisted={(id) => wishlist.some((w) => w.productId === id)}
            onToggleWishlist={handleToggleWishlist}
          />
        </Suspense>
        {canEditStorefront ? (
          <Button className="fixed bottom-24 right-4 z-50 shadow-lg" onClick={openStorefrontEditor}>
            <Pencil className="mr-2 h-4 w-4" /> Edit storefront
          </Button>
        ) : null}
        {storefrontEditor}
      </>
    );
  }

  return (
    <>
    <div className="min-h-screen flex flex-col bg-background dark:bg-gray-900" style={{ "--brand-color": primaryColor, "--brand-accent": accentColor } as React.CSSProperties}>
      <Header />

      <main className="flex-1">
        <div className="container max-w-7xl mx-auto px-4 py-4 space-y-4">
          <div className="relative">
            {bannerSrc ? (
              <div className="h-32 md:h-40 rounded-lg overflow-hidden">
                <img
                  src={bannerSrc}
                  alt={s.storeName || s.name}
                  className="w-full h-full object-cover"
                  style={{ objectPosition: (branding as any)?.coverPosition || "center" }}
                  data-testid="img-store-banner"
                />
              </div>
            ) : (
              <div
                className="h-32 md:h-40 rounded-lg flex items-center justify-center"
                style={{ background: `linear-gradient(135deg, ${primaryColor}33, ${primaryColor}0d)` }}
              >
                <Store className="w-12 h-12 opacity-40" style={{ color: primaryColor }} />
              </div>
            )}

            <div className="absolute -bottom-8 left-4">
              <Avatar className="h-16 w-16 border-4 border-background">
                <AvatarImage src={effectiveLogo || profileSrc} />
                <AvatarFallback className="text-white text-lg" style={{ backgroundColor: primaryColor }}>
                  {s.storeName?.[0] || s.name?.[0] || "S"}
                </AvatarFallback>
              </Avatar>
            </div>
          </div>

          <div className="pt-10 space-y-3">
            <div className="flex items-start justify-between flex-wrap gap-3">
              <div className="space-y-1.5">
                <h1 className="text-2xl font-bold text-foreground dark:text-white" data-testid="text-store-name">
                  {s.storeName || s.name || "Store"}
                </h1>
                <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
                  {s.ratings && parseFloat(s.ratings) > 0 && (
                    <div className="flex items-center gap-1">
                      <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                      <span className="font-medium">{parseFloat(s.ratings).toFixed(1)}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-1">
                    <Package className="w-4 h-4" />
                    <span>{products.length} Products</span>
                  </div>
                </div>

                {/* Social links & WhatsApp */}
                {/* Seller contact links are not shown: buyers and sellers deal only through KiyuMart. */}
              </div>

              <div className="flex items-center gap-2">
                {canEditStorefront ? (
                  <Button variant="outline" size="sm" onClick={openStorefrontEditor}>
                    <Pencil className="mr-2 h-4 w-4" /> Edit storefront
                  </Button>
                ) : null}
                <Badge variant="outline" className="text-sm" data-testid="badge-seller">
                  Seller
                </Badge>
              </div>
            </div>

            {s.storeBio && (
              <p className="text-sm text-muted-foreground max-w-2xl" data-testid="text-store-bio">
                {s.storeBio}
              </p>
            )}
            {branding?.tagline && (
              <p className="text-sm italic max-w-2xl" style={{ color: primaryColor }}>
                {branding.tagline}
              </p>
            )}
          </div>

          <CustomOrderCard storeId={store?.id || seller?.storeId} className="max-w-xl" />

          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Package className="w-5 h-5 text-primary" />
              <h2 className="text-xl font-bold text-foreground dark:text-white" data-testid="heading-products">
                Products
              </h2>
            </div>

            {productsLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5 gap-x-4 gap-y-6">
                {[...Array(10)].map((_, i) => (
                  <Skeleton key={i} className="aspect-square rounded-lg" data-testid={`skeleton-product-${i}`} />
                ))}
              </div>
            ) : products.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5 gap-4 gap-y-6" data-testid="grid-products">
                {products.map((product) => (
                  <ProductCard
                    key={product.id}
                    id={product.id}
                    name={product.name}
                    price={product.price}
                    costPrice={product.costPrice || undefined}
                    image={product.images[0] || ""}
                    dynamicFields={product.dynamicFields}
                    discount={product.discount || 0}
                    rating={product.ratings || "0"}
                    reviewCount={product.totalRatings || 0}
                    inStock={(product.stock || 0) > 0}
                    isWishlisted={wishlist.some((w) => w.productId === product.id)}
                    onToggleWishlist={handleToggleWishlist}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center py-16 text-muted-foreground" data-testid="empty-products">
                <Package className="w-20 h-20 mx-auto mb-4 opacity-50" />
                <p className="text-lg font-medium">No products yet</p>
                <p className="text-sm">This store hasn't listed any products</p>
              </div>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
    {storefrontEditor}
    </>
  );
}
