import { goBack } from "@/lib/navigation";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { MobileSellerShell, Pills, StatusBadge, Spinner, EmptyState, Ico, MI, MTEAL, sellerPalette } from "@/components/mobile/MobileSellerShell";
import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { useDebounce } from "@/hooks/useDebounce";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageLoadingState } from "@/components/ui/loading-state";
import { Loader2, Search, Edit, Eye, ArrowLeft, Package, EyeOff, MessageCircle, Store, Layers3, Boxes, Plus, FileSpreadsheet, ArrowRightLeft, ImagePlus, Star } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { apiRequest, fetchApiJson, queryClient } from "@/lib/queryClient";
import { isFoodVendorStore } from "@/lib/foodVendors";
import CleanVideoPlayer from "@/components/CleanVideoPlayer";
import { MoveProductDialog } from "@/components/admin/MoveProductDialog";

interface Product {
  id: string;
  name: string;
  description?: string | null;
  video?: string | null;
  price: string;
  category: string;
  categoryName?: string | null;
  stock: number;
  images: string[];
  isActive: boolean;
  sellerId: string;
  storeId?: string | null;
  storeName?: string | null;
  dynamicFields?: Record<string, unknown> | null;
}

interface StoreRecord {
  id: string;
  name: string;
  primarySellerId?: string | null;
  businessType?: string | null;
  storeType?: string | null;
  merchantCategory?: string | null;
  isActive?: boolean | null;
  isApproved?: boolean | null;
}

interface ProductStoreGroup {
  storeKey: string;
  storeName: string;
  hasLinkedStore: boolean;
  items: Product[];
}

