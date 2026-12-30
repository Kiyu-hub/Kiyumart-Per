import { goBack } from "@/lib/navigation";
import BuyerProtectionNote from "@/components/BuyerProtectionNote";
import WholesaleQuoteAction from "@/components/WholesaleQuoteAction";
import { useState, useEffect, useRef } from "react";
import { useRoute, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { fetchSameOriginJson, fetchSameOrigin, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { getCurrentSellingPrice, getOriginalDisplayPrice } from "@/lib/pricing";
import Product3DViewer, { canShow3DViewer } from "@/components/Product3DViewer";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { getStoreTypeProductFields, STORE_TYPES, type StoreType } from "@shared/storeTypes";
import MeasurementGuideView, { isMeasurementGuide } from "@/components/MeasurementGuideView";
import { swatchFor } from "@/lib/listing";
import CleanVideoPlayer from "@/components/CleanVideoPlayer";
import { createPortal } from "react-dom";
import { resolveWearerGender, measurementPicture, suggestMeasureMode, MEASUREMENT_GUIDES, type MeasurementGuideId } from "@/lib/measurementGuides";
import { getPreOrderDeliveryEstimate, isPreOrderProduct } from "@shared/productAvailability";

const F = '-apple-system,"SF Pro Text","SF Pro",system-ui,sans-serif';

interface Product {
  id: string;
  name: string;
  description?: string;
  price: string;
  costPrice?: string;
  discount?: number;
  wholesaleEnabled?: boolean;
  wholesaleMinQuantity?: number;
  sellerId: string;
  storeId?: string | null;
  images: string[];
  video?: string;
  ratings: string;
  totalRatings: number;
  stock: number;
  deliveryDuration?: string;
  dynamicFields?: Record<string, unknown>;
  isActive: boolean;
  category?: string | null;
  categoryName?: string | null;
}

interface ProductVariant {
  id: string;
  productId: string;
  color: string | null;
  size: string | null;
  sku: string | null;
  images?: string[] | null;
  image: string | null;
  stock: number;
  priceAdjustment: string;
}

interface ProductReview {
  id: string;
  rating: number;
  comment?: string | null;
  userName?: string | null;
  profileImage?: string | null;
}

function MobileProductReviews({
  reviews,
  isLoading,
  isError,
  paper,
  ink,
  subtle,
  edge,
}: {
  reviews: ProductReview[];
  isLoading: boolean;
  isError: boolean;
  paper: string;
  ink: string;
  subtle: string;
  edge: string;
}) {
  return (
    <section
      data-testid="pdp-reviews"
      aria-label="Customer reviews"
      style={{ margin: "10px 12px 0", background: paper, borderRadius: 12, padding: 14, border: `1px solid ${edge}` }}
    >
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginBottom: 8 }}>
        <strong style={{ fontSize: 14, color: ink }}>Customer reviews</strong>
        {!isLoading && !isError && (
          <span style={{ fontSize: 12, color: subtle }}>
            {reviews.length} {reviews.length === 1 ? "review" : "reviews"}
          </span>
        )}
      </div>
      {isLoading ? (
        <p style={{ margin: 0, fontSize: 13, color: subtle }}>Loading reviews…</p>
      ) : isError ? (
        <p style={{ margin: 0, fontSize: 13, color: subtle }}>Reviews are unavailable right now.</p>
      ) : reviews.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: subtle }}>No reviews yet.</p>
      ) : (
        <div
          data-testid="pdp-review-list"
          style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 6, scrollSnapType: "x mandatory", WebkitOverflowScrolling: "touch" }}
        >
          {reviews.map((review) => (
            <article
              key={review.id}
              data-testid={`pdp-review-${review.id}`}
              style={{ boxSizing: "border-box", flex: "0 0 min(82vw, 320px)", minWidth: 0, padding: 12, border: `1px solid ${edge}`, borderRadius: 10, scrollSnapAlign: "start" }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                <div style={{ position: "relative", width: 38, height: 38, flex: "0 0 38px", overflow: "hidden", borderRadius: "50%", background: edge, display: "grid", placeItems: "center", color: ink, fontWeight: 700, fontSize: 13 }}>
                  <span>{(review.userName || "Customer").trim().charAt(0).toUpperCase()}</span>
                  {review.profileImage && (
                    <img
                      src={review.profileImage}
                      alt=""
                      onError={(event) => { event.currentTarget.style.display = "none"; }}
                      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  )}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <strong style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 13, color: ink }}>
                    {review.userName || "Customer"}
                  </strong>
                  <span aria-label={`${review.rating} out of 5 stars`} style={{ color: "#D99A00", letterSpacing: 1 }}>
                    {Array.from({ length: 5 }, (_, index) => (
                      <span key={index}>{index < Math.round(review.rating) ? "★" : "☆"}</span>
                    ))}
                  </span>
                </div>
              </div>
              {review.comment && (
                <p style={{ margin: "10px 0 0", fontSize: 13, lineHeight: 1.5, color: subtle, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                  {review.comment}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}


// Seller-entered product facts for the details list. Uses the labels the seller
// saw on the product form; internal flags (homepage picks, demo tags) are hidden.
const HIDDEN_DYNAMIC_KEYS = new Set(["storeType", "storeSpecific", "measurementGuide", "sizeGuide", "variantSummary", "devSeed", "homepageFeatured", "homepageNewArrival", "adminHomepageFeatured", "adminHomepageFeaturedAt", "archived", "modifiers", "variantOptions", "availabilityType", "preOrderDeliveryTime"]);
const humanizeKey = (k: string) => k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").replace(/^./, c => c.toUpperCase());
const formatSpecValue = (v: unknown): string => {
  if (v == null) return "";
  if (Array.isArray(v)) return v.map(x => String(x ?? "").trim()).filter(Boolean).join(", ");
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "object") return "";
  return String(v).trim();
};
function buildProductSpecs(product: { dynamicFields?: Record<string, unknown>; deliveryDuration?: string; categoryName?: string | null }): { label: string; value: string }[] {
  const df = (product.dynamicFields || {}) as Record<string, unknown>;
  const rows: { label: string; value: string }[] = [];
  const storeType = typeof df.storeType === "string" && (STORE_TYPES as readonly string[]).includes(df.storeType) ? (df.storeType as StoreType) : null;
  const specific = (df.storeSpecific && typeof df.storeSpecific === "object" ? df.storeSpecific : {}) as Record<string, unknown>;
  const known = storeType ? getStoreTypeProductFields(storeType) : [];
  const used = new Set<string>();
  for (const f of known) {
    const value = formatSpecValue(specific[f.name]);
    if (value && f.name !== "sku") rows.push({ label: f.label, value });
    used.add(f.name);
  }
  for (const [k, v] of Object.entries(specific)) {
    if (used.has(k) || k === "sku") continue;
    const value = formatSpecValue(v);
    if (value) rows.push({ label: humanizeKey(k), value });
  }
  for (const [k, v] of Object.entries(df)) {
    if (HIDDEN_DYNAMIC_KEYS.has(k)) continue;
    const value = formatSpecValue(v);
    if (value) rows.push({ label: humanizeKey(k), value });
  }
  if (product.categoryName) rows.push({ label: "Category", value: product.categoryName });
  if (product.deliveryDuration) rows.push({ label: "Delivery", value: product.deliveryDuration });
  return rows;
}

// Sizes always run smallest → largest: letter sizes in clothing order, then
// numbers (shoe/dress sizes), then ages/months; unknown labels keep their order.
const LETTER_SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "XXXL", "3XL", "4XL", "5XL", "FREE SIZE", "ONE SIZE"];
const sizeRank = (label: string): [number, number] => {
  const t = label.trim().toUpperCase();
  const letter = LETTER_SIZE_ORDER.indexOf(t);
  if (letter >= 0) return [0, letter];
  const num = parseFloat(t.replace(/[^0-9.]/g, ""));
  if (Number.isFinite(num)) return [t.includes("M") && /\d\s*-\s*\d/.test(t) ? 1 : t.includes("Y") ? 2 : 1, num];
  return [3, 0];
};
const sortSizes = (sizes: string[]) =>
  sizes.map((s, i) => ({ s, i, r: sizeRank(s) }))
    .sort((a, b) => a.r[0] - b.r[0] || a.r[1] - b.r[1] || a.i - b.i)
    .map((x) => x.s);

interface WishlistItem { id: string; userId: string; productId: string; createdAt: string; }

const VARIANT_COLOR_PRESETS: Record<string, string> = {
  red: "#dc2626", blue: "#2563eb", green: "#16a34a", yellow: "#eab308",
  orange: "#f97316", pink: "#ec4899", purple: "#9333ea", black: "#111827",
  white: "#f8fafc", brown: "#92400e", grey: "#6b7280", gray: "#6b7280",
  maroon: "#7f1d1d", nude: "#d6a77a", gold: "#ca8a04", silver: "#94a3b8",
  cream: "#f5f5dc", beige: "#d6c3a5",
};

// Seller-entered colour name → swatch. Hex values are used as-is; names are
// looked up in the shared palette (lib/listing) so "Burgundy", "Navy" etc. show
// their real colour. Unknown names get a neutral swatch, never the brand teal.
const resolveColorSwatch = (value?: string | null) => {
  const raw = String(value || "").trim();
  if (!raw) return "#c9c5be";
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw)) return raw;
  const shared = swatchFor(raw.replace(/[,/]+/g, " "));
  if (shared !== "#c9c5be") return shared;
  const token = raw.split(/[,\s/]+/).find(Boolean)?.toLowerCase() || "";
  return VARIANT_COLOR_PRESETS[token] || "#c9c5be";
};

const splitSizes = (v?: string | null) =>
  String(v || "").split(",").map(s => s.trim()).filter(Boolean);

// Size guides entered with the desktop seller form (dynamicFields.sizeGuide:
// bodyRows / productRows). Phones show them too, so a guide is never lost just
// because the product was listed on a computer.
type LegacyGuideRow = Record<string, string>;
const LEGACY_GARMENT_FIELDS: Array<[string, string]> = [["length", "Length"], ["bust", "Bust / chest"], ["waist", "Waist"], ["hips", "Hips"], ["shoulder", "Shoulder"], ["sleeve", "Sleeve"]];
const LEGACY_BODY_FIELDS: Array<[string, string]> = [["uk", "UK size"], ["bust", "Bust / chest"], ["waist", "Waist"], ["hips", "Hips"], ["height", "Height"]];
const legacyRows = (rows: unknown, fields: Array<[string, string]>): LegacyGuideRow[] =>
  (Array.isArray(rows) ? rows : [])
    .filter((r: any) => r && typeof r === "object" && fields.some(([k]) => String(r[k] ?? "").trim()))
    .map((r: any) => ({ ...r, labelSize: String(r.labelSize ?? r.size ?? "").trim() }));
function readLegacySizeGuide(raw: any) {
  const garment = legacyRows(raw?.productRows, LEGACY_GARMENT_FIELDS);
  const body = legacyRows(raw?.bodyRows, LEGACY_BODY_FIELDS);
  return garment.length || body.length ? { garment, body } : null;
}
// Items not worn on the body (bags, shoes, scarves/hijabs, accessories) show their
// own measuring picture and never the human figure.
const NON_BODY_GUIDES: MeasurementGuideId[] = ["bag", "shoes", "hijab"];
function LegacySizeGuideView({ guide, size, gender, itemGuide, showBody = true, ink, subtle, edge, brand }: { guide: { garment: LegacyGuideRow[]; body: LegacyGuideRow[] }; size?: string; gender?: "men" | "women" | null; itemGuide?: MeasurementGuideId | null; showBody?: boolean; ink: string; subtle: string; edge: string; brand: string }) {
  const section = (title: string, rows: LegacyGuideRow[], fields: Array<[string, string]>) => {
    if (!rows.length) return null;
    const picked = size ? rows.filter(r => r.labelSize.toLowerCase() === size.toLowerCase()) : [];
    const shown = picked.length ? picked : rows;
    const cols = fields.filter(([k]) => shown.some(r => String(r[k] ?? "").trim()));
    return (
      <div style={{ marginTop: 20 }}>
        <strong style={{ fontSize: 13, color: ink }}>{title}</strong>
        <div style={{ overflowX: "auto", marginTop: 8 }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, color: ink }}>
            <thead><tr>
              <th style={{ textAlign: "left", padding: "8px 6px", borderBottom: `1px solid ${edge}`, color: subtle, fontWeight: 600 }}>Size</th>
              {cols.map(([k, label]) => <th key={k} style={{ textAlign: "left", padding: "8px 6px", borderBottom: `1px solid ${edge}`, color: subtle, fontWeight: 600, whiteSpace: "nowrap" }}>{label}</th>)}
            </tr></thead>
            <tbody>{shown.map((r, i) => (
              <tr key={`${r.labelSize}-${i}`}>
                <td style={{ padding: "9px 6px", borderBottom: `1px solid ${edge}`, fontWeight: 800, color: brand }}>{r.labelSize || "—"}</td>
                {cols.map(([k]) => <td key={k} style={{ padding: "9px 6px", borderBottom: `1px solid ${edge}`, whiteSpace: "nowrap" }}>{String(r[k] ?? "").trim() || "—"}</td>)}
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    );
  };
  return (
    <div>
      {section(showBody ? "Garment measurements" : "Measurements", guide.garment, LEGACY_GARMENT_FIELDS)}
      {section("Body measurements", guide.body, LEGACY_BODY_FIELDS)}
      <p style={{ color: subtle, fontSize: 12, lineHeight: 1.6, marginTop: 14 }}>Measured by the seller. Allow 1–2 cm difference.</p>
      {itemGuide && MEASUREMENT_GUIDES[itemGuide] && (
        <div style={{ display: "flex", gap: 16, alignItems: "center", borderTop: `1px solid ${edge}`, paddingTop: 16, marginTop: 14 }}>
          <img src={measurementPicture(itemGuide)} alt={`${MEASUREMENT_GUIDES[itemGuide].label} measurements`} data-testid="legacy-guide-item-picture"
            style={{ width: 120, height: 156, objectFit: "contain", background: "#fff", borderRadius: 12, border: `1px solid ${edge}`, flexShrink: 0, padding: 6 }} />
          <div style={{ flex: 1, minWidth: 0, fontSize: 13, lineHeight: 1.6, color: subtle }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: ink, marginBottom: 4 }}>How it's measured</div>
            {MEASUREMENT_GUIDES[itemGuide].label}
          </div>
        </div>
      )}
      {/* Body figure only for clothing worn on the body: man for men's items, woman for women's. */}
      {showBody && (
      <div style={{ display: "flex", gap: 16, alignItems: "center", borderTop: `1px solid ${edge}`, paddingTop: 16, marginTop: 14 }}>
        <img src={measurementPicture(gender === "men" ? "body-men" : "body-women")} alt={gender === "men" ? "Men's body measurements" : "Women's body measurements"}
          data-testid="legacy-guide-body-figure"
          style={{ width: 96, height: 192, objectFit: "contain", background: "#fff", borderRadius: 12, border: `1px solid ${edge}`, flexShrink: 0, padding: 6 }} />
        <div style={{ flex: 1, minWidth: 0, fontSize: 13, lineHeight: 1.6, color: subtle }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: ink, marginBottom: 4 }}>Measure yourself</div>
          1 {gender === "men" ? "Chest" : "Bust"} · 2 Waist · 3 Hips · 4 Height. Compare with the table to pick your size.
        </div>
      </div>
      )}
    </div>
  );
}

const getVariantImages = (v?: ProductVariant | null) => {
  if (Array.isArray(v?.images) && v.images.length > 0) return v.images.filter(Boolean);
  if (v?.image) return [v.image];
  return [];
};

async function apiJson<T>(method: string, url: string, data?: unknown): Promise<T> {
  return fetchSameOriginJson<T>(url, {
    method,
    headers: data ? { "Content-Type": "application/json" } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
}

export default function MobileProductDetails() {
  const [, params] = useRoute("/product/:id");
  const [location, navigate] = useLocation();
  const { user, isAuthenticated, ensureAuthenticated } = useAuth();
  const { toast } = useToast();
  const { formatPrice } = useLanguage();

  const productId = params?.id || "";
  const sourceRef = useRef(new URLSearchParams(location.split("?")[1] || "").get("from") || "");

  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    const read = () => {
      const s = localStorage.getItem("theme");
      setIsDark(s ? s === "dark" : document.documentElement.classList.contains("dark"));
    };
    read();
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  const bg    = isDark ? "#111111" : "#F2F2F7";
  const card  = isDark ? "#1C1C1E" : "#FFFFFF";
  const hdr   = isDark ? "#111111" : "#FFFFFF";
  const bdr   = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)";
  const txt   = isDark ? "#FFFFFF" : "#111111";
  const muted = isDark ? "rgba(235,235,245,0.45)" : "rgba(60,60,67,0.45)";
  const inp   = isDark ? "#2C2C2E" : "#EBEBF0";
  const accent = "#22C55E";

  // ── State ─────────────────────────────────────────────────
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [selectedSizeOption, setSelectedSizeOption] = useState("");
  const [selectedImage, setSelectedImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [showFullDesc, setShowFullDesc] = useState(false);
  const [wishlistOptimistic, setWishlistOptimistic] = useState<boolean | null>(null);
  const [addedToCart, setAddedToCart] = useState(false);
  // Editorial product experience. The original product page remains accessible
  // with ?productView=classic for side-by-side QA and instant rollback.
  const [editorialDetailsOpen, setEditorialDetailsOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);
  const [editorialSizeGuideOpen, setEditorialSizeGuideOpen] = useState(false);
  const [editorialPurchaseOpen, setEditorialPurchaseOpen] = useState(false);
  const editorialTouchStartY = useRef(0);

  const openProductVideo = () => {
    setVideoOpen(true);
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      void document.documentElement.requestFullscreen().catch((error) => {
        console.warn("[product-video] Browser fullscreen unavailable; using the in-page overlay.", error);
      });
    }
  };

  const closeProductVideo = () => {
    setVideoOpen(false);
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch((error) => {
        console.error("[product-video] Could not exit browser fullscreen:", error);
      });
    }
  };

  useEffect(() => {
    if (!videoOpen) return;
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) setVideoOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setVideoOpen(false);
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch((error) => {
          console.error("[product-video] Could not exit browser fullscreen:", error);
        });
      }
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [videoOpen]);


  // touch swipe for carousel
  const touchStartX = useRef(0);

  // ── Queries ───────────────────────────────────────────────
  const { data: product, isLoading } = useQuery<Product>({
    queryKey: ["/api/products", productId],
    queryFn: () => fetchSameOriginJson(`/api/products/${productId}`, { cache: "no-store" }),
    enabled: !!productId,
    refetchOnMount: "always",
    staleTime: 0,
  });

  const { data: variants = [] } = useQuery<ProductVariant[]>({
    queryKey: ["/api/products", productId, "variants"],
    queryFn: async () => {
      const res = await fetchSameOrigin(`/api/products/${productId}/variants`);
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!productId && !!product,
  });

  const { data: wishlist = [] } = useQuery<WishlistItem[]>({
    queryKey: ["/api/wishlist"],
    enabled: isAuthenticated,
  });

  const { data: cartItems = [] } = useQuery<any[]>({
    queryKey: ["/api/cart"],
    enabled: isAuthenticated && !!product,
    queryFn: () => fetchSameOriginJson("/api/cart", { cache: "no-store" }),
    refetchOnMount: "always",
    staleTime: 0,
  });

  const {
    data: reviews = [],
    isLoading: reviewsLoading,
    isError: reviewsError,
  } = useQuery<ProductReview[]>({
    queryKey: ["/api/products", productId, "reviews"],
    queryFn: () => fetchSameOriginJson<ProductReview[]>(`/api/products/${productId}/reviews`),
    enabled: !!productId && !!product,
  });

  const { data: relatedProducts = [] } = useQuery<Product[]>({
    queryKey: ["/api/products", "active", "mobile-related", productId],
    queryFn: async () => {
      const res = await fetchSameOrigin("/api/products?isActive=true&limit=24");
      if (!res.ok) return [];
      return res.json();
    },
    enabled: !!product?.id,
    select: (products) => {
      if (!product) return [];
      const others = products.filter(p => p.id !== product.id);
      const sameCategory = others.filter(p =>
        p.category === product.category || p.categoryName === product.categoryName
      );
      return (sameCategory.length >= 4 ? sameCategory : [...sameCategory, ...others.filter(p => !sameCategory.includes(p))]).slice(0, 8);
    },
  });

  // ── Derived variant state ─────────────────────────────────
  const availableVariants = variants.filter(v => v.stock > 0);

  const colorGroups = Array.from(
    availableVariants.reduce((map, v) => {
      const color = String(v.color || "").trim();
      if (!color) return map;
      const key = color.toLowerCase();
      const cur = map.get(key) || { id: v.id, color, variants: [] as ProductVariant[], images: [] as string[], sizes: [] as string[], stock: 0 };
      cur.variants.push(v);
      cur.images = Array.from(new Set([...cur.images, ...getVariantImages(v)]));
      cur.sizes = Array.from(new Set([...cur.sizes, ...splitSizes(v.size)]));
      cur.stock += Number(v.stock || 0);
      map.set(key, cur);
      return map;
    }, new Map<string, { id: string; color: string; variants: ProductVariant[]; images: string[]; sizes: string[]; stock: number }>())
    .values(),
  );

  const selectedVariantBase = selectedVariantId
    ? variants.find(v => v.id === selectedVariantId) || null
    : availableVariants[0] || null;

  const selectedColorGroup = selectedVariantBase
    ? colorGroups.find(g => g.variants.some(v => v.id === selectedVariantBase.id)) || null
    : colorGroups[0] || null;

  const selectedColor = String(selectedColorGroup?.color || selectedVariantBase?.color || "").trim();

  const sizeOptions = sortSizes(Array.from(new Set(
    (selectedColorGroup?.sizes?.length
      ? selectedColorGroup.sizes
      : variants.filter(v => !selectedColor || String(v.color || "").trim().toLowerCase() === selectedColor.toLowerCase())
          .flatMap(v => splitSizes(v.size))
    ).filter(Boolean)
  )));

  // Deliberate size choice: when a product has more than one size, nothing is
  // preselected — the shopper must pick one before adding to cart. A single
  // size (or a variant with one size) is still chosen automatically.
  const sizeChoiceValid = !!selectedSizeOption && sizeOptions.some(s => s.toLowerCase() === selectedSizeOption.toLowerCase());
  const needsSizeChoice = sizeOptions.length > 1 && !sizeChoiceValid;
  const selectedSize = sizeChoiceValid
    ? selectedSizeOption
    : sizeOptions.length === 1
      ? sizeOptions[0]
      : sizeOptions.length === 0
        ? (splitSizes(selectedVariantBase?.size)[0] || "")
        : "";

  const selectedVariant =
    selectedColorGroup?.variants.find(v => splitSizes(v.size).some(s => s.toLowerCase() === selectedSize.toLowerCase()))
    || selectedVariantBase
    || selectedColorGroup?.variants[0]
    || availableVariants[0]
    || null;

  const availableStock = product
    ? needsSizeChoice
      ? (selectedColorGroup?.stock ?? availableVariants.reduce((sum, v) => sum + Number(v.stock || 0), 0))
      : selectedVariant
      ? selectedVariant.stock
      : selectedColorGroup
        ? selectedColorGroup.stock
        : variants.length > 0
          ? (availableVariants.length > 0 ? availableVariants[0].stock : product.stock)
          : product.stock
    : 0;

  const variantImages = selectedColorGroup?.images?.length
    ? selectedColorGroup.images
    : getVariantImages(selectedVariant);
  const productImages = Array.isArray(product?.images) ? product.images : [];
  const galleryImages = variantImages.length > 0 ? variantImages : productImages;

  // Keep the selected image in range. Switching to a colour with fewer images
  // would otherwise leave the main image on a fallback and no thumbnail active.
  useEffect(() => {
    setSelectedImage((i) => (i >= galleryImages.length ? 0 : i));
  }, [galleryImages.length]);

  // 3D / AR visibility — platform-wide kill switch + food vendor exclusion.
  // Cross-references the actual store record so legacy products without a
  // storeType field can still be correctly identified as food and locked out.
  const _platform3D = usePlatformSettings();
  const { data: _3dStoreCheck } = useQuery<any | null>({
    queryKey: ["/api/stores", (product as any)?.storeId, "3d-check"],
    queryFn: async () => {
      const sid = (product as any)?.storeId;
      if (!sid) return null;
      const r = await fetch(`/api/stores/${sid}`);
      if (!r.ok) return null;
      return r.json();
    },
    enabled: !!(product as any)?.storeId,
    staleTime: 5 * 60_000,
  });
  const _isFoodVendor =
    (product as any)?.storeType === "food_beverages" ||
    (product as any)?.storeType === "restaurant" ||
    _3dStoreCheck?.businessType === "restaurant" ||
    _3dStoreCheck?.businessType === "local_vendor" ||
    _3dStoreCheck?.storeType === "food_beverages" ||
    _3dStoreCheck?.storeType === "restaurant" ||
    _3dStoreCheck?.merchantCategory === "QUICK_EATS";
  const show3DAR = _platform3D.enable3DAR && !_isFoodVendor;

  const cartQuantityForSelection = cartItems.reduce((sum, item) => {
    if (String(item.productId) !== productId) return sum;
    if (selectedVariant?.id) {
      const sv = String(item.variantId || "");
      const sc = String(item.selectedColor || "").toLowerCase();
      const ss = String(item.selectedSize || "").toLowerCase();
      if (sv === selectedVariant.id && (!selectedColor || sc === selectedColor.toLowerCase()) && (!selectedSize || ss === selectedSize.toLowerCase())) {
        return sum + Number(item.quantity || 0);
      }
      return sum;
    }
    return sum + Number(item.quantity || 0);
  }, 0);

  const remainingToAdd = Math.max(availableStock - cartQuantityForSelection, 0);
  const allInCart = availableStock > 0 && remainingToAdd === 0;

  const serverWishlisted = wishlist.some(w => w.productId === productId);
  const isWishlisted = wishlistOptimistic ?? serverWishlisted;

  const sellingPrice = product
    ? getCurrentSellingPrice({ price: product.price, costPrice: product.costPrice ?? null, discount: product.discount ?? null })
    : 0;
  const originalPrice = product
    ? getOriginalDisplayPrice({ price: product.price, costPrice: product.costPrice ?? null, discount: product.discount ?? null })
    : null;

  // ── Effects ───────────────────────────────────────────────
  useEffect(() => {
    if (!selectedVariantId && availableVariants.length > 0) {
      setSelectedVariantId(availableVariants[0].id);
    }
  }, [selectedVariantId, availableVariants.length]);

  useEffect(() => {
    if (!sizeOptions.length) { setSelectedSizeOption(""); return; }
    if (!selectedSizeOption || !sizeOptions.some(s => s.toLowerCase() === selectedSizeOption.toLowerCase())) {
      setSelectedSizeOption(sizeOptions.length === 1 ? sizeOptions[0] : "");
    }
  }, [sizeOptions.join(",")]);

  useEffect(() => { setSelectedImage(0); }, [selectedVariantId, selectedColor]);
  useEffect(() => { setWishlistOptimistic(null); }, [productId, serverWishlisted]);

  useEffect(() => {
    if (quantity > remainingToAdd && remainingToAdd > 0) setQuantity(remainingToAdd);
    else if (remainingToAdd === 0 && quantity !== 1) setQuantity(1);
  }, [remainingToAdd]);

  // ── Mutations ─────────────────────────────────────────────
  const addToCartMutation = useMutation({
    mutationFn: (payload: { productId: string; quantity: number; variantId?: string; selectedColor?: string; selectedSize?: string; selectedImageIndex?: number }) =>
      apiJson("POST", "/api/cart", payload),
    onSuccess: () => {
      queryClient.refetchQueries({ queryKey: ["/api/cart"] });
      setAddedToCart(true);
      setTimeout(() => setAddedToCart(false), 2000);
      toast({ title: "Added to cart", description: `${quantity} item(s) added to your cart` });
    },
    onError: (error: any) => {
      const msg = String(error?.message || "");
      toast({
        title: "Error",
        description: /only\s+\d+|out of stock|maximum available/i.test(msg)
          ? "This option isn't available in that quantity."
          : msg || "Could not add to cart",
        variant: "destructive",
      });
    },
  });

  const addToWishlistMutation = useMutation({
    mutationFn: (id: string) => apiJson("POST", "/api/wishlist", { productId: id }),
    onMutate: () => setWishlistOptimistic(true),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/wishlist"] }); toast({ title: "Added to wishlist" }); },
    onError: () => { setWishlistOptimistic(null); },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["/api/wishlist"] }),
  });

  const removeFromWishlistMutation = useMutation({
    mutationFn: (id: string) => apiJson("DELETE", `/api/wishlist/${id}`),
    onMutate: () => setWishlistOptimistic(false),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/wishlist"] }); toast({ title: "Removed from wishlist" }); },
    onError: () => setWishlistOptimistic(null),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["/api/wishlist"] }),
  });

  // ── Handlers ──────────────────────────────────────────────
  const handleColorSelect = (color: string) => {
    const grp = colorGroups.find(g => g.color.toLowerCase() === color.toLowerCase());
    const v = grp?.variants.find(v => {
      const sz = splitSizes(v.size).map(s => s.toLowerCase());
      return !selectedSize || sz.includes(selectedSize.toLowerCase());
    }) || grp?.variants[0];
    if (v) {
      setSelectedVariantId(v.id);
      const nextSizes = grp?.sizes || splitSizes(v.size);
      const preserved = nextSizes.find(s => s.toLowerCase() === selectedSize.toLowerCase());
      setSelectedSizeOption(preserved || (nextSizes.length === 1 ? nextSizes[0] : ""));
      setSelectedImage(0);
    }
  };

  const handleSizeSelect = (size: string) => {
    const v = variants.find(v => {
      const vc = String(v.color || "").toLowerCase();
      const vs = splitSizes(v.size).map(s => s.toLowerCase());
      return vs.includes(size.toLowerCase()) && (!selectedColor || vc === selectedColor.toLowerCase());
    }) || variants.find(v => splitSizes(v.size).map(s => s.toLowerCase()).includes(size.toLowerCase()));
    if (v) setSelectedVariantId(v.id);
    setSelectedSizeOption(size);
  };

  const handleAddToCart = async () => {
    if (needsSizeChoice) {
      setEditorialPurchaseOpen(true);
      toast({ title: "Choose a size", description: "Please select your size before adding to cart." });
      return;
    }
    const activeUser = await ensureAuthenticated();
    if (!activeUser) { navigate("/auth"); return; }
    const isOwn = user?.role === "seller" && String(product?.sellerId) === String(user?.id);
    if (isOwn) { toast({ title: "Own product", description: "You cannot buy your own product", variant: "destructive" }); return; }
    if (allInCart) { toast({ title: "Already in cart at max quantity" }); return; }
    const qty = remainingToAdd > 0 ? Math.min(Math.max(1, quantity), remainingToAdd) : Math.max(1, quantity);
    addToCartMutation.mutate({
      productId,
      quantity: qty,
      variantId: selectedVariant?.id,
      selectedColor: selectedColor || undefined,
      selectedSize: selectedSize || undefined,
      selectedImageIndex: selectedImage,
    });
  };

  const handleWishlist = async () => {
    const activeUser = await ensureAuthenticated();
    if (!activeUser) { navigate("/auth"); return; }
    if (isWishlisted) removeFromWishlistMutation.mutate(productId);
    else addToWishlistMutation.mutate(productId);
  };

  const handleBack = () => {
    // Return to the page the shopper came from (keeps their scroll and filters).
    // Only when the product was opened directly do we use the ?from= hint.
    goBack(sourceRef.current || "/products");
  };

  // ── Loading / Error ───────────────────────────────────────
  if (isLoading || !product) {
    return (
      <div style={{ minHeight: "100dvh", background: bg, fontFamily: F, display: "flex", flexDirection: "column" }}>
        <div style={{ height: 56, background: hdr, borderBottom: `1px solid ${bdr}` }} />
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: 36, height: 36, borderRadius: 12, border: `3px solid ${accent}`, borderTopColor: "transparent", animation: "spin 0.8s linear infinite" }} />
        </div>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  const descText = String(product.description || "").trim();
  const productSpecs = buildProductSpecs(product);
  const productSpecsWithoutDelivery = productSpecs.filter((row) => row.label !== "Delivery");
  const deliveryDuration = String(product.deliveryDuration || "").trim();
  const isPreOrder = isPreOrderProduct(product.dynamicFields);
  const preOrderDeliveryEstimate = getPreOrderDeliveryEstimate(product.dynamicFields);
  const measurementGuide = isMeasurementGuide(product.dynamicFields?.measurementGuide) ? product.dynamicFields!.measurementGuide as any : null;
  const legacySizeGuide = measurementGuide ? null : readLegacySizeGuide((product.dynamicFields as any)?.sizeGuide);
  // Which measuring picture fits this item (bag, shoes, hijab/scarf, dress, trousers…).
  const legacyMeasure = legacySizeGuide
    ? suggestMeasureMode({
        storeType: (product as any)?.storeType,
        categorySlug: `${(product as any)?.categorySlug || ""} ${String(product.category || "")}`,
        categoryName: `${(product as any)?.categoryName || ""} ${product.name || ""}`,
        genderTarget: resolveWearerGender(product) === "men" ? "Men" : null,
      })
    : null;
  const legacyItemGuide: MeasurementGuideId | null = legacyMeasure?.mode === "garment" ? legacyMeasure.guide : null;
  const legacyShowBody = !!legacyItemGuide && !NON_BODY_GUIDES.includes(legacyItemGuide) && legacyItemGuide !== "baby";
  const shortDesc = descText.length > 160 ? descText.slice(0, 160) + "…" : descText;
  const rating = parseFloat(String(product.ratings || "0")) || 0;
  const starsDisplay = Array.from({ length: 5 }, (_, i) => i < Math.round(rating));

  const productView = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "").get("productView");
  // Branch-scoped UX: editorial by default, but a URL flag restores the original.
  if (productView !== "classic" && !_isFoodVendor) {
    const paper = isDark ? "#171717" : "#F8F7F4";
    const ink = isDark ? "#F8F7F4" : "#181818";
    const subtle = isDark ? "#A5A5A5" : "#6D6A65";
    const edge = isDark ? "#353535" : "#E8E5DF";
    const brand = "#009688";
    const heroImage = galleryImages[selectedImage] || galleryImages[0];
    const actionStyle: React.CSSProperties = {
      border: "none", borderRadius: 999, width: 44, height: 44, padding: 0,
      display: "grid", placeItems: "center", background: "#ffffff",
      color: "#181818", cursor: "pointer", boxShadow: "0 4px 16px rgba(0,0,0,.18)"
    };
    const sectionButton: React.CSSProperties = {
      width: "100%", background: "transparent", border: 0, borderTop: `1px solid ${edge}`,
      textAlign: "left", padding: "18px 0", display: "flex", justifyContent: "space-between",
      alignItems: "center", color: ink, fontSize: 14, fontWeight: 600, cursor: "pointer",
    };
    return (
      <div style={{ height: "100dvh", overflow: "hidden", background: paper, fontFamily: F, color: ink, position: "relative" }}>
        <section aria-label="Product photography" style={{ position: "relative", width: "100%", height: "100dvh", minHeight: 0, background: isDark ? "#292929" : "#E7E3DB", overflow: "hidden" }}
          onTouchStart={e => { touchStartX.current = e.touches[0].clientX; editorialTouchStartY.current = e.touches[0].clientY; }}
          onTouchEnd={e => { const dx = e.changedTouches[0].clientX - touchStartX.current; const dy = e.changedTouches[0].clientY - editorialTouchStartY.current; if (dy < -70 && Math.abs(dy) > Math.abs(dx)) setEditorialPurchaseOpen(true); else if (Math.abs(dx) > 45 && galleryImages.length > 1) setSelectedImage(i => (i + (dx < 0 ? 1 : -1) + galleryImages.length) % galleryImages.length); }}>
          {heroImage ? (
            <img src={heroImage} alt={product.name} style={{ width: "100%", height: "100%", display: "block", objectFit: "cover", objectPosition: "center top" }} />
          ) : (
            <div style={{ height: "100%", display: "grid", placeItems: "center", color: subtle }}>Product image unavailable</div>
          )}
          <div style={{ position: "absolute", top: "max(16px, env(safe-area-inset-top, 16px))", left: 16, right: 16, display: "flex", justifyContent: "space-between", zIndex: 2 }}>
            <button onClick={handleBack} aria-label="Back" style={actionStyle}>
              <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#181818" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5" /><path d="M12 19l-7-7 7-7" /></svg>
            </button>
            <button onClick={handleWishlist} aria-label={isWishlisted ? "Remove from wishlist" : "Add to wishlist"} aria-pressed={isWishlisted} style={actionStyle}>
              <svg width={20} height={20} viewBox="0 0 24 24" fill={isWishlisted ? "#E84855" : "none"} stroke={isWishlisted ? "#E84855" : "#181818"} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z" /></svg>
            </button>
          </div>
          {galleryImages.length > 1 && (
            <div style={{ position: "absolute", left: 14, right: 14, top: "50%", transform: "translateY(-50%)", display: "flex", justifyContent: "space-between", alignItems: "center", pointerEvents: "none" }}>
              <button aria-label="Previous photo" onClick={() => setSelectedImage(i => (i - 1 + galleryImages.length) % galleryImages.length)} style={{ ...actionStyle, width: 40, height: 40, pointerEvents: "auto" }}>
                <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#181818" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
              </button>
              <button aria-label="Next photo" onClick={() => setSelectedImage(i => (i + 1) % galleryImages.length)} style={{ ...actionStyle, width: 40, height: 40, pointerEvents: "auto" }}>
                <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#181818" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
              </button>
            </div>
          )}
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "105px 22px max(28px, env(safe-area-inset-bottom, 28px))", background: "linear-gradient(transparent, rgba(0,0,0,.72))", color: "white", zIndex: 3, pointerEvents: "none" }}>
            {product.video && (
              <button onClick={openProductVideo} data-testid="pdp-watch-video"
                style={{ display: "inline-flex", alignItems: "center", gap: 8, height: 38, padding: "0 16px 0 12px", marginBottom: 14, border: 0, borderRadius: 19, background: "rgba(255,255,255,.95)", color: "#181818", fontSize: 14, fontWeight: 700, pointerEvents: "auto", cursor: "pointer" }}>
                <svg width={18} height={18} viewBox="0 0 24 24" fill="#181818" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>
                Watch the video
              </button>
            )}
            {galleryImages.length > 1 && <div aria-label={`Photo ${selectedImage + 1} of ${galleryImages.length}`} style={{ display: "flex", gap: 6, marginBottom: 14 }}>
              {galleryImages.map((_, i) => <span key={i} style={{ width: i === selectedImage ? 18 : 6, height: 6, borderRadius: 6, background: i === selectedImage ? "#fff" : "rgba(255,255,255,.5)", transition: "width .2s" }} />)}
            </div>}
            <h1 style={{ fontSize: "clamp(25px, 7vw, 36px)", lineHeight: 1.1, maxWidth: 380, margin: "0 0 9px", fontWeight: 600 }}>{product.name}</h1>
            <div style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: 10 }}>
              <strong style={{ fontSize: 20 }}>{formatPrice(sellingPrice)}</strong>
              {originalPrice != null && originalPrice > sellingPrice && <span style={{ fontSize: 15, textDecoration: "line-through", color: "rgba(255,255,255,.7)" }}>{formatPrice(originalPrice)}</span>}
              {originalPrice != null && originalPrice > sellingPrice && <span style={{ fontSize: 12, fontWeight: 800, background: "#009688", color: "#fff", borderRadius: 6, padding: "3px 7px" }}>−{Math.round((1 - sellingPrice / originalPrice) * 100)}%</span>}
            </div>
            <button onClick={() => setEditorialPurchaseOpen(true)} style={{ display: "block", width: "100%", minHeight: 54, marginTop: 23, border: 0, borderRadius: 10, background: "#009688", color: "white", fontSize: 15, fontWeight: 800, pointerEvents: "auto", cursor: "pointer" }}>View details & choose options ↑</button>
          </div>
        </section>
        {videoOpen && product.video && createPortal(
          <div role="dialog" data-fullscreen="" aria-modal="true" aria-label="Product video" data-testid="pdp-video-viewer"
            style={{ position: "fixed", inset: 0, zIndex: 70, background: "#000", display: "flex", flexDirection: "column", justifyContent: "center", padding: "max(64px, env(safe-area-inset-top, 64px)) 12px max(24px, env(safe-area-inset-bottom, 24px))" }}>
            <button onClick={closeProductVideo} aria-label="Close video" title="Close video" style={{ position: "absolute", top: "max(16px, env(safe-area-inset-top, 16px))", left: 16, width: 44, height: 44, border: 0, borderRadius: 22, background: "#fff", color: "#181818", fontSize: 24, cursor: "pointer" }}>×</button>
            <CleanVideoPlayer videoUrl={product.video} title={`${product.name} video`} compact />
          </div>,
          document.body,
        )}
        {editorialPurchaseOpen && <div onClick={() => setEditorialPurchaseOpen(false)} role="presentation" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.48)", zIndex: 39 }} />}
        <section aria-label="Choose product options" style={{ background: paper, position: "fixed", left: 0, right: 0, bottom: 0, height: "min(78dvh, 760px)", overflowY: "auto", zIndex: 40, transform: editorialPurchaseOpen ? "translateY(0)" : "translateY(105%)", visibility: editorialPurchaseOpen ? "visible" : "hidden", transition: "transform .28s ease, visibility .28s", borderRadius: "24px 24px 0 0", padding: "20px 20px calc(100px + env(safe-area-inset-bottom, 0px))", boxShadow: "0 -8px 35px rgba(0,0,0,.12)" }}>
          <div style={{ width: 38, height: 4, background: edge, borderRadius: 10, margin: "0 auto 12px" }} />
          <button aria-label="Close product options" onClick={() => setEditorialPurchaseOpen(false)} style={{ position: "absolute", top: 18, right: 20, width: 35, height: 35, border: 0, borderRadius: 40, background: edge, color: ink, fontSize: 22 }}>×</button>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <h1 style={{ fontSize: 24, fontWeight: 600, letterSpacing: -0.65, lineHeight: 1.2, margin: 0 }}>{product.name}</h1>
              {rating > 0 && <div style={{ color: subtle, marginTop: 8, fontSize: 12 }}>★ {rating.toFixed(1)} · {product.totalRatings} reviews</div>}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginTop: 16, marginBottom: 18 }}>
            <strong style={{ fontSize: 23, letterSpacing: -0.7, color: ink }}>{formatPrice(sellingPrice)}</strong>
            {originalPrice != null && originalPrice > sellingPrice && <span style={{ textDecoration: "line-through", color: subtle, fontSize: 14 }}>{formatPrice(originalPrice)}</span>}
            {originalPrice != null && originalPrice > sellingPrice
              ? <span style={{ background: "#EF4444", color: "#fff", borderRadius: 6, padding: "3px 7px", fontSize: 11, fontWeight: 800 }}>−{Math.round((1 - sellingPrice / originalPrice) * 100)}%</span>
              : product.discount != null && product.discount > 0 && <span style={{ background: "#EF4444", color: "#fff", borderRadius: 6, padding: "3px 7px", fontSize: 11, fontWeight: 800 }}>−{product.discount}%</span>}
          </div>
          {isPreOrder && (
            <div data-testid="pdp-preorder-estimate" style={{ border: `1px solid ${edge}`, borderLeft: `3px solid ${brand}`, borderRadius: 12, padding: 12, marginBottom: 14, background: isDark ? "#202522" : "#eef7f5" }}>
              <span style={{ display: "inline-block", background: brand, color: "#fff", borderRadius: 5, padding: "3px 7px", fontSize: 10, fontWeight: 800, letterSpacing: 0.3 }}>PRE-ORDER</span>
              <strong style={{ display: "block", marginTop: 8, fontSize: 13 }}>Pre-order delivery estimate</strong>
              <p style={{ margin: "5px 0 0", color: subtle, fontSize: 12, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{preOrderDeliveryEstimate}</p>
              <p style={{ margin: "5px 0 0", color: subtle, fontSize: 10.5, lineHeight: 1.5 }}>Seller-provided estimate based on previous shipping or production experience.</p>
            </div>
          )}
          {_3dStoreCheck?.name && (
            <button
              onClick={() => navigate(`/sellers/${_3dStoreCheck.primarySellerId || product.sellerId}`)}
              aria-label={`Visit ${_3dStoreCheck.name}`}
              data-testid="pdp-seller-row"
              style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "12px 0", marginBottom: 8, background: "transparent", border: 0, borderTop: `1px solid ${edge}`, borderBottom: `1px solid ${edge}`, color: ink, cursor: "pointer", textAlign: "left" }}
            >
              <span style={{ width: 40, height: 40, borderRadius: "50%", overflow: "hidden", flexShrink: 0, background: edge, display: "grid", placeItems: "center", fontWeight: 800, fontSize: 14, color: brand }}>
                {_3dStoreCheck.logo
                  ? <img src={_3dStoreCheck.logo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  : String(_3dStoreCheck.name).trim().slice(0, 2).toUpperCase()}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 11, color: subtle, letterSpacing: 0.3 }}>Sold by</span>
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {_3dStoreCheck.name}
                  {_3dStoreCheck.verificationStatus === "approved" && (
                    <span style={{ fontSize: 10, fontWeight: 800, color: "#fff", background: brand, borderRadius: 999, padding: "2px 7px", flexShrink: 0 }}>✓ Verified</span>
                  )}
                </span>
              </span>
              <span style={{ fontSize: 12, fontWeight: 700, color: brand, flexShrink: 0 }}>Visit store ›</span>
            </button>
          )}
          {galleryImages.length > 1 && <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 12 }}>
            {galleryImages.map((src, i) => <button key={i} onClick={() => setSelectedImage(i)} aria-label={`View photo ${i + 1}`} aria-pressed={i === selectedImage} style={{ padding: 0, borderRadius: 8, width: 56, height: 72, flexShrink: 0, overflow: "hidden", border: i === selectedImage ? `2px solid ${brand}` : `1px solid ${edge}`, background: edge }}>
              <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </button>)}
          </div>}
          {colorGroups.length > 0 && <div style={{ padding: "18px 0 8px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 14 }}><strong>Colour</strong><span style={{ color: subtle }}>{selectedColor}</span></div>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>{colorGroups.map(g => <button key={g.color} onClick={() => handleColorSelect(g.color)}
              aria-label={`Choose ${g.color}`} aria-pressed={g.color.toLowerCase() === selectedColor.toLowerCase()}
              style={{ width: 38, height: 38, borderRadius: "50%", padding: 4, border: g.color.toLowerCase() === selectedColor.toLowerCase() ? `2px solid ${brand}` : `1px solid ${edge}`, background: paper, cursor: "pointer" }}>
              <span style={{ display: "block", width: "100%", height: "100%", borderRadius: "50%", background: resolveColorSwatch(g.color), border: `1px solid ${edge}` }} />
            </button>)}</div>
          </div>}
          {sizeOptions.length > 0 && <div style={{ padding: "20px 0 16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 13 }}>
              <strong style={{ fontSize: 13 }}>Select size</strong>
              <button onClick={() => setEditorialSizeGuideOpen(true)} style={{ color: brand, background: "none", border: 0, textDecoration: "underline", fontSize: 12, cursor: "pointer" }}>Size guide ↗</button>
            </div>
            <div style={{ display: "flex", gap: 9, flexWrap: "wrap" }}>{sizeOptions.map(size => <button key={size} onClick={() => handleSizeSelect(size)} aria-pressed={size.toLowerCase() === selectedSize.toLowerCase()}
              style={{ minWidth: 51, minHeight: 46, borderRadius: 8, border: size.toLowerCase() === selectedSize.toLowerCase() ? `2px solid ${brand}` : `1px solid ${edge}`, background: size.toLowerCase() === selectedSize.toLowerCase() ? brand : "transparent", color: size.toLowerCase() === selectedSize.toLowerCase() ? "white" : ink, fontWeight: 700, cursor: "pointer", padding: "0 12px" }}>{size}</button>)}</div>
          </div>}
          {needsSizeChoice && availableStock > 0 && <div role="status" style={{ fontSize: 12, color: subtle, paddingTop: 2 }}>Please choose your size.</div>}
          <div style={{ fontSize: 12, color: availableStock > 0 ? brand : "#C64040", padding: "9px 0 20px", fontWeight: 700 }}>{availableStock > 0 ? (availableStock <= 5 ? `Only ${availableStock} remaining` : "Available") : "Sold out"}</div>
          <div data-testid="pdp-delivery-duration" style={{ border: `1.5px solid ${brand}`, borderRadius: 10, padding: "11px 13px", marginBottom: 12 }}>
            <span style={{ display: "block", fontSize: 11, fontWeight: 700, color: subtle, textTransform: "uppercase", letterSpacing: 0.5 }}>Delivery duration</span>
            <strong style={{ display: "block", marginTop: 4, color: deliveryDuration ? brand : subtle, fontSize: 15, fontWeight: 800 }}>
              {deliveryDuration || "Delivery details are being updated"}
            </strong>
          </div>
          {product.wholesaleEnabled && (
            <div style={{ marginBottom: 12 }}>
              <WholesaleQuoteAction
                productId={product.id}
                productName={product.name}
                sellerId={product.sellerId}
                enabled={product.wholesaleEnabled}
                minimumQuantity={product.wholesaleMinQuantity}
                variantRequired={variants.length > 0 || (Array.isArray(product.dynamicFields?.variantSummary) && product.dynamicFields.variantSummary.length > 0)}
                variantChoiceRequired={needsSizeChoice}
                variantId={selectedVariant?.id || selectedVariantId}
                selectedColor={selectedColor}
                selectedSize={selectedSize}
              />
            </div>
          )}
          <button onClick={() => setEditorialDetailsOpen(true)} style={sectionButton}><span>Product details & care</span><span>＋</span></button>
          {(sizeOptions.length > 0 || measurementGuide || legacySizeGuide) && <button onClick={() => setEditorialSizeGuideOpen(true)} style={sectionButton}><span>{measurementGuide || legacySizeGuide ? "Size & measurements" : "Size & fit"}</span><span>↗</span></button>}
          {descText && <div style={{ borderTop: `1px solid ${edge}`, padding: "19px 0 6px", fontSize: 13, lineHeight: 1.7, color: subtle, whiteSpace: "pre-wrap" }}>{descText}</div>}
          <MobileProductReviews reviews={reviews} isLoading={reviewsLoading} isError={reviewsError} paper={paper} ink={ink} subtle={subtle} edge={edge} />
          {productSpecsWithoutDelivery.length > 0 && <dl style={{ margin: "12px 0 25px" }}>
            {productSpecsWithoutDelivery.map(row => <div key={row.label} style={{ borderTop: `1px solid ${edge}`, display: "flex", justifyContent: "space-between", gap: 20, padding: "13px 0", fontSize: 13 }}>
              <dt style={{ color: subtle }}>{row.label}</dt><dd style={{ margin: 0, color: ink, fontWeight: 600, textAlign: "right" }}>{row.value}</dd>
            </div>)}
          </dl>}
          {relatedProducts.length > 0 && (
            <div data-testid="pdp-related" style={{ borderTop: `1px solid ${edge}`, paddingTop: 18, marginTop: 6 }}>
              <strong style={{ display: "block", fontSize: 14, marginBottom: 12 }}>You may also like</strong>
              <div style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 6 }}>
                {relatedProducts.map(rp => {
                  const rPrice = getCurrentSellingPrice({ price: rp.price, costPrice: rp.costPrice ?? null, discount: rp.discount ?? null });
                  return (
                    <button key={rp.id} onClick={() => { setEditorialPurchaseOpen(false); navigate(`/product/${rp.id}`); }}
                      style={{ width: 128, flexShrink: 0, background: "none", border: 0, padding: 0, cursor: "pointer", textAlign: "left", color: ink }}>
                      <span style={{ display: "block", width: 128, height: 170, borderRadius: 10, overflow: "hidden", background: edge, marginBottom: 6 }}>
                        {rp.images?.[0] && <img src={rp.images[0]} alt={rp.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
                      </span>
                      <span style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as any, overflow: "hidden", fontSize: 12, fontWeight: 600, lineHeight: 1.25 }}>{rp.name}</span>
                      <span style={{ display: "block", fontSize: 12, fontWeight: 800, color: brand, marginTop: 3 }}>{formatPrice(rPrice)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <BuyerProtectionNote compact className="mt-5" />
        </section>
        {editorialPurchaseOpen && <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 45, background: paper, borderTop: `1px solid ${edge}`, padding: "12px 18px max(12px, env(safe-area-inset-bottom, 12px))", display: "flex", alignItems: "center", gap: 12, boxShadow: "0 -7px 24px rgba(0,0,0,.05)" }}>
          <div style={{ display: "flex", alignItems: "center", border: `1px solid ${edge}`, borderRadius: 9, minHeight: 49 }}>
            <button aria-label="Decrease quantity" onClick={() => setQuantity(q => Math.max(1, q - 1))} disabled={quantity <= 1} style={{ border: 0, background: "transparent", color: ink, width: 36, height: 44, fontSize: 20 }}>−</button>
            <span style={{ fontSize: 14, fontWeight: 700, minWidth: 15, textAlign: "center" }}>{quantity}</span>
            <button aria-label="Increase quantity" onClick={() => setQuantity(q => Math.min(remainingToAdd || 1, q + 1))} disabled={remainingToAdd <= quantity} style={{ border: 0, background: "transparent", color: ink, width: 36, height: 44, fontSize: 20 }}>+</button>
          </div>
          <button onClick={handleAddToCart} disabled={availableStock <= 0 || allInCart || addToCartMutation.isPending} style={{ flex: 1, minHeight: 50, background: availableStock > 0 && !allInCart ? brand : subtle, color: "#fff", border: 0, borderRadius: 10, fontWeight: 800, fontSize: 14, cursor: "pointer" }}>
            {addToCartMutation.isPending ? "Adding…" : addedToCart ? "Added ✓" : availableStock <= 0 ? "Sold out" : needsSizeChoice ? "Select a size" : allInCart ? "In cart" : "Add to cart"}
          </button>
        </div>}
        {editorialDetailsOpen && <div role="presentation" onClick={() => setEditorialDetailsOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,.56)", display: "flex", alignItems: "flex-end" }}>
          <section role="dialog" data-fullscreen="" aria-modal="true" aria-label="Product information" onClick={e => e.stopPropagation()} style={{ width: "100%", maxHeight: "80dvh", overflowY: "auto", background: paper, borderRadius: "24px 24px 0 0", padding: "26px 22px max(30px, env(safe-area-inset-bottom, 30px))" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 20 }}><h2 style={{ margin: 0, fontSize: 23 }}>Product details</h2><button onClick={() => setEditorialDetailsOpen(false)} aria-label="Close" style={{ border: 0, background: edge, borderRadius: "50%", width: 36, height: 36, color: ink }}>×</button></div>
            <p style={{ color: subtle, lineHeight: 1.8, whiteSpace: "pre-wrap", marginTop: 24 }}>{descText || "No additional description supplied by the seller."}</p>
            {productSpecs.map(row => <div key={row.label} style={{ borderTop: `1px solid ${edge}`, display: "flex", justifyContent: "space-between", padding: "14px 0", gap: 20, fontSize: 13 }}><span>{row.label}</span><span style={{ color: subtle, textAlign: "right" }}>{row.value}</span></div>)}
          </section>
        </div>}
        {editorialSizeGuideOpen && <div role="presentation" onClick={() => setEditorialSizeGuideOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,.56)", display: "flex", alignItems: "flex-end" }}>
          <section role="dialog" data-fullscreen="" aria-modal="true" aria-label="Size and fit guide" onClick={e => e.stopPropagation()} style={{ width: "100%", maxHeight: "80dvh", overflowY: "auto", background: paper, borderRadius: "24px 24px 0 0", padding: "26px 22px max(30px, env(safe-area-inset-bottom, 30px))" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><h2 style={{ margin: 0, fontSize: 23 }}>Size & fit</h2><button onClick={() => setEditorialSizeGuideOpen(false)} aria-label="Close" style={{ border: 0, background: edge, borderRadius: "50%", width: 36, height: 36, color: ink }}>×</button></div>
            {measurementGuide
              ? <MeasurementGuideView data={measurementGuide} onlySize={selectedSize || undefined} gender={resolveWearerGender(product)} ink={ink} subtle={subtle} edge={edge} brand={brand} />
              : legacySizeGuide
                ? <LegacySizeGuideView guide={legacySizeGuide} size={selectedSize || undefined} gender={resolveWearerGender(product)} itemGuide={legacyItemGuide} showBody={legacyShowBody} ink={ink} subtle={subtle} edge={edge} brand={brand} />
                : <p style={{ color: subtle, lineHeight: 1.7, fontSize: 13 }}>Choose an available seller-listed size. Measurements may vary by brand; contact the seller for exact measurements.</p>}
            {measurementGuide && <button onClick={() => setEditorialSizeGuideOpen(false)} style={{ width: "100%", minHeight: 50, marginTop: 20, border: 0, borderRadius: 10, background: brand, color: "#fff", fontWeight: 800, fontSize: 14, cursor: "pointer" }}>Done</button>}
            {!measurementGuide && <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 25 }}>{sizeOptions.length > 0 ? sizeOptions.map(size => <button key={size} onClick={() => { handleSizeSelect(size); setEditorialSizeGuideOpen(false); }} style={{ minWidth: 55, minHeight: 50, background: selectedSize.toLowerCase() === size.toLowerCase() ? brand : "transparent", color: selectedSize.toLowerCase() === size.toLowerCase() ? "#fff" : ink, border: `1px solid ${edge}`, borderRadius: 8 }}>{size}</button>) : <span style={{ color: subtle }}>This product has no size options.</span>}</div>}
          </section>
        </div>}
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100dvh", background: bg, fontFamily: F, paddingBottom: "calc(80px + env(safe-area-inset-bottom, 0px))" }}>

      {/* Header */}
      <div style={{
        position: "sticky", top: 0, zIndex: 30, background: hdr,
        borderBottom: `1px solid ${bdr}`,
        paddingLeft: 16, paddingRight: 16, paddingBottom: 12,
        paddingTop: "max(14px, env(safe-area-inset-top, 14px))",
        display: "flex", alignItems: "center", gap: 12,
      }}>
        <button onClick={handleBack} style={{ width: 34, height: 34, borderRadius: 17, background: inp, border: "none", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0, WebkitTapHighlightColor: "transparent" }}>
          <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke={txt} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <span style={{ flex: 1, fontSize: 16, fontWeight: 700, color: txt, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {product.name}
        </span>
        <button onClick={handleWishlist} style={{ width: 34, height: 34, borderRadius: 17, background: inp, border: "none", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0, WebkitTapHighlightColor: "transparent" }}>
          <svg width={17} height={17} viewBox="0 0 24 24" fill={isWishlisted ? "#ef4444" : "none"} stroke={isWishlisted ? "#ef4444" : muted} strokeWidth={2} strokeLinecap="round">
            <path d="M12 20s-7-4.5-9.5-9C.5 7 3 3.5 6.5 3.5c2 0 3.5 1 5.5 3.5 2-2.5 3.5-3.5 5.5-3.5C21 3.5 23.5 7 21.5 11c-2.5 4.5-9.5 9-9.5 9z" />
          </svg>
        </button>
      </div>

      {/* Image Carousel */}
      <div style={{ position: "relative", background: card }}>
        <div
          style={{ width: "100%", aspectRatio: "1/1", overflow: "hidden", userSelect: "none" }}
          onTouchStart={e => { touchStartX.current = e.touches[0].clientX; }}
          onTouchEnd={e => {
            const dx = e.changedTouches[0].clientX - touchStartX.current;
            if (Math.abs(dx) > 40) {
              if (dx < 0 && selectedImage < galleryImages.length - 1) setSelectedImage(i => i + 1);
              if (dx > 0 && selectedImage > 0) setSelectedImage(i => i - 1);
            }
          }}
        >
          {galleryImages.length > 0 ? (
            <img
              src={galleryImages[selectedImage] || galleryImages[0]}
              alt={product.name}
              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
            />
          ) : (
            <div style={{ width: "100%", height: "100%", background: inp, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg width={40} height={40} viewBox="0 0 24 24" fill="none" stroke={muted} strokeWidth={1.5}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></svg>
            </div>
          )}
        </div>

        {/* Dot indicators */}
        {galleryImages.length > 1 && (
          <div style={{ position: "absolute", bottom: 12, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 5 }}>
            {galleryImages.map((_, i) => (
              <button
                key={i}
                onClick={() => setSelectedImage(i)}
                style={{
                  width: i === selectedImage ? 16 : 6, height: 6, borderRadius: 3,
                  background: i === selectedImage ? accent : "rgba(255,255,255,0.6)",
                  border: "none", cursor: "pointer", padding: 0,
                  transition: "width 0.2s, background 0.2s",
                }}
              />
            ))}
          </div>
        )}

        {/* Thumbnail strip — horizontal scroll, hidden scrollbar, snap */}
        {galleryImages.length > 1 && (
          <div
            className="scrollbar-hide"
            style={{
              display: "flex", gap: 8, padding: "10px 12px", background: card,
              overflowX: "auto", scrollSnapType: "x proximity",
              WebkitOverflowScrolling: "touch", scrollbarWidth: "none", msOverflowStyle: "none",
            }}
          >
            {galleryImages.map((img, i) => {
              const isActive = i === selectedImage;
              return (
                <button
                  key={i}
                  onClick={() => setSelectedImage(i)}
                  aria-label={`View image ${i + 1} of ${galleryImages.length}`}
                  aria-pressed={isActive}
                  style={{
                    width: 56, height: 56, borderRadius: 10, overflow: "hidden", flexShrink: 0,
                    scrollSnapAlign: "start",
                    border: `2px solid ${isActive ? accent : bdr}`,
                    boxShadow: isActive ? `0 0 0 1px ${accent}` : "none",
                    opacity: isActive ? 1 : 0.7,
                    cursor: "pointer", background: "none", padding: 0,
                    transition: "border-color 0.15s, opacity 0.15s, box-shadow 0.15s",
                  }}
                >
                  <img src={img} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3D / AR product viewer launcher.
          Hidden when the platform 3D/AR toggle is off OR the product belongs to a food store. */}
      {show3DAR && canShow3DViewer({
        modelUrl: (product as any).modelUrl,
        modelUrlIos: (product as any).modelUrlIos,
        modelPoster: (product as any).modelPoster,
        productImages: productImages,
      }) ? (
        <div style={{ margin: "8px 12px 0", display: "flex", justifyContent: "center" }}>
          <Product3DViewer
            asLauncher
            modelUrl={(product as any).modelUrl}
            modelUrlIos={(product as any).modelUrlIos}
            modelPoster={(product as any).modelPoster}
            productName={product.name}
            productImages={productImages}
          />
        </div>
      ) : null}

      {/* Product Info Card */}
      <div style={{ margin: "10px 12px 0", background: card, borderRadius: 12, padding: "14px 14px 4px", border: `1px solid ${bdr}` }}>
        {/* Name */}
        <h1 style={{ fontSize: 18, fontWeight: 700, color: txt, margin: "0 0 6px", lineHeight: 1.3 }}>{product.name}</h1>

        {/* Ratings */}
        {rating > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 5, marginBottom: 8 }}>
            <div style={{ display: "flex", gap: 2 }}>
              {starsDisplay.map((filled, i) => (
                <svg key={i} width={12} height={12} viewBox="0 0 24 24" fill={filled ? "#f59e0b" : "none"} stroke="#f59e0b" strokeWidth={1.5}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
              ))}
            </div>
            <span style={{ fontSize: 12, color: muted }}>{rating.toFixed(1)} ({product.totalRatings})</span>
          </div>
        )}

        {/* Price */}
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 6 }}>
          <span style={{ fontSize: 22, fontWeight: 800, color: accent }}>{formatPrice(sellingPrice)}</span>
          {originalPrice && originalPrice > sellingPrice && (
            <span style={{ fontSize: 15, color: muted, textDecoration: "line-through" }}>{formatPrice(originalPrice)}</span>
          )}
          {product.discount && product.discount > 0 && (
            <span style={{ fontSize: 11, fontWeight: 700, color: "#fff", background: "#ef4444", borderRadius: 6, padding: "2px 6px" }}>
              -{product.discount}%
            </span>
          )}
        </div>

        {/* Stock */}
        <div style={{ marginBottom: 12 }}>
          {availableStock > 0 ? (
            <span style={{ fontSize: 12, color: availableStock <= 5 ? "#f97316" : accent, fontWeight: 600 }}>
              {availableStock <= 5 ? `Only ${availableStock} left` : "In Stock"}
            </span>
          ) : (
            <span style={{ fontSize: 12, color: "#ef4444", fontWeight: 600 }}>Sold out</span>
          )}
        </div>
      </div>

      {/* Variants */}
      {(colorGroups.length > 0 || sizeOptions.length > 0) && (
        <div style={{ margin: "10px 12px 0", background: card, borderRadius: 12, padding: 14, border: `1px solid ${bdr}` }}>
          {/* Colors */}
          {colorGroups.length > 0 && (
            <div style={{ marginBottom: sizeOptions.length > 0 ? 16 : 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: muted, marginBottom: 8 }}>
                Color: <span style={{ color: txt }}>{selectedColor || "Select"}</span>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {colorGroups.map(g => {
                  const isSelected = g.color.toLowerCase() === selectedColor.toLowerCase();
                  const swatch = resolveColorSwatch(g.color);
                  return (
                    <button
                      key={g.color}
                      onClick={() => handleColorSelect(g.color)}
                      title={g.color}
                      style={{
                        width: 30, height: 30, borderRadius: 15, border: `2.5px solid ${isSelected ? accent : bdr}`,
                        background: swatch, cursor: "pointer", padding: 0,
                        boxShadow: isSelected ? `0 0 0 2px ${bg}, 0 0 0 4px ${accent}` : "none",
                        transition: "box-shadow 0.15s",
                      }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* Sizes */}
          {sizeOptions.length > 0 && (
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: muted, marginBottom: 8 }}>
                Size: <span style={{ color: txt }}>{selectedSize || "Select"}</span>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {sizeOptions.map(size => {
                  const isSelected = size.toLowerCase() === selectedSize.toLowerCase();
                  return (
                    <button
                      key={size}
                      onClick={() => handleSizeSelect(size)}
                      style={{
                        padding: "6px 14px", borderRadius: 8,
                        border: `1.5px solid ${isSelected ? accent : bdr}`,
                        background: isSelected ? accent : inp,
                        color: isSelected ? "#fff" : txt,
                        fontSize: 13, fontWeight: isSelected ? 700 : 500,
                        cursor: "pointer",
                        transition: "all 0.15s",
                      }}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      <div data-testid="pdp-delivery-duration" style={{ margin: "10px 12px 0", background: card, borderRadius: 12, padding: 14, border: `1.5px solid ${accent}` }}>
        <span style={{ display: "block", fontSize: 11, fontWeight: 700, color: muted, textTransform: "uppercase", letterSpacing: 0.5 }}>Delivery duration</span>
        <strong style={{ display: "block", marginTop: 4, color: deliveryDuration ? accent : muted, fontSize: 15, fontWeight: 800 }}>
          {deliveryDuration || "Delivery details are being updated"}
        </strong>
      </div>
      {isPreOrder && (
        <div data-testid="pdp-preorder-estimate" style={{ margin: "10px 12px 0", background: card, borderRadius: 12, padding: 14, border: `1px solid ${bdr}`, borderLeft: `3px solid ${accent}` }}>
          <span style={{ display: "inline-block", background: accent, color: "#fff", borderRadius: 5, padding: "3px 7px", fontSize: 10, fontWeight: 800 }}>PRE-ORDER</span>
          <strong style={{ display: "block", marginTop: 8, color: txt, fontSize: 13 }}>Pre-order delivery estimate</strong>
          <p style={{ margin: "5px 0 0", color: muted, fontSize: 12, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{preOrderDeliveryEstimate}</p>
          <p style={{ margin: "5px 0 0", color: muted, fontSize: 10.5, lineHeight: 1.5 }}>Seller-provided estimate based on previous shipping or production experience.</p>
        </div>
      )}
      {product.wholesaleEnabled && (
        <div style={{ margin: "10px 12px 0", background: card, borderRadius: 12, padding: 14, border: `1px solid ${bdr}` }}>
          <WholesaleQuoteAction
            productId={product.id}
            productName={product.name}
            sellerId={product.sellerId}
            enabled={product.wholesaleEnabled}
            minimumQuantity={product.wholesaleMinQuantity}
            variantRequired={variants.length > 0 || (Array.isArray(product.dynamicFields?.variantSummary) && product.dynamicFields.variantSummary.length > 0)}
            variantChoiceRequired={needsSizeChoice}
            variantId={selectedVariant?.id || selectedVariantId}
            selectedColor={selectedColor}
            selectedSize={selectedSize}
          />
        </div>
      )}

      {/* Video */}
      {product.video && (
        <div data-testid="pdp-video" style={{ margin: "10px 12px 0", background: card, borderRadius: 12, padding: 14, border: `1px solid ${bdr}` }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: txt, marginBottom: 10 }}>Video</div>
          <CleanVideoPlayer videoUrl={product.video} title={`${product.name} video`} compact />
        </div>
      )}

      {/* Description */}
      {descText.length > 0 && (
        <div style={{ margin: "10px 12px 0", background: card, borderRadius: 12, padding: 14, border: `1px solid ${bdr}` }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: txt, marginBottom: 6 }}>Description</div>
          <p style={{ fontSize: 13, color: muted, lineHeight: 1.6, margin: 0, whiteSpace: "pre-line" }}>
            {showFullDesc ? descText : shortDesc}
          </p>
          {descText.length > 160 && (
            <button
              onClick={() => setShowFullDesc(v => !v)}
              style={{ fontSize: 13, color: accent, fontWeight: 600, background: "none", border: "none", cursor: "pointer", padding: "6px 0 0", WebkitTapHighlightColor: "transparent" }}
            >
              {showFullDesc ? "Show less" : "Read more"}
            </button>
          )}
        </div>
      )}

      <MobileProductReviews reviews={reviews} isLoading={reviewsLoading} isError={reviewsError} paper={card} ink={txt} subtle={muted} edge={bdr} />

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <div style={{ margin: "10px 12px 0", background: card, borderRadius: 12, padding: "14px 14px 14px", border: `1px solid ${bdr}` }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: txt, marginBottom: 10 }}>You may also like</div>
          <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 4 }}>
            {relatedProducts.map(rp => {
              const rPrice = getCurrentSellingPrice({ price: rp.price, costPrice: rp.costPrice ?? null, discount: rp.discount ?? null });
              return (
                <button
                  key={rp.id}
                  onClick={() => navigate(`/product/${rp.id}`)}
                  style={{ width: 120, flexShrink: 0, background: "none", border: "none", cursor: "pointer", padding: 0, WebkitTapHighlightColor: "transparent", textAlign: "left" }}
                >
                  <div style={{ width: 120, height: 100, borderRadius: 12, overflow: "hidden", background: inp, marginBottom: 5 }}>
                    {rp.images?.[0] ? (
                      <img src={rp.images[0]} alt={rp.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={muted} strokeWidth={1.5}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></svg>
                      </div>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: txt, fontWeight: 600, lineHeight: 1.2, marginBottom: 3, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as any }}>
                    {rp.name}
                  </div>
                  <div style={{ fontSize: 12, color: accent, fontWeight: 700 }}>{formatPrice(rPrice)}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Fixed Bottom Bar */}
      <div style={{
        position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 50,
        background: card, borderTop: `1px solid ${bdr}`,
        padding: "12px 16px",
        paddingBottom: "calc(12px + env(safe-area-inset-bottom, 0px))",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {/* Quantity stepper */}
          <div style={{ display: "flex", alignItems: "center", gap: 0, background: inp, borderRadius: 12, overflow: "hidden", flexShrink: 0 }}>
            <button
              onClick={() => setQuantity(q => Math.max(1, q - 1))}
              disabled={quantity <= 1}
              style={{ width: 36, height: 40, border: "none", background: "none", cursor: quantity <= 1 ? "default" : "pointer", color: quantity <= 1 ? muted : txt, fontSize: 18, fontWeight: 300, display: "flex", alignItems: "center", justifyContent: "center", WebkitTapHighlightColor: "transparent" }}
            >−</button>
            <span style={{ width: 32, textAlign: "center", fontSize: 15, fontWeight: 700, color: txt }}>{quantity}</span>
            <button
              onClick={() => setQuantity(q => Math.min(availableStock, q + 1))}
              disabled={quantity >= availableStock}
              style={{ width: 36, height: 40, border: "none", background: "none", cursor: quantity >= availableStock ? "default" : "pointer", color: quantity >= availableStock ? muted : txt, fontSize: 18, fontWeight: 300, display: "flex", alignItems: "center", justifyContent: "center", WebkitTapHighlightColor: "transparent" }}
            >+</button>
          </div>

          {/* Add to Cart */}
          <button
            onClick={handleAddToCart}
            disabled={availableStock === 0 || addToCartMutation.isPending}
            style={{
              flex: 1, height: 46, borderRadius: 12, border: "none",
              background: availableStock === 0 ? inp : addedToCart ? "#16a34a" : accent,
              color: availableStock === 0 ? muted : "#fff",
              fontSize: 15, fontWeight: 700, cursor: availableStock === 0 ? "default" : "pointer",
              display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              transition: "background 0.2s",
              WebkitTapHighlightColor: "transparent",
            }}
          >
            {addToCartMutation.isPending ? (
              <div style={{ width: 18, height: 18, borderRadius: 9, border: "2px solid rgba(255,255,255,0.4)", borderTopColor: "#fff", animation: "spin 0.6s linear infinite" }} />
            ) : availableStock === 0 ? (
              "Sold out"
            ) : needsSizeChoice ? (
              "Select a size"
            ) : addedToCart ? (
              <>
                <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2.5} strokeLinecap="round"><path d="M20 6 9 17l-5-5" /></svg>
                Added!
              </>
            ) : (
              <>
                <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /><line x1="3" y1="6" x2="21" y2="6" /><path d="M16 10a4 4 0 0 1-8 0" /></svg>
                Add to Cart
              </>
            )}
          </button>

          {/* Go to Cart */}
          <button
            onClick={() => navigate("/cart")}
            style={{ width: 46, height: 46, borderRadius: 12, background: inp, border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, WebkitTapHighlightColor: "transparent" }}
          >
            <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={txt} strokeWidth={1.8} strokeLinecap="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /><line x1="3" y1="6" x2="21" y2="6" /><path d="M16 10a4 4 0 0 1-8 0" /></svg>
          </button>
        </div>
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
