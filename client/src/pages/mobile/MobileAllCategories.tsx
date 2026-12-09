import { goBack } from "@/lib/navigation";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { fashionCardVars } from "@/components/mobile/FashionProductCard";
import { buildMarketplaceCategoryCollections } from "@/lib/marketplaceCategoryGroups";
import { productMatchesCategory } from "@/lib/categoryUtils";

const F = '-apple-system,"SF Pro Text","SF Pro",system-ui,sans-serif';
const TEAL = "#009688";

interface Category {
  id: string;
  name: string;
  slug?: string;
  image?: string | null;
  isActive: boolean;
  displayOrder?: number | null;
  storeTypes?: string[] | null;
}

interface ProductCategoryShape {
  category?: string | null;
  categoryName?: string | null;
  categoryId?: string | null;
}

function isFoodCategory(category: Category): boolean {
  return Array.isArray(category.storeTypes) &&
    category.storeTypes.some((type) => type === "food_beverages" || type === "restaurant");
}

const TABS = [
  { key: "all", label: "All" },
  { key: "fashion", label: "Fashion" },
  { key: "beauty", label: "Beauty" },
] as const;

const CSS = `
.kmc-scroll{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none}
.kmc-scroll::-webkit-scrollbar{display:none}
.kmc-pill{flex:none;height:36px;padding:0 14px;border-radius:18px;border:1px solid var(--mo);background:var(--ms);color:var(--mt);font:600 13px ${F};cursor:pointer;white-space:nowrap;-webkit-tap-highlight-color:transparent}
.kmc-pill[aria-pressed="true"]{background:var(--mt);color:var(--mb);border-color:var(--mt)}
.kmc-tap{transition:transform .15s ease;-webkit-tap-highlight-color:transparent}
.kmc-tap:active{transform:scale(.98)}
.kmc-tap:focus-visible,.kmc-pill:focus-visible{outline:2px solid ${TEAL};outline-offset:2px}
@media (prefers-reduced-motion: reduce){.kmc-tap{transition:none}}
`;

