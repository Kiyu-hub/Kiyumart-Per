import { useRef, useState, useMemo, useEffect } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ProductCard from "@/components/ProductCard";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Search, Filter, ShoppingBag, Loader2 } from "lucide-react";
import MarketplaceBannerCarousel from "@/components/MarketplaceBannerCarousel";
import { useDebounce } from "@/hooks/useDebounce";
import MobileListingView, { type ListingMode } from "@/components/mobile/MobileListingView";
import { getProductCategoryLabel, productMatchesCategory } from "@/lib/categoryUtils";
import { buildMarketplaceCategoryCollections } from "@/lib/marketplaceCategoryGroups";
import { excludeFoodVendorProducts, getFoodStoreIdSet } from "@/lib/foodVendors";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { useLanguage } from "@/contexts/LanguageContext";
import { getCurrentSellingPrice, getOriginalDisplayPrice } from "@/lib/pricing";
import type { Product } from "@shared/schema";

type ProductWithCategoryMeta = Product & {
  categoryName?: string | null;
  categoryId?: string | null;
};

export default function AllProducts() {
  const [location, navigate] = useLocation();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const { isMobile } = useMobileDevice();
  const { formatPrice } = useLanguage();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const { data: wishlist = [] } = useQuery<Array<{ id: string; productId: string }>>({
    queryKey: ["/api/wishlist"],
    enabled: isAuthenticated && !authLoading,
    queryFn: () => fetch("/api/wishlist", { credentials: "include", cache: "no-store" }).then(r => r.json()),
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
  
  // wouter's `location` is the path only, so read the query string from the
  // browser. (Reading it from `location` meant ?category= and ?search= from
  // the homepage were ignored and every product was shown.)
  const currentSearch = typeof window !== "undefined" ? window.location.search : "";
  // ?section=featured / ?section=new-arrivals: the homepage "See all" links.
  const sectionParam = new URLSearchParams(currentSearch).get("section");
  const section: "featured" | "new-arrivals" | null =
    sectionParam === "featured" || sectionParam === "new-arrivals" ? sectionParam : null;
  const categoryGroupParam = new URLSearchParams(currentSearch).get("categoryGroup");

  // Initialize search query from URL parameters
  useEffect(() => {
    const urlParams = new URLSearchParams(currentSearch);
    const searchParam = urlParams.get('search');
    if (searchParam) {
      setSearchQuery(searchParam);
    }
  }, [location, currentSearch]);
  
  // Debounce search query to avoid excessive filtering - Reduced for more instant feel
  const debouncedSearchQuery = useDebounce(searchQuery, 150);
  
  // Show loading state while debouncing
  const isSearching = searchQuery !== debouncedSearchQuery;

  const { data: products = [], isLoading } = useQuery<ProductWithCategoryMeta[]>({
    queryKey: ["/api/products", "active", "all-products"],
    queryFn: async () => {
      const res = await fetch("/api/products?isActive=true");
      return res.json();
    },
  });

  // Platform settings to detect single-store mode and primary store behavior
  const { data: platformSettings } = useQuery<{ isMultiVendor?: boolean; primaryStoreId?: string } | null>({
    queryKey: ["/api/platform-settings"],
  });

  const isSingleStoreMode = platformSettings?.isMultiVendor !== true;
  const isProduction = (import.meta.env.MODE === 'production');

  // When in production and single-store mode and primary store has no products, don't fallback — show Coming Soon instead
  const showComingSoon = isProduction && isSingleStoreMode && platformSettings?.primaryStoreId && products.length === 0;

  const { data: categories = [] } = useQuery<any[]>({
    queryKey: ["/api/categories", "active"],
    queryFn: async () => {
      const res = await fetch("/api/categories?isActive=true");
      return res.json();
    },
  });

  // Open on the category from the link (?category=<id or slug>), e.g. a
  // category tapped on the homepage. Applied once per link so tapping "All"
  // afterwards still works.
  const appliedCategoryLinkRef = useRef<string | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(currentSearch);
    if (params.get("categoryGroup")) {
      if (appliedCategoryLinkRef.current !== currentSearch) {
        setSelectedCategory(null);
        appliedCategoryLinkRef.current = currentSearch;
      }
      return;
    }
    const wanted = params.get("category");
    if (!wanted || appliedCategoryLinkRef.current === currentSearch) return;
    const list = Array.isArray(categories) ? categories : [];
    if (list.length === 0) return;
    const match = list.find((c: any) => c.id === wanted || c.slug === wanted);
    setSelectedCategory(match ? match.slug : wanted);
    appliedCategoryLinkRef.current = currentSearch;
  }, [currentSearch, categories]);

  // Stores list — used only to identify which products belong to food vendors
  // so they can be kept out of the generic All Products feed.
  const { data: stores = [] } = useQuery<any[]>({
    queryKey: ["/api/stores"],
    queryFn: async () => {
      const res = await fetch("/api/stores");
      return res.json();
    },
  });

  // Fetch featured products as a safe fallback when the main product list is empty
  const { data: featuredProducts = [] } = useQuery<any[]>({
    queryKey: ["/api/homepage/featured-products"],
    queryFn: async () => {
      const res = await fetch("/api/homepage/featured-products");
      return res.json();
    },
    // The featured section is automatically selected across shops, so load
    // its product IDs even when the full catalog is already available.
    enabled: products.length === 0 || section === "featured",
    // Keep the result short-lived for interactive pages
    staleTime: 1000 * 60,
  });

  // Food vendor products & food-scoped categories live ONLY on the dedicated
  // Restaurants & Local Vendors surface — they must never appear in the generic
  // All Products feed (or its category filter). See lib/foodVendors.ts.
  const foodStoreIds = useMemo(() => getFoodStoreIdSet(stores), [stores]);
  const nonFoodProducts = useMemo(
    () => excludeFoodVendorProducts<ProductWithCategoryMeta>(products, foodStoreIds),
    [products, foodStoreIds],
  );
  // Food must also be excluded from the empty-state featured fallback.
  const nonFoodFeatured = useMemo(
    () => excludeFoodVendorProducts<any>(featuredProducts, foodStoreIds),
    [featuredProducts, foodStoreIds],
  );
  const featuredProductIds = useMemo(
    () => new Set(featuredProducts.map((product: any) => String(product.id))),
    [featuredProducts],
  );
  const isFoodScopedCategory = (category: any) =>
    Array.isArray(category?.storeTypes) &&
    category.storeTypes.some((t: string) => t === "food_beverages" || t === "restaurant");
  const categoryCollections = useMemo(
    () => buildMarketplaceCategoryCollections(
      (Array.isArray(categories) ? categories : []).filter((category: any) => !isFoodScopedCategory(category)),
      (category) => nonFoodProducts.filter((product) => productMatchesCategory(product, category)).length,
    ),
    [categories, nonFoodProducts],
  );
  const categoryGroup = categoryCollections.find(
    (collection) => collection.isMajor && collection.slug === categoryGroupParam,
  ) || null;

  // Use debounced search query for filtering
  const filteredProducts = useMemo(() => {
    const inSection = (product: any) =>
      !section ||
      (section === "featured" ? featuredProductIds.has(String(product.id)) : Boolean(product?.dynamicFields?.homepageNewArrival));
    const list = nonFoodProducts.filter((product) => {
      if (!inSection(product)) return false;
      const categoryLabel = getProductCategoryLabel(product).toLowerCase();
      const matchesSearch =
        product.name.toLowerCase().includes(debouncedSearchQuery.toLowerCase()) ||
        categoryLabel.includes(debouncedSearchQuery.toLowerCase());
      const matchesCategory =
        !selectedCategory ||
        productMatchesCategory(product, (Array.isArray(categories) ? categories : []).find((c: any) => c.slug === selectedCategory) || { slug: selectedCategory });
      const matchesCategoryGroup = !categoryGroupParam
        ? true
        : Boolean(categoryGroup?.categories.some((category) => productMatchesCategory(product, category)));
      return matchesSearch && matchesCategory && matchesCategoryGroup;
    });
    if (section === "new-arrivals") {
      list.sort((a: any, b: any) => new Date(b?.createdAt || 0).getTime() - new Date(a?.createdAt || 0).getTime());
    }
    return list;
  }, [nonFoodProducts, featuredProductIds, debouncedSearchQuery, selectedCategory, categories, section, categoryGroupParam, categoryGroup]);

  const availableCategories = useMemo(() => {
    return categories.filter((category: any) =>
      !isFoodScopedCategory(category) &&
      (!categoryGroup || categoryGroup.categories.some((groupCategory) => groupCategory.id === category.id)) &&
      nonFoodProducts.some((product) => productMatchesCategory(product, category)),
    );
  }, [categories, nonFoodProducts, categoryGroup]);

  // ── Parse URL for category/title context ─────────────────
  const urlParams = new URLSearchParams(currentSearch);
  const categoryParam = selectedCategory || urlParams.get("category");
  const titleParam = urlParams.get("title") || "";
  const sectionTitle = section === "featured" ? "Featured picks" : section === "new-arrivals" ? "New arrivals" : "";
  const pageTitle = titleParam || sectionTitle || categoryGroup?.name || (categoryParam
    ? (Array.isArray(categories) ? categories : []).find((c: any) => c.slug === categoryParam || c.id === categoryParam)?.name || "Products"
    : "All products");

  const storeNameById = new Map<string, string>(
    (Array.isArray(stores) ? stores : []).map((st: any) => [String(st?.id || ""), String(st?.name || "")]),
  );
  const storeNameFor = (p: any) => storeNameById.get(String(p?.storeId || "")) || null;

  if (isMobile) {
    const isDarkVal = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
    const isFiltered = Boolean(section || selectedCategory || categoryGroupParam || debouncedSearchQuery.trim());
    const displayProducts = filteredProducts.length > 0 || isFiltered ? filteredProducts : nonFoodFeatured;
    const urlCategory = urlParams.get("category");
    const categoryObj = urlCategory
      ? (Array.isArray(categories) ? categories : []).find((c: any) => c.slug === urlCategory || c.id === urlCategory) || null
      : null;
    const mode: ListingMode = section ?? (urlCategory || categoryGroupParam ? "category" : "all");
    const categoryCover = categoryGroup
      ? { name: categoryGroup.name, image: categoryGroup.image }
      : categoryObj;
    return (
      <MobileListingView
        key={`${mode}:${urlCategory || categoryGroupParam || ""}`}
        mode={mode}
        title={pageTitle}
        products={displayProducts}
        isLoading={isLoading}
        category={categoryCover}
        chips={availableCategories}
        selectedChip={selectedCategory}
        onSelectChip={setSelectedCategory}
        search={searchQuery}
        onSearch={setSearchQuery}
        isWishlisted={(id) => wishlist.some((w: any) => w.productId === id)}
        onToggleWishlist={handleToggleWishlist}
        storeNameFor={storeNameFor}
        isDark={isDarkVal}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background dark:bg-gray-900">
      <Header />

      <main className="flex-1">
        <div className="container max-w-[1400px] mx-auto px-4 py-6 space-y-8">
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <ShoppingBag className="w-6 h-6 text-primary" />
                <h1 className="text-3xl font-bold text-foreground dark:text-white" data-testid="heading-all-products">
                  {pageTitle}
                </h1>
              </div>
              <Badge variant="outline" className="text-sm" data-testid="badge-product-count">
                {filteredProducts.length} {filteredProducts.length === 1 ? "Product" : "Products"}
              </Badge>
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                {isSearching ? (
                  <Loader2 className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4 animate-spin" />
                ) : (
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
                )}
                <Input
                  placeholder="Search products..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                  data-testid="input-search"
                />
                {isSearching && (
                  <span className="absolute right-3 top-1/2 transform -translate-y-1/2 text-xs text-muted-foreground">
                    Searching...
                  </span>
                )}
              </div>
              <div className="flex gap-2 overflow-x-auto pb-2">
                <Button
                  variant={selectedCategory === null ? "default" : "outline"}
                  size="sm"
                  onClick={() => setSelectedCategory(null)}
                  data-testid="button-category-all"
                  className="shrink-0 whitespace-nowrap"
                >
                  All
                </Button>
                {availableCategories.map((category: any) => (
                  <Button
                    key={category.id}
                    variant={selectedCategory === category.slug ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSelectedCategory(category.slug)}
                    data-testid={`button-category-${category.slug}`}
                    className="shrink-0 whitespace-nowrap"
                  >
                    {category.name}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5 2xl:grid-cols-6 gap-4">
              {[...Array(10)].map((_, i) => (
                <Skeleton key={i} className="aspect-square rounded-lg" data-testid={`skeleton-product-${i}`} />
              ))}
            </div>
          ) : isSearching ? (
            <div className="flex justify-center items-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : showComingSoon ? (
            <div className="space-y-6">
              <div className="mb-6">
                <MarketplaceBannerCarousel autoplayEnabled={false} />
              </div>
              <div className="text-center py-16 text-muted-foreground" data-testid="coming-soon-products">
                <ShoppingBag className="w-20 h-20 mx-auto mb-4 opacity-50" />
                <h2 className="text-2xl font-bold">Coming Soon</h2>
                <p className="text-sm">This store is being prepared. Check back soon for fresh products!</p>
              </div>
            </div>
          ) : filteredProducts.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5 2xl:grid-cols-6 gap-x-4 gap-y-6" data-testid="grid-products">
              {filteredProducts.map((product) => (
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
          ) : nonFoodFeatured && nonFoodFeatured.length > 0 ? (
            <div>
              <div className="text-center py-4 text-muted-foreground">
                <p className="text-lg font-medium">No products match your search/filters. Showing featured products instead.</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3" data-testid="grid-featured-products">
                {nonFoodFeatured.map((product: any) => (
                  <ProductCard
                    key={product.id}
                    id={product.id}
                    name={product.name}
                    price={product.price}
                    costPrice={product.costPrice || undefined}
                    image={(product.images && product.images[0]) || product.image || ""}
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
            </div>
          ) : (
            <div className="text-center py-16 text-muted-foreground" data-testid="empty-products">
              <ShoppingBag className="w-20 h-20 mx-auto mb-4 opacity-50" />
              <p className="text-lg font-medium">No products found</p>
              <p className="text-sm">Try adjusting your search or filters</p>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
