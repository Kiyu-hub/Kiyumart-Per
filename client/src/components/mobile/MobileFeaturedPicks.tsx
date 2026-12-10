import type { CSSProperties } from "react";
import { useMemo } from "react";
import { useMutation, useQueries, useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { FashionProductCard, FashionProductSkeleton, FASHION_CARD_CSS, fashionCardVars } from "@/components/mobile/FashionProductCard";
import { useToast } from "@/hooks/use-toast";
import { useIsDark } from "@/lib/theme";
import { fetchSameOriginJson, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { isFoodVendorStore } from "@/lib/foodVendors";

type RecommendedProduct = {
  id: string;
  name: string;
  sellerId?: string | null;
  storeId?: string | null;
  [key: string]: unknown;
};

type WishlistEntry = { productId: string };
type Store = {
  id?: string;
  name?: string;
  businessType?: string | null;
  merchantCategory?: string | null;
  storeType?: string | null;
};

export function MobileFeaturedPicks() {
  const [location, navigate] = useLocation();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const isDark = useIsDark();

  const {
    data: products = [],
    isLoading,
    isError,
    refetch,
  } = useQuery<RecommendedProduct[]>({
    queryKey: ["/api/homepage/featured-products"],
    queryFn: () => fetchSameOriginJson<RecommendedProduct[]>("/api/homepage/featured-products"),
    staleTime: 5 * 60_000,
  });

  const sellerIds = useMemo(
    () => Array.from(new Set(products.map((product) => product.sellerId).filter((id): id is string => Boolean(id)))),
    [products],
  );
  const storeQueries = useQueries({
    queries: sellerIds.map((sellerId) => ({
      queryKey: ["/api/stores/by-seller", sellerId],
      staleTime: 5 * 60_000,
      retry: false,
      queryFn: () => fetchSameOriginJson<Store>(`/api/stores/by-seller/${encodeURIComponent(sellerId)}`),
    })),
  });
  const stores = storeQueries.flatMap((query) => query.data ? [query.data] : []);
  const storeNameBySellerId = new Map(
    sellerIds.flatMap((sellerId, index) => {
      const storeName = storeQueries[index]?.data?.name;
      return storeName ? [[sellerId, storeName] as const] : [];
    }),
  );
  const foodStoreIds = new Set(
    stores.filter(isFoodVendorStore).map((store) => String(store.id || "")),
  );
  const regularProducts = products.filter(
    (product) => !foodStoreIds.has(String(product.storeId || "")),
  );

  const wishlistQuery = useQuery<WishlistEntry[]>({
    queryKey: ["/api/wishlist"],
    enabled: isAuthenticated && !authLoading,
    queryFn: () => fetchSameOriginJson<WishlistEntry[]>("/api/wishlist", { cache: "no-store" }),
    staleTime: 0,
  });
  const wishlist = wishlistQuery.data ?? [];
  const wishlistMutation = useMutation({
    mutationFn: async ({ productId, remove }: { productId: string; remove: boolean }) => {
      if (remove) {
        return fetchSameOriginJson(`/api/wishlist/${encodeURIComponent(productId)}`, { method: "DELETE" });
      }
      return fetchSameOriginJson("/api/wishlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId }),
      });
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/wishlist"] });
      toast({
        title: variables.remove ? "Removed from wishlist" : "Added to wishlist",
        description: variables.remove ? "Product has been removed from your wishlist" : "Product has been added to your wishlist",
      });
    },
    onError: (error: Error) => {
      const message = String(error?.message || "").trim();
      toast({
        title: "Couldn't update wishlist",
        description: /401|authentication|login/i.test(message)
          ? "Please log in to use your wishlist."
          : message || "Please try again.",
        variant: "destructive",
      });
    },
  });

  const toggleWishlist = (productId: string) => {
    if (!isAuthenticated) {
      navigate(`/auth?redirect=${encodeURIComponent(location)}`);
      return;
    }
    if (wishlistQuery.isLoading || wishlistMutation.isPending) return;
    wishlistMutation.mutate({
      productId,
      remove: wishlist.some((entry) => entry.productId === productId),
    });
  };

  if (isError) {
    return (
      <section style={{ ...fashionCardVars(isDark), padding: "22px 16px 16px" } as CSSProperties}>
        <h2 style={{ margin: "0 0 8px", fontSize: 19, fontWeight: 700, color: "var(--mt)" }}>Featured picks</h2>
        <p style={{ margin: 0, fontSize: 13, color: "var(--mm)" }}>
          Couldn't load products.{" "}
          <button type="button" onClick={() => void refetch()} style={{ border: 0, padding: 0, background: "none", color: "#009688", font: "inherit", cursor: "pointer" }}>
            Try again
          </button>
        </p>
      </section>
    );
  }

  if (!isLoading && regularProducts.length === 0) return null;

  return (
    <section style={{ ...fashionCardVars(isDark), paddingBottom: 16 } as CSSProperties}>
      <style>{`${FASHION_CARD_CSS}
        .kmf-recommendation-rail{display:flex;gap:12px;overflow-x:auto;scrollbar-width:none;-ms-overflow-style:none;-webkit-overflow-scrolling:touch;padding:0 16px 4px}
        .kmf-recommendation-rail::-webkit-scrollbar{display:none}
      `}</style>
      <div style={{ padding: "22px 16px 8px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700, color: "var(--mt)", letterSpacing: -0.3 }}>Featured picks</h2>
        {!isLoading && (
          <button
            type="button"
            onClick={() => navigate("/products?section=featured")}
            style={{ border: 0, padding: "4px 0", background: "none", color: "#009688", fontSize: 13, fontWeight: 600, cursor: "pointer" }}
          >
            See all
          </button>
        )}
      </div>
      <div className="kmf-recommendation-rail">
        {isLoading
          ? [0, 1, 2].map((item) => (
              <div key={item} style={{ flex: "none", width: 152 }}>
                <FashionProductSkeleton />
              </div>
            ))
          : regularProducts.map((product) => (
              <div key={product.id} style={{ flex: "none", width: 152 }}>
                <FashionProductCard
                  product={product}
                  storeName={storeNameBySellerId.get(String(product.sellerId || ""))}
                  isWishlisted={wishlist.some((entry) => entry.productId === product.id)}
                  onToggleWishlist={toggleWishlist}
                  onClick={() => navigate(`/product/${product.id}`)}
                  imageFit="contain"
                />
              </div>
            ))}
      </div>
    </section>
  );
}