function HideProductDialog({ product, onUpdated }: { product: Product; onUpdated?: () => void }) {
  const { toast } = useToast();

  const hideProductMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("PATCH", `/api/products/${product.id}/status`, { isActive: !product.isActive });
      return await response.json() as Product;
    },
    onSuccess: (updatedProduct) => {
      toast({
        title: "Success",
        description: product.isActive ? "Product hidden successfully" : "Product restored successfully",
      });
      queryClient.setQueryData<Product[]>(["/api/admin/products"], (current) =>
        current?.map((item) => item.id === updatedProduct.id ? { ...item, ...updatedProduct } : item),
      );
      queryClient.invalidateQueries({ queryKey: ["/api/admin/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/homepage/featured-products"] });
      onUpdated?.();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update product visibility",
        variant: "destructive",
      });
    },
  });

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5" data-testid={`button-hide-${product.id}`} title={product.isActive ? "Hide product" : "Show product"}>
          {product.isActive ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          {product.isActive ? "Hide" : "Show"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{product.isActive ? "Hide Product" : "Unhide Product"}</AlertDialogTitle>
          <AlertDialogDescription>
            {product.isActive
              ? `Hide "${product.name}" from storefront listings?`
              : `Restore "${product.name}" so it appears in storefront listings again?`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid="button-cancel-hide">Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => hideProductMutation.mutate()}
            disabled={hideProductMutation.isPending}
            className={product.isActive ? "bg-amber-600 text-white hover:bg-amber-700" : ""}
            data-testid="button-confirm-hide"
          >
            {hideProductMutation.isPending && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            )}
            {product.isActive ? "Hide Product" : "Unhide Product"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ProductPreviewDialog({
  product,
  storeName,
  onOpenChange,
  onEdit,
  onMove,
  onToggleFeatured,
  isFeatured,
  isUpdatingFeatured,
  canMove,
  formatPrice,
}: {
  product: Product | null;
  storeName: string;
  onOpenChange: (open: boolean) => void;
  onEdit: () => void;
  onMove: () => void;
  onToggleFeatured: () => void;
  isFeatured: boolean;
  isUpdatingFeatured: boolean;
  canMove: boolean;
  formatPrice: (amount: number) => string;
}) {
  return (
    <Dialog open={Boolean(product)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        {product && (
          <>
            <DialogHeader>
              <DialogTitle>{product.name}</DialogTitle>
              <DialogDescription>{storeName} · {product.categoryName || product.category || "Uncategorized"}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {(Array.isArray(product.images) ? product.images : []).map((image, index) => (
                  <img
                    key={`${image}-${index}`}
                    src={image}
                    alt={`${product.name} image ${index + 1}`}
                    className={`aspect-square w-full rounded-lg object-cover ${index === 0 ? "col-span-2 row-span-2 sm:col-span-2" : ""}`}
                  />
                ))}
                {(!Array.isArray(product.images) || product.images.length === 0) && (
                  <p className="col-span-full rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No product photos available.</p>
                )}
              </div>
              {product.description && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{product.description}</p>}
              {product.video && <CleanVideoPlayer videoUrl={product.video} title={`${product.name} video`} compact />}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Price</p>
                  <p className="mt-1 font-semibold">{formatPrice(Number(product.price) || 0)}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Stock</p>
                  <p className="mt-1 font-semibold">{product.stock} {product.stock === 1 ? "item" : "items"}</p>
                </div>
                <div className="col-span-2 rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Storefront visibility</p>
                  <p className="mt-1 font-semibold">{product.isActive ? "Visible" : "Hidden"}</p>
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
                {canMove && <Button variant="outline" onClick={onMove}><ArrowRightLeft className="mr-2 h-4 w-4" />Move product</Button>}
                <Button
                  variant={isFeatured ? "default" : "outline"}
                  onClick={onToggleFeatured}
                  disabled={isUpdatingFeatured}
                  data-testid={`button-homepage-feature-${product.id}`}
                >
                  {isUpdatingFeatured ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Star className="mr-2 h-4 w-4" />}
                  {isFeatured ? "Remove featured" : "Feature on homepage"}
                </Button>
                <Button variant="outline" onClick={onEdit}>Edit product</Button>
                <HideProductDialog product={product} onUpdated={() => onOpenChange(false)} />
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function AdminProducts() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStoreKey, setSelectedStoreKey] = useState<string | null>(null);
  const [, navigate] = useLocation();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { formatPrice } = useLanguage();
  const { isMobile } = useMobileDevice();
  const { toast } = useToast();
  const [phoneFilter, setPhoneFilter] = useState<"all" | "visible" | "hidden" | "low">("all");
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
  const [movingProduct, setMovingProduct] = useState<Product | null>(null);
  const homepageFeatureMutation = useMutation({
    mutationFn: async (product: Product) => {
      const response = await apiRequest("PATCH", `/api/admin/products/${product.id}/homepage-featured`, {
        featured: !Boolean(product.dynamicFields?.adminHomepageFeatured),
      });
      return await response.json() as Product;
    },
    onSuccess: (updatedProduct) => {
      const featured = Boolean(updatedProduct.dynamicFields?.adminHomepageFeatured);
      toast({ title: featured ? "Featured product updated" : "Product removed from homepage features" });
      queryClient.setQueryData<Product[]>(["/api/admin/products"], (current) =>
        current?.map((item) => item.id === updatedProduct.id ? { ...item, ...updatedProduct } : item),
      );
      setPreviewProduct(updatedProduct);
      queryClient.invalidateQueries({ queryKey: ["/api/admin/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/homepage/featured-products"] });
    },
    onError: (error: any) => toast({
      title: "Couldn't update homepage feature",
      description: error.message || "Please try again.",
      variant: "destructive",
    }),
  });
  // Phone "shown in shop" switch: same call as the desktop Hide / Restore button.
  const visibilityMutation = useMutation({
    mutationFn: async (product: Product) => {
      const response = await apiRequest("PATCH", `/api/products/${product.id}/status`, { isActive: !product.isActive });
      return await response.json() as Product;
    },
    onSuccess: (updatedProduct, product) => {
      toast({ title: product.isActive ? "Hidden from the shop" : "Shown in the shop" });
      queryClient.setQueryData<Product[]>(["/api/admin/products"], (current) =>
        current?.map((item) => item.id === updatedProduct.id ? { ...item, ...updatedProduct } : item),
      );
      queryClient.invalidateQueries({ queryKey: ["/api/admin/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/homepage/featured-products"] });
    },
    onError: (error: any) => toast({ title: "Couldn't change this product", description: error.message || "Please try again.", variant: "destructive" }),
  });

  // Debounce search query to avoid excessive filtering
  const debouncedSearchQuery = useDebounce(searchQuery, 300);
  
  // Show loading state while debouncing
  const isSearching = searchQuery !== debouncedSearchQuery;

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || (user?.role !== "admin" && user?.role !== "super_admin"))) {
      navigate("/auth");
    }
  }, [isAuthenticated, authLoading, user, navigate]);

  const { data: products = [], isLoading } = useQuery<Product[]>({
    queryKey: ["/api/admin/products"],
    queryFn: () => fetchApiJson<Product[]>("/api/admin/products"),
    enabled: isAuthenticated && (user?.role === "admin" || user?.role === "super_admin"),
    refetchOnMount: "always",
  });

  const { data: stores = [] } = useQuery<StoreRecord[]>({
    queryKey: ["/api/admin/stores", "admin-products"],
    queryFn: () => fetchApiJson<StoreRecord[]>("/api/admin/stores"),
    enabled: isAuthenticated && (user?.role === "admin" || user?.role === "super_admin"),
    refetchOnMount: "always",
  });

  // Food vendor / restaurant products live under the dedicated Restaurants &
  // Local Vendors area — strip them from the generic Admin All Products grid
  // so super admin can manage them without mixing inventory.
  const foodStoreIds = useMemo(() => {
    const ids = new Set<string>();
    const foodSellerIds = new Set<string>();
    for (const s of stores) {
      if (s.id && isFoodVendorStore(s as any)) {
        ids.add(String(s.id));
        if (s.primarySellerId) foodSellerIds.add(String(s.primarySellerId));
      }
    }
    return { ids, foodSellerIds };
  }, [stores]);
  const nonFoodProducts = useMemo(() => {
    return products.filter((p) => {
      const sid = String(p.storeId || "").trim();
      const sellerId = String(p.sellerId || "").trim();
      if (sid && foodStoreIds.ids.has(sid)) return false;
      if (!sid && sellerId && foodStoreIds.foodSellerIds.has(sellerId)) return false;
      return true;
    });
  }, [products, foodStoreIds]);
  const foodProductsCount = products.length - nonFoodProducts.length;

  const activeProductsCount = useMemo(() => nonFoodProducts.filter((product) => product.isActive).length, [nonFoodProducts]);
  const lowStockCount = useMemo(() => nonFoodProducts.filter((product) => Number(product.stock || 0) <= 5).length, [nonFoodProducts]);
  const hiddenProductsCount = useMemo(() => nonFoodProducts.filter((product) => !product.isActive).length, [nonFoodProducts]);
  const storeNameById = useMemo(() => {
    const map = new Map<string, StoreRecord>();
    stores.forEach((store) => {
      if (store.id) map.set(String(store.id), store);
    });
    return map;
  }, [stores]);
  const storeBySellerId = useMemo(() => {
    const map = new Map<string, StoreRecord>();
    stores.forEach((store) => {
      const sellerId = String(store.primarySellerId || "").trim();
      const storeName = String(store.name || "").trim();
      if (sellerId && storeName) map.set(sellerId, store);
    });
    return map;
  }, [stores]);
  const resolveStoreMeta = useMemo(() => {
    return (product: Product) => {
      const explicitStore = storeNameById.get(String(product.storeId || "").trim());
      if (explicitStore) {
        return {
          storeKey: String(explicitStore.id),
          storeName: String(explicitStore.name || "").trim() || "Unnamed store",
          hasLinkedStore: true,
        };
      }

      const sellerStore = storeBySellerId.get(String(product.sellerId || "").trim());
      if (sellerStore) {
        return {
          storeKey: String(sellerStore.id),
          storeName: String(sellerStore.name || "").trim() || "Unnamed store",
          hasLinkedStore: true,
        };
      }

      return {
        storeKey: `unassigned:${String(product.sellerId || product.id)}`,
        storeName: "Unassigned store",
        hasLinkedStore: false,
      };
    };
  }, [storeNameById, storeBySellerId]);
  const filteredProducts = useMemo(() => {
    const normalizedQuery = debouncedSearchQuery.toLowerCase().trim();
    if (!normalizedQuery) return nonFoodProducts;

    return nonFoodProducts.filter((product) =>
      product.name.toLowerCase().includes(normalizedQuery) ||
      String(product.category || "").toLowerCase().includes(normalizedQuery) ||
      String(product.categoryName || "").toLowerCase().includes(normalizedQuery) ||
      resolveStoreMeta(product).storeName.toLowerCase().includes(normalizedQuery),
    );
  }, [nonFoodProducts, debouncedSearchQuery, resolveStoreMeta]);
  const groupedProducts = useMemo<ProductStoreGroup[]>(() => {
    const grouped = new Map<string, ProductStoreGroup>();
    filteredProducts.forEach((product) => {
      const resolvedStore = resolveStoreMeta(product);
      const existing = grouped.get(resolvedStore.storeKey) || {
        storeKey: resolvedStore.storeKey,
        storeName: resolvedStore.storeName,
        hasLinkedStore: resolvedStore.hasLinkedStore,
        items: [],
      };
      existing.items.push(product);
      grouped.set(resolvedStore.storeKey, existing);
    });

    return Array.from(grouped.values())
      .sort((left, right) => {
        if (left.hasLinkedStore !== right.hasLinkedStore) {
          return left.hasLinkedStore ? -1 : 1;
        }
        return left.storeName.localeCompare(right.storeName);
      })
      .map((group) => ({
        ...group,
        storeName: group.storeName,
        items: group.items.sort((left, right) => left.name.localeCompare(right.name)),
      }));
  }, [filteredProducts, resolveStoreMeta]);
  const selectedStoreGroup = useMemo(
    () => groupedProducts.find((group) => group.storeKey === selectedStoreKey) || groupedProducts[0] || null,
    [groupedProducts, selectedStoreKey],
  );

  useEffect(() => {
    if (groupedProducts.length === 0) {
      if (selectedStoreKey !== null) {
        setSelectedStoreKey(null);
      }
      return;
    }

    const hasSelectedStore = selectedStoreKey
      ? groupedProducts.some((group) => group.storeKey === selectedStoreKey)
      : false;

    if (!hasSelectedStore) {
      setSelectedStoreKey(groupedProducts[0].storeKey);
    }
  }, [groupedProducts, selectedStoreKey]);

  // Phone layout (approved design, 6 Dec 2026)
  if (isMobile && isAuthenticated && (user?.role === "admin" || user?.role === "super_admin")) {
    const pal = sellerPalette();
    const shown = filteredProducts.filter((pr) =>
      phoneFilter === "visible" ? pr.isActive : phoneFilter === "hidden" ? !pr.isActive : phoneFilter === "low" ? Number(pr.stock || 0) <= 5 : true);
    const stat = (v: number, l: string) => (
      <div style={{ padding: 12, border: `1px solid ${pal.line}`, borderRadius: 14 }}><div style={{ fontSize: 18, fontWeight: 700 }}>{v}</div><div style={{ fontSize: 12, color: pal.soft, marginTop: 2 }}>{l}</div></div>
    );
    return (
      <MobileSellerShell title="Products" testId="m-admin-products"
        right={<div style={{ display: "flex", alignItems: "center" }}>
          {user?.role === "super_admin" && <button type="button" aria-label="Bulk upload products" title="Bulk upload products" onClick={() => navigate("/admin/products/bulk-upload")} style={{ width: 40, height: 44, border: "none", background: "transparent", color: pal.ink, display: "grid", placeItems: "center", cursor: "pointer" }}><Ico d={FileSpreadsheet} size={20} /></button>}
          <button type="button" aria-label="AI Product Image Separator" title="AI Product Image Separator" onClick={() => navigate("/admin/products/image-separator")} style={{ width: 40, height: 44, border: "none", background: "transparent", color: pal.ink, display: "grid", placeItems: "center", cursor: "pointer" }}><Ico d={ImagePlus} size={20} /></button>
          <button type="button" aria-label="Add product" onClick={() => navigate("/admin/products/create")} style={{ width: 44, height: 44, border: "none", background: "transparent", color: pal.ink, display: "grid", placeItems: "center", cursor: "pointer" }}><Ico d={Plus} size={24} /></button>
        </div>}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, padding: "6px 24px 0" }}>
          {stat(activeProductsCount, "Visible")}{stat(hiddenProductsCount, "Hidden")}{stat(lowStockCount, "Low stock")}
        </div>
        <div style={{ margin: "10px 24px 0", height: 44, borderRadius: 22, background: pal.chip, display: "flex", alignItems: "center", gap: 10, padding: "0 16px" }}>
          <Ico d={MI.search} size={18} color={pal.faint} />
          <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search products or shops" aria-label="Search products"
            style={{ flex: 1, minWidth: 0, border: "none", background: "transparent", color: pal.ink, fontSize: 16, outline: "none", fontFamily: "inherit" }} />
        </div>
        <Pills items={[
          { value: "all", label: "All", count: nonFoodProducts.length },
          { value: "visible", label: "Visible", count: activeProductsCount },
          { value: "hidden", label: "Hidden", count: hiddenProductsCount },
          { value: "low", label: "Low stock", count: lowStockCount },
        ]} value={phoneFilter} onChange={(v) => setPhoneFilter(v as typeof phoneFilter)} />
        {isLoading ? <Spinner /> : shown.length === 0 ? <EmptyState icon={MI.package} title="No products here" text={searchQuery ? "Try another search." : "Products will show here."} /> : (
          <>
            <div style={{ padding: "10px 24px 0", display: "flex", justifyContent: "space-between", fontSize: 12, color: pal.faint }}><span>Product</span><span>Shown in shop</span></div>
            <div style={{ padding: "0 24px" }}>
              {shown.map((pr, i) => {
                const stock = Number(pr.stock || 0);
                const img = Array.isArray(pr.images) ? pr.images[0] : null;
                return (
                  <div key={pr.id} style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px 0", borderBottom: i === shown.length - 1 ? "none" : `1px solid ${pal.line}` }}>
                    <button type="button" onClick={() => setPreviewProduct(pr)} data-testid={`m-admin-product-${pr.id}`}
                      style={{ flex: 1, minWidth: 0, display: "flex", gap: 12, alignItems: "center", border: "none", background: "transparent", color: pal.ink, textAlign: "left", padding: 0, cursor: "pointer", font: "inherit" }}>
                      {img ? <img src={img} alt="" style={{ width: 56, height: 56, borderRadius: 12, objectFit: "cover", flexShrink: 0 }} /> : <span style={{ width: 56, height: 56, borderRadius: 12, background: pal.chip, flexShrink: 0 }} />}
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 15, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{pr.name}</span>
                        <span style={{ display: "block", fontSize: 13, color: pal.soft, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{resolveStoreMeta(pr).storeName} · {formatPrice(Number(pr.price) || 0)}</span>
                        <span style={{ display: "block", marginTop: 4 }}><StatusBadge tone={stock <= 0 ? "no" : stock <= 5 ? "act" : "wait"}>{stock <= 0 ? "Out of stock" : stock <= 5 ? `${stock} left` : `${stock} in stock`}</StatusBadge></span>
                      </span>
                    </button>
                    <button type="button" role="switch" aria-checked={pr.isActive} aria-label={`${pr.isActive ? "Hide" : "Show"} ${pr.name} in the shop`} disabled={visibilityMutation.isPending}
                      onClick={() => visibilityMutation.mutate(pr)}
                      style={{ width: 50, height: 30, borderRadius: 15, border: "none", padding: 3, background: pr.isActive ? MTEAL : "#D6D6D6", cursor: "pointer", flexShrink: 0 }}>
                      <span style={{ display: "block", width: 24, height: 24, borderRadius: 12, background: "#fff", transform: pr.isActive ? "translateX(20px)" : "none", transition: "transform .15s" }} />
                    </button>
                  </div>
                );
              })}
            </div>
            {foodProductsCount > 0 && <div style={{ padding: "14px 24px 0", fontSize: 13, color: pal.soft }}>Food items ({foodProductsCount}) are on the Food products page.</div>}
          </>
        )}
        <ProductPreviewDialog
          product={previewProduct}
          storeName={previewProduct ? resolveStoreMeta(previewProduct).storeName : ""}
          isFeatured={Boolean(previewProduct?.dynamicFields?.adminHomepageFeatured)}
          isUpdatingFeatured={homepageFeatureMutation.isPending}
          onToggleFeatured={() => { if (previewProduct) homepageFeatureMutation.mutate(previewProduct); }}
          onOpenChange={(open) => { if (!open) setPreviewProduct(null); }}
          canMove={Boolean(previewProduct && stores.some((store) =>
            store.id !== previewProduct.storeId &&
            store.primarySellerId !== previewProduct.sellerId &&
            Boolean(store.primarySellerId) &&
            store.isActive !== false &&
            store.isApproved !== false))}
          onMove={() => {
            if (!previewProduct) return;
            setMovingProduct(previewProduct);
            setPreviewProduct(null);
          }}
          onEdit={() => {
            if (!previewProduct) return;
            const productId = previewProduct.id;
            setPreviewProduct(null);
            navigate(`/admin/products/${productId}/edit`);
          }}
          formatPrice={formatPrice}
        />
        <MoveProductDialog
          product={movingProduct}
          stores={stores}
          open={Boolean(movingProduct)}
          onOpenChange={(open) => { if (!open) setMovingProduct(null); }}
        />
      </MobileSellerShell>
    );
  }

  if (authLoading || !isAuthenticated || (user?.role !== "admin" && user?.role !== "super_admin")) {
    return <PageLoadingState title="Loading products" description="Preparing product inventory, visibility, and seller context." />;
  }

  return (
    <DashboardLayout role={user?.role as any}>
      <div className="p-4 md:p-6">
          <div className="flex items-center gap-4 mb-6">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => goBack()}
              data-testid="button-back"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="flex-1">
              <h1 className="text-3xl font-bold text-foreground" data-testid="heading-products">Products Management</h1>
              <p className="text-muted-foreground mt-1">Browse stores first, then open a store to manage the products inside it</p>
            </div>
            <Button
              data-fashion-only="hidden"
              className="!hidden"
              variant="outline"
              onClick={() => navigate("/admin/food-products")}
              data-testid="button-go-food-products"
            >
              <Boxes className="h-4 w-4 mr-2" />
              Food products
              {foodProductsCount > 0 && (
                <Badge variant="secondary" className="ml-2">{foodProductsCount}</Badge>
              )}
            </Button>
            {user?.role === "super_admin" && (
              <Button variant="outline" onClick={() => navigate("/admin/products/bulk-upload")} data-testid="button-bulk-product-upload">
                <FileSpreadsheet className="mr-2 h-4 w-4" />
                Bulk upload
              </Button>
            )}
            <Button variant="outline" onClick={() => navigate("/admin/products/image-separator")} data-testid="button-ai-product-image-separator">
              <ImagePlus className="mr-2 h-4 w-4" />
              AI Image Separator
            </Button>
          </div>

          <div className="mb-5">
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,2.3fr)_minmax(0,0.85fr)_minmax(0,0.85fr)_minmax(0,0.85fr)]">
              <div className="relative">
                {isSearching ? (
                  <Loader2 className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground animate-spin" />
                ) : (
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                )}
                <Input
                  placeholder="Search stores, products, or categories..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-14 pl-10 pr-20 text-base"
                  data-testid="input-search-products"
                />
                {isSearching && (
                  <span className="absolute right-3 top-1/2 transform -translate-y-1/2 text-xs text-muted-foreground">
                    Searching...
                  </span>
                )}
              </div>
              <Card className="h-14 rounded-[18px] border border-border/70 bg-card/95 px-4 shadow-sm">
                <div className="flex h-full items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Visible</p>
                    <p className="truncate text-xs text-muted-foreground">Storefront products</p>
                  </div>
                  <p className="text-3xl font-semibold leading-none text-foreground">{activeProductsCount}</p>
                </div>
              </Card>
              <Card className="h-14 rounded-[18px] border border-border/70 bg-card/95 px-4 shadow-sm">
                <div className="flex h-full items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Low Stock</p>
                    <p className="truncate text-xs text-muted-foreground">Five or fewer left</p>
                  </div>
                  <p className="text-3xl font-semibold leading-none text-amber-600 dark:text-amber-300">{lowStockCount}</p>
                </div>
              </Card>
              <Card className="h-14 rounded-[18px] border border-border/70 bg-card/95 px-4 shadow-sm">
                <div className="flex h-full items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Hidden</p>
                    <p className="truncate text-xs text-muted-foreground">Super-admin items</p>
                  </div>
                  <p className="text-3xl font-semibold leading-none text-foreground">{hiddenProductsCount}</p>
                </div>
              </Card>
            </div>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : isSearching ? (
            <div className="flex justify-center items-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          ) : (
            <div className="space-y-6">
              {groupedProducts.length > 0 && (
                <section className="space-y-4">
                  <div className="rounded-[22px] border border-border/70 bg-card/90 p-4 shadow-sm">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="text-xl font-semibold text-foreground">Stores</h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Select a store to reveal all products under it.
                        </p>
                      </div>
                      <Badge variant="secondary">{groupedProducts.length} store{groupedProducts.length === 1 ? "" : "s"}</Badge>
                    </div>
                    <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                      {groupedProducts.map((group) => {
                        const isSelected = selectedStoreGroup?.storeKey === group.storeKey;
                        const visibleCount = group.items.filter((item) => item.isActive).length;
                        const lowStockItems = group.items.filter((item) => Number(item.stock || 0) <= 5).length;
                        return (
                          <button
                            key={group.storeKey}
                            type="button"
                            onClick={() => setSelectedStoreKey(group.storeKey)}
                            className={`rounded-[20px] border p-4 text-left shadow-sm transition-all ${
                              isSelected
                                ? "border-primary bg-primary/5 ring-1 ring-primary/20"
                                : "border-border/70 bg-card/85 hover:border-primary/35 hover:bg-card"
                            }`}
                            data-testid={`button-store-group-${group.storeKey}`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <Store className="h-4 w-4 text-primary" />
                                  <h3 className="truncate text-lg font-semibold text-foreground">{group.storeName}</h3>
                                </div>
                                <p className="mt-1 text-sm text-muted-foreground">
                                  {group.hasLinkedStore ? "Store-linked products" : "Products awaiting store mapping"}
                                </p>
                              </div>
                              {!group.hasLinkedStore && (
                                <Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-300">
                                  Needs link
                                </Badge>
                              )}
                            </div>
                            <div className="mt-4 grid grid-cols-3 gap-2">
                              <div className="rounded-[14px] border border-border/60 bg-background/60 px-3 py-2">
                                <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Products</p>
                                <p className="mt-1 text-lg font-semibold text-foreground">{group.items.length}</p>
                              </div>
                              <div className="rounded-[14px] border border-border/60 bg-background/60 px-3 py-2">
                                <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Visible</p>
                                <p className="mt-1 text-lg font-semibold text-foreground">{visibleCount}</p>
                              </div>
                              <div className="rounded-[14px] border border-border/60 bg-background/60 px-3 py-2">
                                <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Low</p>
                                <p className="mt-1 text-lg font-semibold text-foreground">{lowStockItems}</p>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}

              {selectedStoreGroup && (
                <section key={selectedStoreGroup.storeKey} className="space-y-4">
                  <div className="rounded-[22px] border border-border/70 bg-card/90 p-4 shadow-sm">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Store className="h-4 w-4 text-primary" />
                          <h2 className="truncate text-xl font-semibold text-foreground">{selectedStoreGroup.storeName}</h2>
                          {!selectedStoreGroup.hasLinkedStore && (
                            <Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-300">
                              Needs store link
                            </Badge>
                          )}
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">
                          All products for the selected store are shown below.
                        </p>
                      </div>
                      <Badge variant="secondary">
                        {selectedStoreGroup.items.length} product{selectedStoreGroup.items.length === 1 ? "" : "s"}
                      </Badge>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                    {selectedStoreGroup.items.map((product) => (
                      <Card
                        key={product.id}
                        className="group overflow-hidden rounded-[22px] border border-border/70 bg-card/95 shadow-[0_16px_30px_-30px_rgba(0,0,0,0.5)] transition-all duration-300 hover:-translate-y-1 hover:border-primary/35 hover:shadow-[0_22px_38px_-30px_rgba(16,185,129,0.16)]"
                        data-testid={`card-product-${product.id}`}
                      >
                        <div
                          className="relative aspect-[16/9] cursor-pointer overflow-hidden bg-muted/30"
                          role="button"
                          tabIndex={0}
                          aria-label={`Preview ${product.name}`}
                          onClick={() => setPreviewProduct(product)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setPreviewProduct(product);
                            }
                          }}
                        >
                          <img
                            src={product.images[0] || "/placeholder.jpg"}
                            alt={product.name}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                            data-testid={`img-product-${product.id}`}
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/20 to-transparent" />
                          <div className="absolute left-3 top-3 flex items-center gap-2">
                            <Badge
                              className={product.isActive ? "border-0 bg-emerald-600 px-2 py-0.5 text-[10px] text-white shadow-sm hover:bg-emerald-600" : "border-0 bg-zinc-700 px-2 py-0.5 text-[10px] text-zinc-100 hover:bg-zinc-700"}
                              variant="secondary"
                              data-testid={`badge-status-${product.id}`}
                            >
                              {product.isActive ? "Active" : "Deactivated"}
                            </Badge>
                          </div>
                          <div className="absolute inset-x-0 bottom-0 p-3">
                            <div className="rounded-[16px] border border-white/10 bg-background/82 p-3 backdrop-blur-md">
                              <p className="text-[10px] uppercase tracking-[0.2em] text-foreground/55">Product Overview</p>
                              <h3
                                className="mt-1 line-clamp-2 min-h-[1.8rem] text-base font-semibold leading-tight text-foreground"
                                data-testid={`text-product-name-${product.id}`}
                              >
                                {product.name}
                              </h3>
                              <p className="mt-1 text-xs text-foreground/65">
                                {product.categoryName || product.category || "Uncategorized"}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-3 p-3.5">
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="rounded-[16px] border border-border/70 bg-background/50 p-3">
                              <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Current Price</p>
                              <p className="mt-2 text-xl font-bold tracking-tight text-primary" data-testid={`text-price-${product.id}`}>
                                {formatPrice(parseFloat(product.price))}
                              </p>
                              <p className="mt-1 text-xs text-muted-foreground">Marketplace selling price</p>
                            </div>
                            <div className="rounded-[16px] border border-border/70 bg-background/50 p-3">
                              <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Inventory</p>
                              <p className="mt-2 text-xl font-semibold text-foreground" data-testid={`text-stock-${product.id}`}>
                                {product.stock}
                              </p>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {product.stock <= 0 ? "Out of stock" : product.stock <= 5 ? "Running low" : "Healthy stock"}
                              </p>
                            </div>
                          </div>

                          <div className="rounded-[18px] border border-border/70 bg-muted/10 p-3">
                            <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Store Context</p>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                              <div className="rounded-[14px] border border-border/60 bg-background/40 p-3">
                                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                                  <Layers3 className="h-3 w-3" />
                                  Store Group
                                </div>
                                <p className="mt-1.5 line-clamp-2 text-sm font-medium text-foreground">
                                  {selectedStoreGroup.storeName}
                                </p>
                              </div>
                              <div className="rounded-[14px] border border-border/60 bg-background/40 p-3">
                                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                                  <Store className="h-3 w-3" />
                                  Store Link
                                </div>
                                <p className="mt-1.5 line-clamp-2 text-sm font-medium text-foreground" data-testid={`badge-category-${product.id}`}>
                                  {selectedStoreGroup.hasLinkedStore ? "Mapped to active store record" : "Missing mapped store record"}
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="rounded-[18px] border border-border/70 bg-muted/10 p-3">
                            <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Category</p>
                            <p className="mt-2 text-sm font-medium text-foreground">
                              {product.categoryName || product.category || "Uncategorized"}
                            </p>
                          </div>

                          <div className="flex items-center justify-between rounded-[14px] border border-border/70 bg-muted/15 px-3 py-2.5 text-sm">
                            <div className="flex items-center gap-2 text-muted-foreground">
                              <Boxes className="h-3.5 w-3.5" />
                              Visibility
                            </div>
                            <span className="font-semibold text-foreground">
                              {product.isActive ? "Visible on storefront" : "Hidden by Super Admin"}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-2.5">
                            <div className="text-xs text-muted-foreground">
                              Product ID: <span className="font-medium text-foreground/80">{product.id.slice(0, 8)}</span>
                            </div>
                            <div className="flex items-center justify-end gap-0.5">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setMovingProduct(product)}
                                data-testid={`button-move-${product.id}`}
                                title="Move product to another store"
                              >
                                <ArrowRightLeft className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setPreviewProduct(product)}
                                data-testid={`button-view-${product.id}`}
                                title="View product"
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => navigate(`/admin/products/${product.id}/edit`)}
                                data-testid={`button-edit-${product.id}`}
                                title="Edit product"
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => {
                                  const params = new URLSearchParams({
                                    userId: product.sellerId,
                                    productId: product.id,
                                    productName: product.name,
                                    productImage: product.images?.[0] || "",
                                    productLink: `/product/${product.id}`,
                                  });
                                  navigate(`/admin/messages?${params.toString()}`);
                                }}
                                data-testid={`button-message-seller-${product.id}`}
                                title="Message seller about this product"
                              >
                                <MessageCircle className="h-4 w-4" />
                              </Button>
                              <HideProductDialog product={product} />
                            </div>
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                </section>
              )}

              {filteredProducts.length === 0 && !isSearching && (
                <div className="text-center py-12 col-span-full">
                  <Package className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground" data-testid="text-no-products">
                    {debouncedSearchQuery ? "No products found matching your search" : "No products available"}
                  </p>
                </div>
              )}
              <ProductPreviewDialog
                product={previewProduct}
                storeName={previewProduct ? resolveStoreMeta(previewProduct).storeName : ""}
                isFeatured={Boolean(previewProduct?.dynamicFields?.adminHomepageFeatured)}
                isUpdatingFeatured={homepageFeatureMutation.isPending}
                onToggleFeatured={() => { if (previewProduct) homepageFeatureMutation.mutate(previewProduct); }}
                onOpenChange={(open) => { if (!open) setPreviewProduct(null); }}
                canMove={Boolean(previewProduct && stores.some((store) =>
                  store.id !== previewProduct.storeId &&
                  store.primarySellerId !== previewProduct.sellerId &&
                  Boolean(store.primarySellerId) &&
                  store.isActive !== false &&
                  store.isApproved !== false))}
                onMove={() => {
                  if (!previewProduct) return;
                  setMovingProduct(previewProduct);
                  setPreviewProduct(null);
                }}
                onEdit={() => {
                  if (!previewProduct) return;
                  const productId = previewProduct.id;
                  setPreviewProduct(null);
                  navigate(`/admin/products/${productId}/edit`);
                }}
                formatPrice={formatPrice}
              />
              <MoveProductDialog
                product={movingProduct}
                stores={stores}
                open={Boolean(movingProduct)}
                onOpenChange={(open) => { if (!open) setMovingProduct(null); }}
              />
            </div>
          )}
      </div>
    </DashboardLayout>
  );
}