function useIsDark() {
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => {
    const observer = new MutationObserver(() => setIsDark(document.documentElement.classList.contains("dark")));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return isDark;
}

export default function MobileAllCategories() {
  const [, navigate] = useLocation();
  const isDark = useIsDark();
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("all");

  const {
    data: categories = [],
    isLoading: categoriesLoading,
    isError: categoriesError,
  } = useQuery<Category[]>({
    queryKey: ["/api/categories", "all-categories-page"],
    queryFn: async () => {
      const response = await fetch("/api/categories");
      if (!response.ok) throw new Error("Could not load product categories");
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error("Product categories response was invalid");
      return data
        .filter((category: Category) => category.isActive !== false && !isFoodCategory(category))
        .sort((a: Category, b: Category) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));
    },
    staleTime: 60_000,
  });

  const {
    data: products = [],
    isLoading: productsLoading,
    isError: productsError,
  } = useQuery<ProductCategoryShape[]>({
    queryKey: ["/api/products", "active", "all-categories-page"],
    queryFn: async () => {
      const response = await fetch("/api/products?isActive=true");
      if (!response.ok) throw new Error("Could not load products for category availability");
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error("Products response was invalid");
      return data;
    },
    staleTime: 60_000,
  });

  const collections = useMemo(
    () => buildMarketplaceCategoryCollections(
      categories,
      (category) => products.filter((product) => productMatchesCategory(product, category)).length,
    ),
    [categories, products],
  );
  const tabs = TABS
    .map((item) => ({
      ...item,
      count: item.key === "all"
        ? collections.length
        : collections.filter((collection) => item.key === "fashion" ? collection.isFashion : collection.isBeauty).length,
    }))
    .filter((item) => item.key === "all" || item.count > 0);

  const query = search.trim().toLowerCase();
  const visibleCollections = collections.filter((collection) => {
    const matchesTab = tab === "all" ||
      (tab === "fashion" ? collection.isFashion : collection.isBeauty);
    const searchable = `${collection.name} ${collection.categories.map((category) => category.name).join(" ")}`.toLowerCase();
    return matchesTab && (!query || searchable.includes(query));
  });

  const openCollection = (collection: (typeof collections)[number]) => {
    if (collection.isMajor) {
      navigate(`/products?categoryGroup=${encodeURIComponent(collection.slug)}`);
      return;
    }
    navigate(`/products?category=${encodeURIComponent(collection.categories[0].id)}`);
  };

  const loading = categoriesLoading || productsLoading;
  const hasError = categoriesError || productsError;

  return (
    <div style={{ ...fashionCardVars(isDark), minHeight: "100dvh", background: "var(--mb)", color: "var(--mt)", fontFamily: F, paddingBottom: "calc(96px + env(safe-area-inset-bottom, 0px))" } as CSSProperties}>
      <style>{CSS}</style>
      <div style={{ position: "sticky", top: 0, zIndex: 10, background: "var(--ms)", borderBottom: "1px solid var(--mo)", paddingTop: "max(14px, env(safe-area-inset-top, 0px))" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 16px 10px" }}>
          <button type="button" aria-label="Back" onClick={() => goBack("/")}
            style={{ width: 40, height: 40, borderRadius: 20, border: "none", background: "var(--msh)", color: "var(--mt)", display: "grid", placeItems: "center", cursor: "pointer", flex: "none" }}>
            <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
          </button>
          <h1 style={{ flex: 1, margin: 0, fontSize: 17, fontWeight: 700 }}>Categories</h1>
        </div>
        <div style={{ padding: "0 16px 10px" }}>
          <div style={{ position: "relative" }}>
            <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="var(--mm)" strokeWidth={2.2} aria-hidden="true" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search categories"
              placeholder="Search major categories"
              style={{ width: "100%", height: 40, borderRadius: 12, border: "none", background: "var(--msh)", paddingLeft: 36, paddingRight: 12, fontSize: 14, color: "var(--mt)", fontFamily: F, outline: "none", boxSizing: "border-box" }} />
          </div>
        </div>
        {tabs.length > 1 && (
          <div className="kmc-scroll" style={{ padding: "0 16px 12px" }}>
            {tabs.map((item) => (
              <button key={item.key} type="button" className="kmc-pill" aria-pressed={tab === item.key} onClick={() => setTab(item.key)}>
                {item.label} · {item.count}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 12, padding: "18px 16px 0" }}>
          {Array.from({ length: 6 }).map((_, index) => <div key={index} style={{ aspectRatio: "4 / 3", borderRadius: 16, background: "var(--msh)" }} />)}
        </div>
      ) : hasError ? (
        <div role="alert" style={{ textAlign: "center", padding: "48px 24px", color: "var(--mm)" }}>
          <p style={{ fontSize: 15, fontWeight: 700, color: "var(--mt)", margin: "0 0 4px" }}>Categories are temporarily unavailable</p>
          <p style={{ fontSize: 13, margin: 0 }}>Please try again in a moment.</p>
        </div>
      ) : visibleCollections.length > 0 ? (
        <section aria-label={query ? "Matching categories" : "Major categories"} style={{ padding: "16px" }}>
          {query && <h2 style={{ fontSize: 14, fontWeight: 700, margin: "0 0 12px" }}>{visibleCollections.length} {visibleCollections.length === 1 ? "match" : "matches"}</h2>}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 12 }}>
            {visibleCollections.map((collection) => {
              const details = [
                collection.categoryCount > 1 ? `${collection.categoryCount} categories` : "Shop collection",
                collection.productCount > 0 ? `${collection.productCount} ${collection.productCount === 1 ? "item" : "items"}` : null,
              ].filter(Boolean).join(" · ");

              return (
                <button key={collection.key} type="button" className="kmc-tap" onClick={() => openCollection(collection)}
                  aria-label={`${collection.name}, ${details}`}
                  style={{ position: "relative", aspectRatio: "4 / 3", overflow: "hidden", border: "1px solid var(--mo)", borderRadius: 16, padding: 0, background: "var(--msh)", color: "#fff", cursor: "pointer", textAlign: "left" }}>
                  <img src={collection.image} alt="" loading="lazy"
                    onError={(event) => { event.currentTarget.style.display = "none"; }}
                    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
                  <span aria-hidden="true" style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg,rgba(0,0,0,.02) 22%,rgba(0,0,0,.78))" }} />
                  <span style={{ position: "absolute", left: 12, right: 12, bottom: 11 }}>
                    <span style={{ display: "block", fontSize: 14, fontWeight: 800, lineHeight: 1.15 }}>{collection.name}</span>
                    <span style={{ display: "block", fontSize: 11, marginTop: 4, opacity: 0.9 }}>{details}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : (
        <div style={{ textAlign: "center", padding: "48px 24px", color: "var(--mm)" }}>
          <p style={{ fontSize: 16, fontWeight: 700, color: "var(--mt)", margin: "0 0 4px" }}>
            {query ? `No categories match “${search.trim()}”` : "No categories available"}
          </p>
          <p style={{ fontSize: 13, margin: 0 }}>{query ? "Try a broader search." : "Check back soon for new collections."}</p>
        </div>
      )}
    </div>
  );
}
