import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { useDebounce } from "@/hooks/useDebounce";
import { SellerUpgradeModal } from "@/components/SellerUpgradeModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Search, Package, Edit, Trash2, Plus, Eye, AlertCircle, AlertTriangle, RefreshCw, RotateCcw, X, Share2, Link2, ShoppingCart, Copy, Check, EyeOff, Boxes, Layers, MoreHorizontal } from "lucide-react";
import type { IconSource } from "@/components/mobile/MobileSellerDrawer";
import { MobileSellerShell, Pills, PrimaryButton, EmptyState, Spinner, Ico, MTEAL, sellerPalette } from "@/components/mobile/MobileSellerShell";
import QRCode from "react-qr-code";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiRequest, fetchApiJson, queryClient } from "@/lib/queryClient";
import MediaUploadInput from "@/components/MediaUploadInput";
import ProductVideoField from "@/components/ProductVideoField";
import ProductGallery from "@/components/ProductGallery";
import { CategorySelect } from "@/components/CategorySelect";
import { PageLoadingState } from "@/components/ui/loading-state";
import { DynamicFieldRenderer } from "@/components/DynamicFieldRenderer";
import { usePlatformSettings } from "@/hooks/usePlatformSettings";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { useLanguage } from "@/contexts/LanguageContext";
import MobileAddProductWizard from "@/components/mobile/MobileAddProductWizard";
import {
  StoreType,
  getStoreTypeLabel,
  getStoreTypeProductFields,
  getStoreTypeVariantConfig,
  buildStoreTypeProductDefaults,
} from "@shared/storeTypes";

interface Product {
  id: string;
  slug?: string;
  name: string;
  description: string;
  price: string;
  discount: number | null;
  costPrice: string | null;
  images: string[];
  video: string | null;
  category: string | null;
  categoryId: string | null;
  sellerId: string;
  storeId: string | null;
  stock: number;
  wholesaleEnabled?: boolean;
  wholesaleMinQuantity?: number;
  tags: string[] | null;
  deliveryDuration: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
  dynamicFields?: Record<string, any>;
}

interface Store {
  id: string;
  storeType: StoreType;
}

interface PlatformSettingsLite {
  allowSharedVariantColorStock?: boolean;
}

interface SizeGuideRow {
  labelSize: string;
  uk: string;
  bust: string;
  waist: string;
  hips: string;
  height: string;
  length: string;
  shoulder: string;
  sleeve: string;
}

interface SizeGuideData {
  displaySystem: string;
  bodyRows: SizeGuideRow[];
  productRows: SizeGuideRow[];
}

const getVariantImages = (variant: any): string[] => {
  if (Array.isArray(variant?.images)) {
    return variant.images.map((value: unknown) => String(value || "").trim()).filter(Boolean);
  }
  if (variant?.image) {
    return [String(variant.image).trim()].filter(Boolean);
  }
  return [];
};

const resolveProductImagesFromVariants = (variants: any[], fallbackImages: string[] = []) => {
  const uniqueImages = Array.from(
    new Set(
      variants.flatMap((variant) => getVariantImages(variant))
    ),
  ).filter(Boolean);

  return uniqueImages.length > 0 ? uniqueImages.slice(0, 8) : fallbackImages;
};

const resolveProductStockFromVariants = (variants: any[], fallbackStock: number) => {
  if (!variants.length) return fallbackStock;
  return variants.reduce((total, variant) => total + (Number(variant?.stock) || 0), 0);
};

const normalizeVariantColor = (value: unknown) => String(value || "").trim().toLowerCase();
const normalizeVariantOptionKey = (value: unknown) => String(value || "").trim().toLowerCase();
const splitVariantSizes = (value: unknown) =>
  String(value || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

const sanitizeLoadedVariants = (variants: any[]) =>
  variants
    .filter((variant) => Boolean(variant?.id))
    .map((variant) => ({
      ...variant,
      color: String(variant?.color || "").trim(),
      size: splitVariantSizes(variant?.size).join(", "),
      images: getVariantImages(variant),
      stock: Number(variant?.stock) || 0,
      originalStock: Number(variant?.originalStock ?? variant?.stock) || 0,
    }));

const getVariantSummaryFallback = (product?: Product | null) => {
  const summary = (product as any)?.dynamicFields?.variantSummary;
  return Array.isArray(summary) ? sanitizeLoadedVariants(summary) : [];
};

const getProductRemainingStock = (product: Product) => {
  const variantSummary = getVariantSummaryFallback(product);
  const productStock = Number(product?.stock);
  const normalizedProductStock = Number.isFinite(productStock) ? Math.max(0, productStock) : null;
  if (variantSummary.length > 0) {
    const summaryStock = variantSummary.reduce((total, variant) => total + (Number(variant?.stock) || 0), 0);
    if (normalizedProductStock !== null) {
      return Math.min(summaryStock, normalizedProductStock);
    }
    return summaryStock;
  }

  if (normalizedProductStock !== null) {
    return normalizedProductStock;
  }

  return Math.max(0, Number(product?.stock || 0));
};

const buildVariantSummarySnapshotLocal = (variants: any[] = []) =>
  sanitizeLoadedVariants(variants).map((variant) => {
    const images = getVariantImages(variant);
    return {
      id: variant.id,
      color: String(variant?.color || "").trim(),
      size: String(variant?.size || "").trim(),
      images,
      image: images[0] || null,
      stock: Number(variant?.stock) || 0,
      originalStock: Number(variant?.originalStock ?? variant?.stock) || 0,
    };
  });

const buildProductDynamicFieldsPayload = (
  storeType: StoreType | undefined,
  rawDynamicFields: Record<string, any> | undefined,
  extras: {
    homepageFeatured: boolean;
    homepageNewArrival: boolean;
    sizeGuide: SizeGuideData;
    variantSummary: any[];
    availabilityType: string;
    preOrderDeliveryTime: string;
  },
) => {
  const currentDynamicFields = rawDynamicFields || {};
  const storeSpecific = storeType
    ? buildStoreTypeProductDefaults(storeType, currentDynamicFields.storeSpecific)
    : currentDynamicFields.storeSpecific || {};

  return {
    ...currentDynamicFields,
    storeType: storeType || currentDynamicFields.storeType || null,
    homepageFeatured: extras.homepageFeatured,
    homepageNewArrival: extras.homepageNewArrival,
    availabilityType: extras.availabilityType,
    preOrderDeliveryTime: extras.preOrderDeliveryTime,
    sizeGuide: extras.sizeGuide,
    variantSummary: extras.variantSummary,
    storeSpecific,
  };
};

async function requestSameOriginJson<T>(method: string, url: string, data?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: "include",
    headers: data ? { "Content-Type": "application/json" } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });

  const text = await res.text();
  const parsed = text ? JSON.parse(text) : null;

  if (!res.ok) {
    throw new Error(parsed?.error || text || `${method} ${url} failed`);
  }

  return parsed as T;
}

interface SellerCategoryRequest {
  categoryId: string;
  name: string;
  slug: string;
  image: string | null;
  storeType: string | null;
  requestedAt: string;
  status: "pending" | "approved" | "rejected";
  message: string;
}

const DELIVERY_DURATION_PRESETS = [
  "Same day",
  "Next day",
  "1-2 days",
  "2-3 days",
  "3-5 business days",
  "5-7 business days",
  "1-2 weeks",
] as const;

const SIZE_DISPLAY_SYSTEMS = [
  "Standard size",
  "UK",
  "US",
  "EU",
] as const;

const GHANAIAN_FOOD_PRESETS: { name: string; category: string; url: string }[] = [
  // Rice & Grains
  { name: "Jollof Rice", category: "Rice & Grains", url: "https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=300&h=300&fit=crop&q=80" },
  { name: "Waakye", category: "Rice & Grains", url: "https://images.unsplash.com/photo-1603048297172-c92544798d5a?w=300&h=300&fit=crop&q=80" },
  { name: "Fried Rice", category: "Rice & Grains", url: "https://images.unsplash.com/photo-1567620832903-9fc6debc209f?w=300&h=300&fit=crop&q=80" },
  { name: "Rice & Stew", category: "Rice & Grains", url: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=300&h=300&fit=crop&q=80" },
  // Soups & Stews
  { name: "Groundnut Soup", category: "Soups & Stews", url: "https://images.unsplash.com/photo-1547592180-85f173990554?w=300&h=300&fit=crop&q=80" },
  { name: "Light Soup", category: "Soups & Stews", url: "https://images.unsplash.com/photo-1551218372-a8789b81b253?w=300&h=300&fit=crop&q=80" },
  { name: "Kontomire Stew", category: "Soups & Stews", url: "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=300&h=300&fit=crop&q=80" },
  { name: "Tomato Stew", category: "Soups & Stews", url: "https://images.unsplash.com/photo-1602030638-d73d6d5e7ce4?w=300&h=300&fit=crop&q=80" },
  { name: "Bean Stew", category: "Soups & Stews", url: "https://images.unsplash.com/photo-1481671703460-040cb8a2d909?w=300&h=300&fit=crop&q=80" },
  // Staples
  { name: "Fufu", category: "Staples", url: "https://images.unsplash.com/photo-1574484284002-952d92456975?w=300&h=300&fit=crop&q=80" },
  { name: "Banku", category: "Staples", url: "https://images.unsplash.com/photo-1555939594-58329b5f9f47?w=300&h=300&fit=crop&q=80" },
  { name: "Kenkey", category: "Staples", url: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=300&h=300&fit=crop&q=80&sig=kenkey" },
  { name: "Yam", category: "Staples", url: "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=300&h=300&fit=crop&q=80" },
  // Proteins
  { name: "Grilled Tilapia", category: "Proteins", url: "https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?w=300&h=300&fit=crop&q=80" },
  { name: "Grilled Chicken", category: "Proteins", url: "https://images.unsplash.com/photo-1582169296194-e4d644c48063?w=300&h=300&fit=crop&q=80" },
  { name: "Grilled Meat / Kebab", category: "Proteins", url: "https://images.unsplash.com/photo-1576866209830-589e1bfbaa4d?w=300&h=300&fit=crop&q=80" },
  { name: "Egg Stew", category: "Proteins", url: "https://images.unsplash.com/photo-1571091718767-18b5b1457add?w=300&h=300&fit=crop&q=80" },
  // Snacks & Street Food
  { name: "Kelewele (Spiced Plantain)", category: "Snacks & Street Food", url: "https://images.unsplash.com/photo-1587593810167-a84920ea0781?w=300&h=300&fit=crop&q=80" },
  { name: "Fried Plantain", category: "Snacks & Street Food", url: "https://images.unsplash.com/photo-1528712306091-ed0763094c98?w=300&h=300&fit=crop&q=80" },
  { name: "Puff Puff", category: "Snacks & Street Food", url: "https://images.unsplash.com/photo-1567620905732-2d1ec7ab7445?w=300&h=300&fit=crop&q=80" },
  { name: "Chin Chin", category: "Snacks & Street Food", url: "https://images.unsplash.com/photo-1541592106381-b31e9677c0e5?w=300&h=300&fit=crop&q=80" },
  { name: "Bofrot / Togbei", category: "Snacks & Street Food", url: "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=300&h=300&fit=crop&q=80" },
  // Beverages
  { name: "Sobolo (Hibiscus)", category: "Beverages", url: "https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=300&h=300&fit=crop&q=80" },
  { name: "Fresh Juice", category: "Beverages", url: "https://images.unsplash.com/photo-1494390248081-4e521a5940db?w=300&h=300&fit=crop&q=80" },
];

const createEmptySizeGuideRow = (labelSize = ""): SizeGuideRow => ({
  labelSize,
  uk: "",
  bust: "",
  waist: "",
  hips: "",
  height: "",
  length: "",
  shoulder: "",
  sleeve: "",
});

const normalizeSizeGuideRows = (rows: unknown, sizes: string[]) => {
  const rowMap = new Map<string, SizeGuideRow>();

  if (Array.isArray(rows)) {
    rows.forEach((row) => {
      const labelSize = String((row as any)?.labelSize || "").trim();
      if (!labelSize) return;
      rowMap.set(labelSize.toLowerCase(), {
        labelSize,
        uk: String((row as any)?.uk || "").trim(),
        bust: String((row as any)?.bust || "").trim(),
        waist: String((row as any)?.waist || "").trim(),
        hips: String((row as any)?.hips || "").trim(),
        height: String((row as any)?.height || "").trim(),
        length: String((row as any)?.length || "").trim(),
        shoulder: String((row as any)?.shoulder || "").trim(),
        sleeve: String((row as any)?.sleeve || "").trim(),
      });
    });
  }

  const orderedSizes = Array.from(
    new Set(
      [
        ...sizes,
        ...Array.from(rowMap.values()).map((row) => row.labelSize),
      ]
        .map((value) => String(value || "").trim())
        .filter(Boolean),
    ),
  );

  return orderedSizes.map((size) => rowMap.get(size.toLowerCase()) || createEmptySizeGuideRow(size));
};

const buildSizeGuideFromSource = (raw: any, sizes: string[]): SizeGuideData => ({
  displaySystem: SIZE_DISPLAY_SYSTEMS.includes(raw?.displaySystem as any)
    ? raw.displaySystem
    : "Standard size",
  bodyRows: normalizeSizeGuideRows(raw?.bodyRows, sizes),
  productRows: normalizeSizeGuideRows(raw?.productRows, sizes),
});

const getDeliveryDurationPreset = (value?: string | null) => {
  const normalized = String(value || "").trim();
  if (!normalized) return "";
  return DELIVERY_DURATION_PRESETS.includes(normalized as any) ? normalized : "custom";
};

const requestCategorySchema = z.object({
  name: z.string().min(2, "Category name must be at least 2 characters"),
  slug: z.string().min(2, "Slug is required"),
  description: z.string().optional(),
  image: z.string().optional().or(z.literal("")),
});

// Base product schema (media rules: 3-8 images required, video optional)
const baseProductSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  description: z.string().min(10, "Description must be at least 10 characters"),
  price: z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid price format"),
  discount: z.string().regex(/^[1-9]?\d$/, "Enter a discount from 0 to 99%"),
  compareAtPrice: z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid price format").optional().or(z.literal("")),
  categoryId: z.string().optional(),
  stockQuantity: z.string().optional().default("0"),
  wholesaleEnabled: z.boolean().default(false),
  wholesaleMinQuantity: z.string().regex(/^\d+$/, "Enter a whole number").default("10"),
  availabilityType: z.enum(["", "instant", "pre_order"]),
  preOrderDeliveryTime: z.string().optional().default(""),
  tags: z.string().optional(),
  images: z.array(z.string().url()).max(8, "Maximum 8 images allowed").default([]),
  videoUrl: z.string().url("Enter a valid video link").optional().or(z.literal("")),
  deliveryDuration: z.string().trim().min(1, "Enter the exact delivery duration before publishing"),
  inStock: z.boolean().default(true),
  homepageFeatured: z.boolean().default(false),
  homepageNewArrival: z.boolean().default(false),
  dynamicFields: z.record(z.any()).optional(),
}).superRefine((data, context) => {
  if (!data.availabilityType) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["availabilityType"], message: "Choose instant or pre-order availability." });
  }
  if (data.availabilityType === "pre_order" && (data.preOrderDeliveryTime || "").trim().length < 10) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["preOrderDeliveryTime"], message: "Add a clear estimate of at least 10 characters." });
  }
  if (!Number.isSafeInteger(Number(data.wholesaleMinQuantity)) || Number(data.wholesaleMinQuantity) < 2 || Number(data.wholesaleMinQuantity) > 10000) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["wholesaleMinQuantity"], message: "Choose a minimum quantity from 2 to 10,000." });
  }
});

type ControlledDialogProps = { controlledOpen?: boolean; onControlledOpenChange?: (open: boolean) => void; hideTrigger?: boolean };

function FoodImageGallery({ images, onChange }: { images: string[]; onChange: (imgs: string[]) => void }) {
  const foodCategories = Array.from(new Set(GHANAIAN_FOOD_PRESETS.map((f) => f.category)));
  const [activeCategory, setActiveCategory] = useState<string>(foodCategories[0]);
  const presetInView = GHANAIAN_FOOD_PRESETS.filter((f) => f.category === activeCategory);

  return (
    <Card className="p-4 space-y-4">
      <div>
        <p className="text-base font-semibold">Product Images</p>
        <p className="text-sm text-muted-foreground">Pick from our Ghanaian food gallery or upload your own photos (max 8).</p>
      </div>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {foodCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${activeCategory === cat ? "bg-primary text-primary-foreground border-primary" : "bg-background text-foreground border-border hover:border-primary/50"}`}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
          {presetInView.map((food) => {
            const alreadyAdded = images.includes(food.url);
            return (
              <button
                key={food.url}
                type="button"
                disabled={alreadyAdded || images.length >= 8}
                onClick={() => { if (!alreadyAdded && images.length < 8) onChange([...images, food.url]); }}
                title={food.name}
                className={`relative aspect-square overflow-hidden rounded-lg border-2 transition-all ${alreadyAdded ? "border-primary opacity-70" : "border-transparent hover:border-primary/60"}`}
              >
                <img src={food.url} alt={food.name} className="h-full w-full object-cover" loading="lazy" />
                <span className="absolute bottom-0 left-0 right-0 bg-black/60 px-1 py-0.5 text-[10px] text-white leading-tight truncate text-center">{food.name}</span>
                {alreadyAdded && (
                  <span className="absolute inset-0 flex items-center justify-center bg-primary/20">
                    <span className="text-primary text-xl font-bold drop-shadow">✓</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <ProductGallery
        images={images}
        onChange={onChange}
        maxImages={8}
        required
        description="Selected photos are shown larger. Rotate Cloudinary images and make any photo the cover image."
      />
    </Card>
  );
}

/**
 * "Add Product" entry point. Phones get the 3-step add-product flow
 * (owner-approved 26 Nov 2026); desktop keeps the full form dialog unchanged.
 * `?action=add` (used by the mobile seller dashboard) opens the flow directly.
 */
function AddProductEntry({ controlledOpen, onControlledOpenChange, hideTrigger }: ControlledDialogProps = {}) {
  const { isMobile } = useMobileDevice();
  const { user } = useAuth();
  const { data: store } = useQuery<Store>({ queryKey: ["/api/stores/my-store"], enabled: !!user?.id });
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = (v: boolean) => { if (onControlledOpenChange) onControlledOpenChange(v); else setInnerOpen(v); };
  useEffect(() => {
    if (!isMobile) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("action") === "add") {
      setOpen(true);
      params.delete("action");
      const qs = params.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
    }
  }, [isMobile]);
  if (!isMobile) return <ProductFormDialog mode="create" />;
  return (
    <>
      {!hideTrigger && (
        <Button data-testid="button-create-product" onClick={() => setOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add Product
        </Button>
      )}
      {user?.id && (
        <MobileAddProductWizard open={open} onClose={() => setOpen(false)} store={store as any} userId={user.id} />
      )}
    </>
  );
}

function ProductFormDialog({ product, mode, controlledOpen, onControlledOpenChange, hideTrigger }: { product?: Product; mode: "create" | "edit" } & ControlledDialogProps) {
  // Phone pages open these from their own menus (controlled), desktop keeps the trigger buttons.
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = (v: boolean) => { if (onControlledOpenChange) onControlledOpenChange(v); else setInnerOpen(v); };
  const [isCustomDeliveryDuration, setIsCustomDeliveryDuration] = useState(false);
  const { toast } = useToast();
  const { user } = useAuth();

  // Fetch seller's store to get storeType
  const { data: store } = useQuery<Store>({
    queryKey: ["/api/stores/my-store"],
    enabled: !!user?.id,
  });

  const { data: platformSettings } = useQuery<PlatformSettingsLite>({
    queryKey: ["/api/platform-settings"],
    enabled: !!user?.id,
  });

  const baseStoreTypeFields = useMemo(
    () => (store?.storeType ? getStoreTypeProductFields(store.storeType) : []),
    [store?.storeType],
  );

  // 3D / AR guidance card visibility: requires the global toggle to be on AND
  // the store to be something other than food (food vendors / restaurants never
  // surface 3D or AR anywhere).
  const platform = usePlatformSettings();
  const isFoodStoreType = store?.storeType === "food_beverages" || store?.storeType === "restaurant";
  const show3DAR = platform.enable3DAR && !isFoodStoreType;

  const variantConfig = useMemo(
    () => getStoreTypeVariantConfig(store?.storeType || null),
    [store?.storeType],
  );

  const { data: freshProduct } = useQuery<Product | null>({
    queryKey: ["/api/products", product?.id, "seller-edit"],
    queryFn: async () => {
      if (!product?.id) return null;
      try {
        const res = await fetch(`/api/seller/products/${product.id}`, {
          credentials: "include",
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Failed to load product");
        return res.json();
      } catch {
        return null;
      }
    },
    enabled: mode === "edit" && open && !!product?.id,
    refetchOnMount: "always",
  });

  const effectiveProduct = freshProduct || product;

  const productSchema = baseProductSchema;
  type ProductFormData = z.infer<typeof productSchema>;

  const buildInitialFormValues = useCallback(
    (sourceProduct?: Product | null): ProductFormData => sourceProduct ? {
      name: sourceProduct.name,
      description: sourceProduct.description,
      price: sourceProduct.price,
      discount: String(sourceProduct.discount ?? 0),
      compareAtPrice: sourceProduct.costPrice || "",
      categoryId: sourceProduct.categoryId || undefined,
      stockQuantity: sourceProduct.stock.toString(),
      wholesaleEnabled: Boolean(sourceProduct.wholesaleEnabled),
      wholesaleMinQuantity: String(sourceProduct.wholesaleMinQuantity || 10),
      tags: sourceProduct.tags?.join(", ") || "",
      images: sourceProduct.images || [],
      videoUrl: sourceProduct.video || "",
      deliveryDuration: (sourceProduct as any).deliveryDuration || "",
      availabilityType: sourceProduct.dynamicFields?.availabilityType === "pre_order" ? "pre_order" : "instant",
      preOrderDeliveryTime: String(sourceProduct.dynamicFields?.preOrderDeliveryTime || ""),
      inStock: true,
      homepageFeatured: Boolean(sourceProduct.dynamicFields?.homepageFeatured),
      homepageNewArrival: Boolean(sourceProduct.dynamicFields?.homepageNewArrival),
      dynamicFields: {
        ...(sourceProduct.dynamicFields || {}),
        storeSpecific: store?.storeType
          ? buildStoreTypeProductDefaults(store.storeType, sourceProduct.dynamicFields?.storeSpecific)
          : sourceProduct.dynamicFields?.storeSpecific || {},
      },
    } : {
      name: "",
      description: "",
      price: "",
      discount: "0",
      compareAtPrice: "",
      categoryId: undefined,
      stockQuantity: "0",
      wholesaleEnabled: false,
      wholesaleMinQuantity: "10",
      tags: "",
      images: [],
      videoUrl: "",
      deliveryDuration: "",
      availabilityType: "",
      preOrderDeliveryTime: "",
      inStock: true,
      homepageFeatured: false,
      homepageNewArrival: false,
      dynamicFields: {
        storeSpecific: store?.storeType ? buildStoreTypeProductDefaults(store.storeType) : {},
      },
    },
    [store?.storeType],
  );

  const form = useForm<ProductFormData>({
    resolver: zodResolver(productSchema),
    defaultValues: buildInitialFormValues(effectiveProduct),
  });
  const initializedSnapshotRef = useRef<string>("");

  const watchedDeliveryDuration = form.watch("deliveryDuration");
  const watchedDynamicFields = form.watch("dynamicFields");
  const selectedCategoryId = form.watch("categoryId");

  // Fetch the currently selected category so we can merge its `productFieldsConfig`
  // (Bolt-style per-cuisine fields like crust / sauce / toppings) into the form.
  // Only meaningful for food vendors — non-food stores don't define category fields.
  const { data: selectedCategoryData } = useQuery<any | null>({
    queryKey: ["/api/categories", selectedCategoryId, "fields"],
    queryFn: async () => {
      if (!selectedCategoryId) return null;
      try {
        const r = await fetch(`/api/categories`, { credentials: "include" });
        if (!r.ok) return null;
        const all = await r.json();
        return Array.isArray(all) ? all.find((c: any) => c.id === selectedCategoryId) : null;
      } catch {
        return null;
      }
    },
    enabled: !!selectedCategoryId && isFoodStoreType,
    staleTime: 5 * 60_000,
  });

  const storeTypeProductFields = useMemo(() => {
    // Phase 8 — category-driven field overrides via `productFieldsConfig`.
    //
    // Merge semantics:
    //   • A cuisine/category field with a NEW name is appended.
    //   • A cuisine/category field that re-uses an existing `name` REPLACES
    //     the base field — so a category can tighten/loosen the base
    //     storeType field (e.g. mark `prepTime` required for Pizza, optional
    //     for Drinks; swap `options` for a localized list).
    //   • A cuisine/category field with `hidden: true` removes the base
    //     field entirely (e.g. drop `caloriesPerPortion` from Sushi).
    const baseByName = new Map(baseStoreTypeFields.map((f) => [f.name, f] as const));
    const cuisineFields: any[] = Array.isArray(selectedCategoryData?.productFieldsConfig)
      ? selectedCategoryData.productFieldsConfig
      : [];
    const hiddenNames = new Set<string>();
    const overrides = new Map<string, any>();
    const additions: any[] = [];
    for (const cf of cuisineFields) {
      if (!cf?.name) continue;
      if (cf.hidden === true) { hiddenNames.add(cf.name); continue; }
      if (baseByName.has(cf.name)) overrides.set(cf.name, cf);
      else additions.push(cf);
    }
    const merged: typeof baseStoreTypeFields = [];
    for (const base of baseStoreTypeFields) {
      if (hiddenNames.has(base.name)) continue;
      merged.push(overrides.has(base.name) ? (overrides.get(base.name) as any) : base);
    }
    for (const add of additions) merged.push(add as any);
    return merged;
  }, [baseStoreTypeFields, selectedCategoryData]);
  const selectedDeliveryPreset = getDeliveryDurationPreset(watchedDeliveryDuration);
  const showCustomDeliveryDurationInput =
    isCustomDeliveryDuration || selectedDeliveryPreset === "custom";

  // Variant management state
  const [productVariants, setProductVariants] = useState<any[]>([]);
  const [showVariantDialog, setShowVariantDialog] = useState(false);
  const [editingVariant, setEditingVariant] = useState<any>(null);
  const [isVariantSubmitting, setIsVariantSubmitting] = useState(false);
  const [activeVariantGroupId, setActiveVariantGroupId] = useState<string | null>(null);
  // Matrix generator — Shopify-style: pick colors + sizes, generate the
  // cross-product of variant rows in one shot instead of N round-trips.
  const [showMatrixDialog, setShowMatrixDialog] = useState(false);
  const [matrixColors, setMatrixColors] = useState("");
  const [matrixSizes, setMatrixSizes] = useState("");
  const [matrixStockEach, setMatrixStockEach] = useState("10");
  const [sizeGuide, setSizeGuide] = useState<SizeGuideData>(() =>
    buildSizeGuideFromSource(effectiveProduct?.dynamicFields?.sizeGuide, []),
  );

  // Fetch variants when editing a product
  const activeProductId = effectiveProduct?.id || product?.id;
  const variantsQueryKey = activeProductId ? [`/api/products/${activeProductId}/variants`] : ["/api/products/variants/none"];

  const { data: existingVariants } = useQuery<any[]>({
    queryKey: variantsQueryKey,
    queryFn: async () => {
      if (!activeProductId) return [];
      return requestSameOriginJson<any[]>("GET", `/api/seller/products/${activeProductId}/variants`);
    },
    enabled: !!activeProductId && open,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: !!activeProductId && open ? 15000 : false,
    staleTime: 0,
  });

  const variantSizeLabels = useMemo(
    () =>
      Array.from(
        new Set(
          productVariants.flatMap((variant) => {
            const normalizedSizes = Array.isArray(variant?.sizes) && variant.sizes.length > 0
              ? variant.sizes
              : splitVariantSizes(variant?.size);
            return normalizedSizes.map((value: unknown) => String(value || "").trim()).filter(Boolean);
          }),
        ),
      ),
    [productVariants],
  );

  useEffect(() => {
    if (mode === "edit" && open) {
      const fallbackVariants = getVariantSummaryFallback(effectiveProduct);
      if (fallbackVariants.length > 0) {
        setProductVariants(fallbackVariants);
      }
    }
  }, [mode, open, effectiveProduct]);

  // Update variants when fetched
  useEffect(() => {
    if (Array.isArray(existingVariants) && existingVariants.length > 0) {
      setProductVariants(sanitizeLoadedVariants(existingVariants));
    } else if (mode === "edit" && Array.isArray(existingVariants) && existingVariants.length === 0) {
      setProductVariants(getVariantSummaryFallback(effectiveProduct));
    } else if (mode === "create" && open && productVariants.length === 0) {
      setProductVariants([]);
    }
  }, [existingVariants, mode, open, productVariants.length, effectiveProduct]);

  useEffect(() => {
    if (!open || !activeProductId) return;

    let cancelled = false;

    const loadVariants = async () => {
      try {
        const latestVariants = await requestSameOriginJson<any[]>("GET", `/api/seller/products/${activeProductId}/variants`);
        if (!cancelled) {
          const normalizedVariants = Array.isArray(latestVariants) ? sanitizeLoadedVariants(latestVariants) : [];
          setProductVariants(normalizedVariants.length > 0 ? normalizedVariants : getVariantSummaryFallback(effectiveProduct));
        }
      } catch {
        if (!cancelled) {
          setProductVariants(getVariantSummaryFallback(effectiveProduct));
        }
      }
    };

    loadVariants();

    return () => {
      cancelled = true;
    };
  }, [open, activeProductId, effectiveProduct]);

  useEffect(() => {
    if (!open) return;
    setSizeGuide(buildSizeGuideFromSource(effectiveProduct?.dynamicFields?.sizeGuide, variantSizeLabels));
  }, [open, effectiveProduct]);

  useEffect(() => {
    if (!open) return;
    setSizeGuide((prev) => buildSizeGuideFromSource(prev, variantSizeLabels));
  }, [open, variantSizeLabels]);

  useEffect(() => {
    if (!open || !store?.storeType) return;

    const currentDynamicFields = watchedDynamicFields || {};
    const normalizedStoreSpecific = buildStoreTypeProductDefaults(
      store.storeType,
      currentDynamicFields.storeSpecific,
    );

    const currentSerialized = JSON.stringify(currentDynamicFields.storeSpecific || {});
    const normalizedSerialized = JSON.stringify(normalizedStoreSpecific);

    if (currentSerialized !== normalizedSerialized) {
      form.setValue(
        "dynamicFields",
        {
          ...currentDynamicFields,
          storeSpecific: normalizedStoreSpecific,
        },
        { shouldDirty: false, shouldTouch: false },
      );
    }
  }, [open, store?.storeType, watchedDynamicFields, form]);

  // Phase 10 — smart-defaults: when creating a new product and a category is
  // picked, restore the dynamic fields the seller submitted on their last
  // product for the same storeType+category. We only fill blanks (don't
  // overwrite anything the seller already typed in this session) so the
  // restore is purely additive.
  const smartDefaultsAppliedRef = useRef<string>("");
  useEffect(() => {
    if (!open || mode !== "create" || !user?.id || !store?.storeType) return;
    const key = `kiyumart.lastProductFields.${user.id}.${store.storeType}.${selectedCategoryId ?? "none"}`;
    if (smartDefaultsAppliedRef.current === key) return; // already applied for this category
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) { smartDefaultsAppliedRef.current = key; return; }
      const cached = JSON.parse(raw) as Record<string, any>;
      if (!cached || typeof cached !== "object") return;
      const current = (form.getValues("dynamicFields") as any)?.storeSpecific || {};
      const merged: Record<string, any> = { ...current };
      let changed = false;
      for (const [k, v] of Object.entries(cached)) {
        const existing = merged[k];
        const isEmpty =
          existing === undefined ||
          existing === null ||
          (typeof existing === "string" && existing.trim() === "") ||
          (Array.isArray(existing) && existing.length === 0);
        if (isEmpty && v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0) && v !== "") {
          merged[k] = v;
          changed = true;
        }
      }
      if (changed) {
        form.setValue(
          "dynamicFields",
          { ...(form.getValues("dynamicFields") as any), storeSpecific: merged },
          { shouldDirty: false, shouldTouch: false },
        );
      }
      smartDefaultsAppliedRef.current = key;
    } catch {
      smartDefaultsAppliedRef.current = key;
    }
  }, [open, mode, user?.id, store?.storeType, selectedCategoryId, form]);

  // Reset form when the dialog first opens, and only hydrate fresher product data
  // while the form is still untouched.
  useEffect(() => {
    if (!open) {
      initializedSnapshotRef.current = "";
      return;
    }

    const sourceProduct = freshProduct || product || null;
    const snapshot = JSON.stringify({
      id: sourceProduct?.id || "create",
      updatedAt: sourceProduct?.updatedAt || "",
      storeType: store?.storeType || "",
    });
    const shouldHydrate =
      !initializedSnapshotRef.current ||
      (!form.formState.isDirty && initializedSnapshotRef.current !== snapshot);

    if (!shouldHydrate) return;

    form.reset(buildInitialFormValues(sourceProduct));
    initializedSnapshotRef.current = snapshot;

    const initialDeliveryDuration = String(sourceProduct?.deliveryDuration || "").trim();
    setIsCustomDeliveryDuration(
      Boolean(initialDeliveryDuration) &&
        !DELIVERY_DURATION_PRESETS.includes(initialDeliveryDuration as any),
    );
  }, [open, freshProduct, product, store?.storeType, form, buildInitialFormValues]);

  const createProductMutation = useMutation({
    mutationFn: async (data: ProductFormData) => {
      if (!user?.id) {
        throw new Error("User not authenticated");
      }

      const normalizedCategoryId = String(data.categoryId || "").trim() || undefined;

      const isFoodStore = store?.storeType === "food_beverages" || store?.storeType === "restaurant";
      const variantsRequired = store?.storeType === "clothing";
      const directStock = Math.max(0, parseInt(data.stockQuantity || "0", 10) || 0);

      const productData: any = {
        name: data.name,
        description: data.description,
        price: data.price,
        discount: Number(data.discount),
        wholesaleEnabled: data.wholesaleEnabled,
        wholesaleMinQuantity: Number(data.wholesaleMinQuantity),
        costPrice: data.compareAtPrice || null,
        categoryId: normalizedCategoryId,
        stock: productVariants.length > 0
          ? resolveProductStockFromVariants(productVariants, directStock)
          : directStock,
        images: resolveProductImagesFromVariants(productVariants, data.images || []),
        video: data.videoUrl || null,
        deliveryDuration: data.deliveryDuration || null,
        sellerId: user.id,
        storeId: store?.id || null,
        dynamicFields: {
          ...buildProductDynamicFieldsPayload(store?.storeType, data.dynamicFields, {
            homepageFeatured: Boolean(data.homepageFeatured),
            homepageNewArrival: Boolean(data.homepageNewArrival),
            availabilityType: data.availabilityType,
            preOrderDeliveryTime: data.availabilityType === "pre_order" ? (data.preOrderDeliveryTime || "").trim() : "",
            sizeGuide,
            variantSummary: buildVariantSummarySnapshotLocal(productVariants),
          }),
        },
      };

      productData.tags = data.tags
        ? data.tags.split(",").map(t => t.trim()).filter(Boolean)
        : [];

      if (productVariants.length === 0 && variantsRequired) {
        throw new Error("Add at least one variant before saving this product");
      }

      return requestSameOriginJson<any>("POST", "/api/products", productData);
    },
    onSuccess: async (createdProduct: any) => {
      // Create variants if any exist
      if (productVariants.length > 0) {
        try {
          for (const variant of productVariants) {
            if (variant.id?.startsWith("temp-")) {
              const { id, ...variantData } = variant;
              await requestSameOriginJson("POST", `/api/products/${createdProduct.id}/variants`, variantData);
            }
          }
        } catch (error: any) {
          console.error("Failed to create variants:", error);
          toast({
            title: "Warning",
            description: "Product created but some variants failed to save",
            variant: "destructive",
          });
        }
      }

      // Phase 10 — cache the last-submitted dynamic fields per seller +
      // storeType + category so the NEXT create call can prefill them. Keeps
      // sellers from re-typing brand, material, prepTime, etc. for every item.
      try {
        const lastSubmitted = form.getValues("dynamicFields") as any;
        const storeSpec = lastSubmitted?.storeSpecific;
        const catId = form.getValues("categoryId");
        if (user?.id && store?.storeType && storeSpec && Object.keys(storeSpec).length > 0) {
          const key = `kiyumart.lastProductFields.${user.id}.${store.storeType}.${catId ?? "none"}`;
          window.localStorage.setItem(key, JSON.stringify(storeSpec));
        }
      } catch { /* localStorage may be unavailable */ }

      toast({
        title: "Success",
        description: "Product created successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/seller/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", "seller", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", "seller-dashboard", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/homepage/featured-products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/homepage/new-arrivals"] });
      setOpen(false);
      form.reset();
      setProductVariants([]);
    },
    onError: async (error: any, variables: ProductFormData) => {
      const isVariantGuard = error?.message === "Add at least one variant before saving this product";
      toast({
        title: isVariantGuard ? "Variant required" : "Failed to save product",
        description: error.message || "Something went wrong",
        variant: "destructive",
      });
      // Attempt draft save for server-side failures (not client-side validation)
      if (!isVariantGuard && user?.id) {
        try {
          const directStock = Math.max(0, parseInt(variables.stockQuantity || "0", 10) || 0);
          await requestSameOriginJson<any>("POST", "/api/products", {
            name: variables.name,
            description: variables.description,
            price: variables.price || "0",
            discount: Number(variables.discount),
            wholesaleEnabled: variables.wholesaleEnabled,
            wholesaleMinQuantity: Number(variables.wholesaleMinQuantity),
            costPrice: variables.compareAtPrice || null,
            stock: productVariants.length > 0 ? resolveProductStockFromVariants(productVariants, directStock) : directStock,
            images: resolveProductImagesFromVariants(productVariants, variables.images || []),
            video: variables.videoUrl || null,
            deliveryDuration: variables.deliveryDuration || null,
            sellerId: user.id,
            storeId: store?.id || null,
            isActive: false,
            dynamicFields: {
              ...(variables.dynamicFields || {}),
              availabilityType: variables.availabilityType,
              preOrderDeliveryTime: variables.availabilityType === "pre_order" ? (variables.preOrderDeliveryTime || "").trim() : "",
            },
            tags: variables.tags ? variables.tags.split(",").map((t: string) => t.trim()).filter(Boolean) : [],
          });
          toast({
            title: "Saved as draft",
            description: "Product saved as an inactive draft. Activate it from your product list when ready.",
          });
          queryClient.invalidateQueries({ queryKey: ["/api/products"] });
          queryClient.invalidateQueries({ queryKey: ["/api/seller/products"] });
          queryClient.invalidateQueries({ queryKey: ["/api/products", "seller", user?.id] });
        } catch {
          // Draft save failed silently — user already has the error toast
        }
      }
    },
  });

  const updateProductMutation = useMutation({
    mutationFn: async (data: ProductFormData) => {
      const normalizedCategoryId = String(data.categoryId || "").trim() || undefined;

      const directStockUpd = Math.max(0, parseInt(data.stockQuantity || "0", 10) || 0);
      const updateData: any = {
        name: data.name,
        description: data.description,
        price: data.price,
        discount: Number(data.discount),
        wholesaleEnabled: data.wholesaleEnabled,
        wholesaleMinQuantity: Number(data.wholesaleMinQuantity),
        costPrice: data.compareAtPrice || null,
        categoryId: normalizedCategoryId,
        stock: productVariants.length > 0
          ? resolveProductStockFromVariants(productVariants, directStockUpd)
          : directStockUpd,
        images: resolveProductImagesFromVariants(productVariants, data.images || effectiveProduct?.images || []),
        video: data.videoUrl || null,
        deliveryDuration: data.deliveryDuration || null,
        dynamicFields: {
          ...buildProductDynamicFieldsPayload(store?.storeType, data.dynamicFields, {
            homepageFeatured: Boolean(data.homepageFeatured),
            homepageNewArrival: Boolean(data.homepageNewArrival),
            availabilityType: data.availabilityType,
            preOrderDeliveryTime: data.availabilityType === "pre_order" ? (data.preOrderDeliveryTime || "").trim() : "",
            sizeGuide,
            variantSummary: buildVariantSummarySnapshotLocal(productVariants),
          }),
        },
      };

      updateData.tags = data.tags
        ? data.tags.split(",").map(t => t.trim()).filter(Boolean)
        : [];

      return requestSameOriginJson<any>("PATCH", `/api/products/${product?.id}`, updateData);
    },
    onSuccess: (updatedProduct: any) => {
      toast({
        title: updatedProduct?.imageCleanupWarning ? "Product updated" : "Success",
        description: updatedProduct?.imageCleanupWarning || "Product updated successfully",
        variant: updatedProduct?.imageCleanupWarning ? "destructive" : "default",
      });
      if (updatedProduct?.id) {
        queryClient.setQueryData(["/api/products", updatedProduct.id], updatedProduct);
        queryClient.setQueryData(["/api/products", updatedProduct.id, "seller-edit"], updatedProduct);
      }
      queryClient.setQueryData<Product[] | undefined>(["/api/products", "seller", user?.id], (current) =>
        Array.isArray(current)
          ? current.map((item) => (item.id === updatedProduct?.id ? { ...item, ...updatedProduct } : item))
          : current,
      );
      queryClient.invalidateQueries({ queryKey: ["/api/products", "seller", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", "seller-dashboard", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/seller/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", product?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", product?.id, "seller-edit"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", updatedProduct?.id, "seller-edit"] });
      queryClient.invalidateQueries({ queryKey: ["/api/homepage/featured-products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/homepage/new-arrivals"] });
      setOpen(false);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to update product",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: ProductFormData) => {
    const variantsRequired = store?.storeType === "clothing";
    if (productVariants.length === 0 && variantsRequired) {
      toast({
        title: "Variant required",
        description: `Add at least one ${variantConfig.groupLabel.toLowerCase()} variant before saving.`,
        variant: "destructive",
      });
      return;
    }

    // Phase 8 — submit-time validation honors category overrides (a category
    // can promote a base field to required or hide it). The merged list
    // `storeTypeProductFields` already reflects those overrides.
    const storeSpecific = (data.dynamicFields as any)?.storeSpecific ?? {};
    for (const field of storeTypeProductFields) {
      if (!field.required) continue;
      const v = storeSpecific[field.name];
      const empty =
        v === undefined ||
        v === null ||
        (typeof v === "string" && v.trim() === "") ||
        (Array.isArray(v) && v.length === 0);
      if (empty) {
        toast({
          title: `${field.label} is required`,
          description: field.description || `Please fill in ${field.label.toLowerCase()} before saving.`,
          variant: "destructive",
        });
        return;
      }
    }
    if (mode === "create") {
      createProductMutation.mutate(data);
    } else {
      updateProductMutation.mutate(data);
    }
  };

  // Variant management functions
  const handleCreateVariant = async (variantData: any) => {
    try {
      setIsVariantSubmitting(true);
      setActiveVariantGroupId(null);
      const normalizedSizes = Array.isArray(variantData?.sizes)
        ? variantData.sizes.map((value: unknown) => String(value || "").trim()).filter(Boolean)
        : [String(variantData?.size || "").trim()].filter(Boolean);
      if (normalizedSizes.length === 0) {
        throw new Error("Add at least one size before saving this variant");
      }
      const perSizeStock = Boolean(variantData?.perSizeStock);
      const sizeStocks =
        variantData?.sizeStocks && typeof variantData.sizeStocks === "object"
          ? variantData.sizeStocks
          : {};

      if (!product?.id) {
        const nextVariants = perSizeStock
          ? normalizedSizes.map((size: string, index: number) => ({
              ...variantData,
              size,
              stock: Math.max(0, parseInt(String(sizeStocks[size] ?? 0), 10) || 0),
              originalStock: Math.max(0, parseInt(String(sizeStocks[size] ?? 0), 10) || 0),
              id: `temp-${Date.now()}-${index}`,
            }))
          : [{
              ...variantData,
              size: normalizedSizes.join(", "),
              originalStock: Math.max(0, Number(variantData?.stock) || 0),
              id: `temp-${Date.now()}`,
            }];
        setProductVariants((prev) => [...prev, ...nextVariants]);
        setShowVariantDialog(false);
        setEditingVariant(null);
        return;
      }

      const createdVariants = perSizeStock
        ? await Promise.all(
            normalizedSizes.map(async (size: string) => {
              return requestSameOriginJson<any>("POST", `/api/products/${product.id}/variants`, {
                ...variantData,
                size,
                stock: Math.max(0, parseInt(String(sizeStocks[size] ?? 0), 10) || 0),
              });
            }),
          )
        : [
            await requestSameOriginJson<any>("POST", `/api/products/${product.id}/variants`, {
                ...variantData,
                size: normalizedSizes.join(", "),
            }),
          ];
      const latestVariants = await requestSameOriginJson<any[]>("GET", `/api/seller/products/${product.id}/variants`);
      setProductVariants(Array.isArray(latestVariants) ? sanitizeLoadedVariants(latestVariants) : createdVariants);
      queryClient.invalidateQueries({ queryKey: [`/api/products/${product.id}/variants`] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", product.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", "seller", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", "seller-dashboard", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/seller/products"] });
      setShowVariantDialog(false);
      setEditingVariant(null);
      toast({
        title: "Success",
        description: "Variant created successfully",
      });
    } catch (error: any) {
      toast({ title: "Error", description: error.message || "Failed to create variant", variant: "destructive" });
    } finally {
      setActiveVariantGroupId(null);
      setIsVariantSubmitting(false);
    }
  };

  const handleUpdateVariant = async (variantData: any) => {
    try {
      if (!editingVariant) return;
      setIsVariantSubmitting(true);
      setActiveVariantGroupId(editingVariant.id);

      const normalizedSizes = Array.isArray(variantData?.sizes)
        ? variantData.sizes.map((value: unknown) => String(value || "").trim()).filter(Boolean)
        : [String(variantData?.size || "").trim()].filter(Boolean);
      if (normalizedSizes.length === 0) {
        throw new Error("Add at least one size before updating this variant");
      }
      const perSizeStock = Boolean(variantData?.perSizeStock);
      const sizeStocks =
        variantData?.sizeStocks && typeof variantData.sizeStocks === "object"
          ? variantData.sizeStocks
          : {};

      // In create mode (no product ID yet), update local state directly
      if (!product?.id) {
        const groupVariantIds = new Set(
          (Array.isArray(editingVariant?.variants) && editingVariant.variants.length > 0
            ? editingVariant.variants
            : [editingVariant.primaryVariant || editingVariant]
          ).map((v: any) => v?.id),
        );
        const updatedLocal = perSizeStock
          ? normalizedSizes.map((size: string, idx: number) => ({
              ...variantData,
              size,
              stock: Math.max(0, parseInt(String(sizeStocks[size] ?? 0), 10) || 0),
              originalStock: Math.max(0, parseInt(String(sizeStocks[size] ?? 0), 10) || 0),
              id: `temp-${Date.now()}-${idx}`,
            }))
          : [{
              ...variantData,
              size: normalizedSizes.join(", "),
              originalStock: Math.max(0, Number(variantData?.stock) || 0),
              id: editingVariant?.primaryVariant?.id || editingVariant?.id || `temp-${Date.now()}`,
            }];
        setProductVariants((prev) => [
          ...prev.filter((v) => !groupVariantIds.has(v?.id)),
          ...updatedLocal,
        ]);
        setShowVariantDialog(false);
        setEditingVariant(null);
        toast({ title: "Variant updated" });
        return;
      }

      const existingVariants = Array.isArray(editingVariant?.variants) && editingVariant.variants.length > 0
        ? editingVariant.variants
        : [editingVariant.primaryVariant || editingVariant];

      if (!perSizeStock) {
        const keeper = existingVariants[0];
        await requestSameOriginJson("PUT", `/api/products/${product.id}/variants/${keeper.id}`, {
          ...variantData,
          size: normalizedSizes.join(", "),
        });

        if (existingVariants.length > 1) {
          for (const variant of existingVariants.slice(1)) {
            await requestSameOriginJson("DELETE", `/api/products/${product.id}/variants/${variant.id}`);
          }
        }
      } else {
        const existingBySize = new Map<string, any>(
          existingVariants.map((variant: any) => [normalizeVariantOptionKey(variant?.size), variant]),
        );
        const desiredSizes = new Set(normalizedSizes.map((size: string) => normalizeVariantOptionKey(size)));

        for (const size of normalizedSizes) {
          const existing = existingBySize.get(normalizeVariantOptionKey(size));
          const nextStock = Math.max(0, parseInt(String(sizeStocks[size] ?? 0), 10) || 0);
          if (existing) {
            await requestSameOriginJson("PUT", `/api/products/${product.id}/variants/${existing.id}`, {
              ...variantData,
              size,
              stock: nextStock,
            });
            existingBySize.delete(normalizeVariantOptionKey(size));
          } else {
            await requestSameOriginJson("POST", `/api/products/${product.id}/variants`, {
              ...variantData,
              size,
              stock: nextStock,
            });
          }
        }

        for (const variant of Array.from(existingBySize.values()).filter(
          (variant: any) => !desiredSizes.has(normalizeVariantOptionKey(variant?.size)),
        ) as any[]) {
          await requestSameOriginJson("DELETE", `/api/products/${product.id}/variants/${variant.id}`);
        }
      }

      const latestVariants = await requestSameOriginJson<any[]>("GET", `/api/seller/products/${product.id}/variants`);
      setProductVariants(Array.isArray(latestVariants) ? sanitizeLoadedVariants(latestVariants) : []);
      queryClient.invalidateQueries({ queryKey: [`/api/products/${product.id}/variants`] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", product.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", "seller", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", "seller-dashboard", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/seller/products"] });
      setShowVariantDialog(false);
      setEditingVariant(null);
      toast({ title: "Success", description: "Variant updated successfully" });
    } catch (error: any) {
      toast({ title: "Error", description: error.message || "Failed to update variant", variant: "destructive" });
    } finally {
      setActiveVariantGroupId(null);
      setIsVariantSubmitting(false);
    }
  };

  const handleDeleteVariant = async (variantId: string) => {
    try {
      if (!product?.id) {
        setProductVariants((prev) => prev.filter((v) => v.id !== variantId));
        return;
      }

      await requestSameOriginJson("DELETE", `/api/products/${product.id}/variants/${variantId}`);
      const latestVariants = await requestSameOriginJson<any[]>("GET", `/api/seller/products/${product.id}/variants`);
      setProductVariants(Array.isArray(latestVariants) ? sanitizeLoadedVariants(latestVariants) : []);
      queryClient.invalidateQueries({ queryKey: [`/api/products/${product.id}/variants`] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", product.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", "seller", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", "seller-dashboard", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/seller/products"] });
      toast({ title: "Success", description: "Variant deleted successfully" });
    } catch (error: any) {
      toast({ title: "Error", description: error.message || "Failed to delete variant", variant: "destructive" });
    }
  };

  const handleDeleteVariantGroup = async (variantsToDelete: any[]) => {
    try {
      if (!variantsToDelete.length) return;

      if (!product?.id) {
        const ids = new Set(variantsToDelete.map((variant) => variant.id));
        setProductVariants((prev) => prev.filter((variant) => !ids.has(variant.id)));
        return;
      }

      for (const variant of variantsToDelete) {
        await requestSameOriginJson("DELETE", `/api/products/${product.id}/variants/${variant.id}`);
      }

      const latestVariants = await requestSameOriginJson<any[]>("GET", `/api/seller/products/${product.id}/variants`);
      setProductVariants(Array.isArray(latestVariants) ? sanitizeLoadedVariants(latestVariants) : []);
      queryClient.invalidateQueries({ queryKey: [`/api/products/${product.id}/variants`] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", product.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", "seller", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/products", "seller-dashboard", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["/api/seller/products"] });
      toast({
        title: "Success",
        description: "Variant deleted successfully",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to delete variant",
        variant: "destructive",
      });
    }
  };

  const isLoading = createProductMutation.isPending || updateProductMutation.isPending;
  const groupedVariants = useMemo(() => {
    const groups = new Map<string, any[]>();
    for (const variant of productVariants) {
      const key = normalizeVariantColor(variant?.color) || `variant-${variant?.id}`;
      const current = groups.get(key) || [];
      current.push(variant);
      groups.set(key, current);
    }

    return Array.from(groups.values()).map((variants) => {
      const primaryVariant = variants[0];
      const usesPerSizeStock =
        variants.length > 1 &&
        variants.every((variant) => splitVariantSizes(variant?.size).length <= 1);
      const sizes = Array.from(
        new Set(
          variants.flatMap((variant) => splitVariantSizes(variant?.size)),
        ),
      );
      const totalStock = usesPerSizeStock
        ? variants.reduce((sum, variant) => sum + (Number(variant?.stock) || 0), 0)
        : variants.reduce(
            (max, variant) => Math.max(max, Number(variant?.stock) || 0),
            0,
          );
      const originalStock = usesPerSizeStock
        ? variants.reduce((sum, variant) => sum + (Number(variant?.originalStock ?? variant?.stock) || 0), 0)
        : variants.reduce(
            (max, variant) => Math.max(max, Number(variant?.originalStock ?? variant?.stock) || 0),
            0,
          );
      const imageCount = getVariantImages(primaryVariant).length;
      const sizeStockMap = Object.fromEntries(
        variants.flatMap((variant) =>
          splitVariantSizes(variant?.size).map((size) => [size, Number(variant?.stock) || 0]),
        ),
      );

      return {
        id: primaryVariant?.id,
        color: primaryVariant?.color || "-",
        sizes,
        sizeCount: sizes.length,
        imageCount,
        stock: totalStock,
        originalStock,
        remainingStock: totalStock,
        perSizeStock: usesPerSizeStock,
        sizeStockMap,
        variants,
        primaryVariant,
      };
    });
  }, [productVariants]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!hideTrigger && (
      <DialogTrigger asChild>
        {mode === "create" ? (
          <Button data-testid="button-create-product">
            <Plus className="mr-2 h-4 w-4" />
            Add Product
          </Button>
        ) : (
          <Button 
            variant="secondary" 
            size="icon"
            className="h-7 w-7 border border-border/80 bg-background/95 shadow-sm backdrop-blur-sm hover:bg-background"
            data-testid={`button-edit-${product?.id}`}
          >
            <Edit className="h-4 w-4" />
          </Button>
        )}
      </DialogTrigger>
      )}
      <DialogContent className="w-[min(96vw,72rem)] max-w-4xl max-h-[92vh] overflow-y-auto overflow-x-hidden">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add New Product" : "Edit Product"}</DialogTitle>
          <DialogDescription>
            {mode === "create" ? "Add a new product to your store" : "Update product information"}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Product Name *</FormLabel>
                  <FormControl>
                    <Input placeholder="Elegant Black Abaya" {...field} data-testid="input-product-name" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description *</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="Describe your product..." 
                      {...field} 
                      data-testid="input-product-description"
                      rows={4}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="availabilityType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Product Availability *</FormLabel>
                  <FormControl>
                    <Select value={field.value || ""} onValueChange={field.onChange}>
                      <SelectTrigger data-testid="select-product-availability">
                        <SelectValue placeholder="Choose instant or pre-order" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="instant">Instant — ready in Ghana, usually within a week</SelectItem>
                        <SelectItem value="pre_order">Pre-order — needs making or importing</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormControl>
                  <FormDescription>
                    Choose Pre-order for items not available at hand. Custom items needing sewing or importing and taking more than a week must be Pre-order.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {form.watch("availabilityType") === "pre_order" && (
              <FormField
                control={form.control}
                name="preOrderDeliveryTime"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Pre-order Delivery Estimate *</FormLabel>
                    <FormControl>
                      <Textarea
                        rows={3}
                        placeholder="e.g. Usually takes 2–3 weeks to arrive in Ghana based on our previous shipments."
                        {...field}
                        data-testid="input-preorder-delivery-estimate"
                      />
                    </FormControl>
                    <FormDescription>
                      Give an estimate for delivery to Ghana based on your past shipping or production experience. Pre-orders are limited to the stock quantity you enter.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="price"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Price *</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" placeholder="299.99" {...field} data-testid="input-product-price" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="discount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Discount (%)</FormLabel>
                    <FormControl>
                      <Input type="number" min="0" max="99" step="1" placeholder="0" {...field} data-testid="input-product-discount" />
                    </FormControl>
                    <FormDescription>Applied to the selling price; buyers see the original price crossed out.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="compareAtPrice"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Was Price / Seller Cost (Optional)</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" placeholder="349.99" {...field} data-testid="input-product-compare-price" />
                    </FormControl>
                    <FormDescription>Shown to buyers crossed out when higher than the sale price.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="rounded-xl border border-border p-4">
              <FormField
                control={form.control}
                name="wholesaleEnabled"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between gap-4 space-y-0">
                    <div className="space-y-1">
                      <FormLabel>Offer wholesale quotes</FormLabel>
                      <FormDescription>Let buyers request a custom total price for larger quantities.</FormDescription>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-product-wholesale" />
                    </FormControl>
                  </FormItem>
                )}
              />
              {form.watch("wholesaleEnabled") && (
                <FormField
                  control={form.control}
                  name="wholesaleMinQuantity"
                  render={({ field }) => (
                    <FormItem className="mt-4 max-w-xs">
                      <FormLabel>Minimum wholesale quantity</FormLabel>
                      <FormControl>
                        <Input type="number" min="2" max="10000" step="1" inputMode="numeric" {...field} data-testid="input-wholesale-min-quantity" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="categoryId"
                render={({ field }) => (
                  <FormItem>
                    <CategorySelect
                      value={field.value}
                      onValueChange={field.onChange}
                      storeType={store?.storeType}
                      label="Category"
                      required={false}
                      testId="select-category"
                    />
                    <div className="pt-2">
                      <RequestCategoryDialog storeType={store?.storeType} />
                    </div>
                    <div className="pt-3">
                      <SellerCategoryRequestList storeType={store?.storeType} />
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

            <FormField
              control={form.control}
              name="deliveryDuration"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Delivery Duration *</FormLabel>
                  <FormControl>
                    <div className="space-y-3">
                      <Select
                        value={showCustomDeliveryDurationInput ? "custom" : selectedDeliveryPreset}
                        onValueChange={(value) => {
                          if (value === "custom") {
                            setIsCustomDeliveryDuration(true);
                            field.onChange("");
                            return;
                          }
                          setIsCustomDeliveryDuration(false);
                          field.onChange(value);
                        }}
                      >
                        <SelectTrigger data-testid="select-delivery-duration-preset">
                          <SelectValue placeholder="Choose a delivery duration" />
                        </SelectTrigger>
                        <SelectContent>
                          {DELIVERY_DURATION_PRESETS.map((option) => (
                            <SelectItem key={option} value={option}>
                              {option}
                            </SelectItem>
                          ))}
                          <SelectItem value="custom">Custom duration</SelectItem>
                        </SelectContent>
                      </Select>

                      {showCustomDeliveryDurationInput && (
                        <Input
                          placeholder="e.g. 3 days or 4-6 business days"
                          {...field}
                          data-testid="input-delivery-duration"
                        />
                      )}
                    </div>
                  </FormControl>
                  <FormDescription>
                    Pick a preset or enter the exact custom delivery duration that will show on the product page.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            </div>

            {store?.storeType && storeTypeProductFields.length > 0 && (() => {
              // Phase 7: progressive disclosure — required fields show up
              // front, optional ones tuck under a "Add more details" toggle
              // so the form never overwhelms new sellers.
              const requiredFields = storeTypeProductFields.filter((f) => f.required);
              const optionalFields = storeTypeProductFields.filter((f) => !f.required);
              const renderField = (field: typeof storeTypeProductFields[number]) => {
                const isWideField = field.type === "textarea" || field.type === "multiselect";
                return (
                  <div
                    key={field.name}
                    className={isWideField ? "md:col-span-2" : ""}
                  >
                    <DynamicFieldRenderer
                      field={field}
                      form={form}
                      basePath="dynamicFields.storeSpecific"
                    />
                  </div>
                );
              };

              return (
                <Card className="p-4 sm:p-5">
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold">
                      {getStoreTypeLabel(store.storeType)} Product Details
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Required details first. Optional fields are tucked below.
                    </p>
                  </div>

                  {requiredFields.length > 0 && (
                    <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                      {requiredFields.map(renderField)}
                    </div>
                  )}

                  {optionalFields.length > 0 && (
                    <details className="group mt-4 rounded-lg border bg-muted/30 p-4">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-4">
                        <div>
                          <h4 className="font-medium text-sm">Add more details (optional)</h4>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {optionalFields.length} extra field{optionalFields.length === 1 ? "" : "s"} buyers may find useful.
                          </p>
                        </div>
                        <span className="text-xs font-medium text-primary transition-opacity group-open:hidden">Show</span>
                        <span className="hidden text-xs font-medium text-primary group-open:inline">Hide</span>
                      </summary>
                      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                        {optionalFields.map(renderField)}
                      </div>
                    </details>
                  )}
                </Card>
              );
            })()}

            {/* Food/restaurant: product image gallery + Ghanaian food preset picker */}
            {(store?.storeType === "food_beverages" || store?.storeType === "restaurant") && (
              <FoodImageGallery
                images={form.watch("images") || []}
                onChange={(imgs) => form.setValue("images", imgs, { shouldValidate: true })}
              />
            )}
            {!["food_beverages", "restaurant", "clothing"].includes(String(store?.storeType || "")) &&
              !productVariants.some((variant) => getVariantImages(variant).length > 0) && (
              <ProductGallery
                images={form.watch("images") || []}
                onChange={(imgs) => form.setValue("images", imgs, { shouldValidate: true })}
                maxImages={8}
                required
                description="Choose product photos, rotate Cloudinary images, and set the cover image. For products with variants, edit each variant's photos in its variant settings."
              />
            )}
            {!["food_beverages", "restaurant", "clothing"].includes(String(store?.storeType || "")) &&
              productVariants.some((variant) => getVariantImages(variant).length > 0) && (
                <p className="text-sm text-muted-foreground">
                  This product gallery is sourced from variant photos. Edit the variant photos below to change the product images and cover.
                </p>
              )}

            {/* 360° Photo Guidance — multi-angle uploads unlock free 3D rotation.
                Hidden when the platform 3D/AR toggle is off OR the store is a food vendor. */}
            {show3DAR && (
              <Card className="p-4 border-primary/30 bg-primary/5">
                <div className="flex items-start gap-3">
                  <div className="h-10 w-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center flex-shrink-0">
                    <span className="text-xl">📸</span>
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="font-semibold text-foreground">
                      Get free 3D rotation &amp; AR — shoot all angles
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      Upload <strong>4&nbsp;or&nbsp;more photos</strong> of the same product from different angles
                      (front, sides, back, top, in-use). Buyers will be able to <strong>drag to rotate</strong> a true
                      360° view and place the product in their room with <strong>AR</strong>. Each photo is auto-enhanced
                      (denoised &amp; sharpened) for an ultra-realistic look — at no cost to you.
                    </p>
                    <ul className="text-xs text-muted-foreground/90 list-disc pl-4 mt-1 space-y-0.5">
                      <li>Keep the camera at the same distance for every shot.</li>
                      <li>Use a plain background and even lighting (sunlight near a window works).</li>
                      <li>Rotate the product, not the camera — that gives the smoothest 360° feel.</li>
                      <li>Tip: 8 photos taken every 45° around the product is the sweet spot.</li>
                    </ul>
                  </div>
                </div>
              </Card>
            )}


            <FormField
              control={form.control}
              name="tags"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tags (comma-separated)</FormLabel>
                  <FormControl>
                    <Input placeholder="modest, elegant, formal" {...field} data-testid="input-product-tags" />
                  </FormControl>
                  <FormDescription>Enter tags separated by commas</FormDescription>
                  <FormMessage />
                </FormItem>
                )}
              />

            <Card className="p-4">
              <details className="group" open={Boolean(form.watch("homepageFeatured") || form.watch("homepageNewArrival"))}>
                <summary className="flex cursor-pointer list-none items-start justify-between gap-4">
                  <div>
                    <h3 className="font-semibold">Homepage Display</h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Show or hide this product in the homepage sections.
                    </p>
                  </div>
                  <span className="text-sm text-muted-foreground transition-opacity group-open:hidden">Show</span>
                  <span className="hidden text-sm text-muted-foreground transition-opacity group-open:inline">Hide</span>
                </summary>

                <div className="mt-4 space-y-4">
                  <FormField
                    control={form.control}
                    name="homepageFeatured"
                    render={({ field }) => (
                      <FormItem className="flex items-center justify-between rounded-lg border p-4">
                        <div className="space-y-1">
                          <FormLabel>Featured Product</FormLabel>
                          <FormDescription>Show this product in the homepage featured section.</FormDescription>
                        </div>
                        <FormControl>
                          <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-homepage-featured" />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="homepageNewArrival"
                    render={({ field }) => (
                      <FormItem className="flex items-center justify-between rounded-lg border p-4">
                        <div className="space-y-1">
                          <FormLabel>New Arrival</FormLabel>
                          <FormDescription>Show this product in the homepage new arrivals section.</FormDescription>
                        </div>
                        <FormControl>
                          <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-homepage-new-arrival" />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>
              </details>
            </Card>

            {store?.storeType !== "food_beverages" && (
              <FormField
                control={form.control}
                name="videoUrl"
                render={({ field }) => (
                  <FormItem>
                    <ProductVideoField
                      value={field.value || ""}
                      onChange={field.onChange}
                      required={false}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {/* Product Variants Management — hidden for food/restaurant stores.
                Food sellers use product_modifiers (add-ons) and pricing per portion
                via the dedicated food detail page instead of inventory variants. */}
            {store?.storeType !== "food_beverages" && store?.storeType !== "restaurant" && (<>
            <Card className="p-4">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-lg font-semibold">
                    Product Variants
                    {store?.storeType !== "clothing" && (
                      <span className="ml-2 text-sm font-normal text-muted-foreground">(Optional)</span>
                    )}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {store?.storeType !== "clothing"
                      ? `${variantConfig.sectionDescription} Skip this section if your product has a single option — just set the stock quantity above.`
                      : variantConfig.sectionDescription}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isVariantSubmitting}
                    onClick={() => {
                      setMatrixColors("");
                      setMatrixSizes("");
                      setMatrixStockEach("10");
                      setShowMatrixDialog(true);
                    }}
                    data-testid="button-generate-variants"
                    title="Pick colors and sizes once — we'll create every combination"
                  >
                    <span className="text-base mr-1">⚡</span>
                    Generate variants
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isVariantSubmitting}
                    onClick={() => {
                      setEditingVariant(null);
                      setShowVariantDialog(true);
                    }}
                    data-testid="button-add-variant"
                  >
                    {isVariantSubmitting && !editingVariant ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4 mr-2" />
                    )}
                    Add Variant
                  </Button>
                </div>
              </div>

              {groupedVariants.length > 0 && (
                <div className="space-y-2">
                  <div className="grid grid-cols-[1.5fr_1.6fr_0.7fr_0.8fr_0.9fr_0.9fr] gap-4 text-sm font-medium text-muted-foreground border-b pb-2">
                    <div>{variantConfig.groupLabel}</div>
                    <div>{variantConfig.optionsLabel}</div>
                    <div className="text-center">Images</div>
                    <div className="text-center">Original</div>
                    <div className="text-center">Remaining</div>
                    <div className="text-center">Actions</div>
                  </div>
                  {groupedVariants.map((variantGroup) => (
                    <div key={variantGroup.id} className="grid grid-cols-[1.5fr_1.6fr_0.7fr_0.8fr_0.9fr_0.9fr] gap-4 text-sm items-center py-2 border-b">
                      <div className="min-w-0 flex items-center gap-2">
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-border shadow-sm"
                          style={{ backgroundColor: variantGroup.color || "#9ca3af" }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{variantGroup.color}</span>
                      </div>
                      <div className="min-w-0">
                        <p className="truncate">{variantGroup.sizes.join(", ")}</p>
                        {variantGroup.sizeCount > 1 ? (
                          <p className="text-xs text-muted-foreground">
                            {variantGroup.sizeCount} sizes
                            {variantGroup.perSizeStock ? " • stock per size" : ""}
                          </p>
                        ) : null}
                      </div>
                      <div className="text-center">{variantGroup.imageCount}</div>
                      <div className="text-center">{variantGroup.originalStock}</div>
                      <div className="text-center">
                        {variantGroup.remainingStock <= 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 text-red-700 px-2 py-0.5 text-xs font-semibold dark:bg-red-950/40 dark:text-red-300">
                            Out of stock
                          </span>
                        ) : variantGroup.remainingStock <= 5 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 px-2 py-0.5 text-xs font-semibold dark:bg-amber-950/40 dark:text-amber-300">
                            {variantGroup.remainingStock} left
                          </span>
                        ) : (
                          variantGroup.remainingStock
                        )}
                      </div>
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isVariantSubmitting}
                          onClick={() => {
                            setEditingVariant(variantGroup);
                            setShowVariantDialog(true);
                          }}
                          data-testid={`button-edit-variant-${variantGroup.id}`}
                        >
                          {isVariantSubmitting && activeVariantGroupId === variantGroup.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Edit className="h-3 w-3" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isVariantSubmitting}
                          onClick={() => handleDeleteVariantGroup(variantGroup.variants)}
                          data-testid={`button-delete-variant-${variantGroup.id}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {productVariants.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  <Package className="h-12 w-12 mx-auto mb-2 opacity-50" />
                  <p>{variantConfig.emptyStateLabel}</p>
                  <p className="text-sm">{variantConfig.emptyStateDescription}</p>
                </div>
              )}
            </Card>

            {variantConfig.supportsSizeGuide ? (
              <SizeGuideEditor
                title={variantConfig.sizeGuideLabel}
                sizeGuide={sizeGuide}
                availableSizes={variantSizeLabels}
                onChange={setSizeGuide}
              />
            ) : null}
            </>)}

            <div className="flex justify-end gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setOpen(false);
                  form.reset();
                }}
                data-testid="button-cancel-product"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isLoading}
                data-testid="button-submit-product"
              >
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {mode === "create" ? "Create Product" : "Update Product"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>

      {/* Variant Management Dialog */}
      <Dialog
        open={showVariantDialog}
        onOpenChange={(nextOpen) => {
          if (isVariantSubmitting) return;
          setShowVariantDialog(nextOpen);
          if (!nextOpen) {
            setEditingVariant(null);
          }
        }}
      >
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingVariant ? "Edit Variant" : "Add Variant"}</DialogTitle>
            <DialogDescription>
              {editingVariant ? "Update variant details" : "Create a new product variant"}
            </DialogDescription>
          </DialogHeader>

          <VariantForm
            variant={editingVariant}
            isEditing={Boolean(editingVariant)}
            allowSharedStockOption={platformSettings?.allowSharedVariantColorStock === true}
            variantConfig={variantConfig}
            isSubmitting={isVariantSubmitting}
            onSubmit={editingVariant ? handleUpdateVariant : handleCreateVariant}
            onCancel={() => {
              if (isVariantSubmitting) return;
              setShowVariantDialog(false);
              setEditingVariant(null);
            }}
          />
        </DialogContent>
      </Dialog>

      {/* Matrix generator — Shopify-style. Pick colors + sizes once, we
          create the full cross-product of variant rows in one click. */}
      <Dialog open={showMatrixDialog} onOpenChange={setShowMatrixDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Generate variants</DialogTitle>
            <DialogDescription>
              List your {variantConfig.primaryLabel.toLowerCase()}s and{" "}
              {variantConfig.secondaryLabel.toLowerCase()}s separated by commas. We'll create
              every combination as a fresh variant — you can fill images and stock per row after.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">{variantConfig.primaryLabel}s (comma-separated)</Label>
              <Input
                value={matrixColors}
                onChange={(e) => setMatrixColors(e.target.value)}
                placeholder={variantConfig.primaryPlaceholder}
                data-testid="matrix-colors"
              />
            </div>
            <div>
              <Label className="text-xs">{variantConfig.secondaryLabel}s (comma-separated, optional)</Label>
              <Input
                value={matrixSizes}
                onChange={(e) => setMatrixSizes(e.target.value)}
                placeholder={variantConfig.secondaryPlaceholder}
                data-testid="matrix-sizes"
              />
            </div>
            <div>
              <Label className="text-xs">Stock per variant</Label>
              <Input
                value={matrixStockEach}
                onChange={(e) => setMatrixStockEach(e.target.value)}
                type="number"
                min={0}
                data-testid="matrix-stock"
              />
            </div>
            {(() => {
              const colors = matrixColors.split(",").map((s) => s.trim()).filter(Boolean);
              const sizes = matrixSizes.split(",").map((s) => s.trim()).filter(Boolean);
              const total = colors.length * (sizes.length || 1);
              return (
                <p className="text-xs text-muted-foreground">
                  Will create <span className="font-semibold">{total}</span> variant
                  {total !== 1 ? "s" : ""}{" "}
                  {colors.length > 0 ? `(${colors.length} × ${sizes.length || 1})` : ""}.
                </p>
              );
            })()}
            <div className="flex gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setShowMatrixDialog(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="flex-1"
                disabled={!matrixColors.trim()}
                onClick={() => {
                  const colors = matrixColors.split(",").map((s) => s.trim()).filter(Boolean);
                  const sizes = matrixSizes.split(",").map((s) => s.trim()).filter(Boolean);
                  const stockEach = Math.max(0, parseInt(matrixStockEach || "0", 10) || 0);
                  if (colors.length === 0) return;
                  const sizeList = sizes.length > 0 ? sizes : [""];
                  const generated: any[] = [];
                  for (const c of colors) {
                    for (const s of sizeList) {
                      generated.push({
                        id: `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                        color: c,
                        size: s,
                        sizes: s ? [s] : [],
                        images: [],
                        stock: stockEach,
                        originalStock: stockEach,
                        priceAdjustment: "0",
                      });
                    }
                  }
                  setProductVariants((prev) => [...prev, ...generated]);
                  setShowMatrixDialog(false);
                  toast({
                    title: `${generated.length} variant${generated.length !== 1 ? "s" : ""} created`,
                    description: "Open each row to add images and tweak stock.",
                  });
                }}
                data-testid="matrix-confirm"
              >
                Generate
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

    </Dialog>
  );
}

function RequestCategoryDialog({ storeType }: { storeType?: StoreType }) {
  const [open, setOpen] = useState(false);
  const { toast } = useToast();

  const form = useForm<z.infer<typeof requestCategorySchema>>({
    resolver: zodResolver(requestCategorySchema),
    defaultValues: {
      name: "",
      slug: "",
      description: "",
      image: "",
    },
  });

  const requestCategoryMutation = useMutation({
    mutationFn: async (data: z.infer<typeof requestCategorySchema>) => {
      const response = await apiRequest("POST", "/api/seller/categories/request", data);
      return response.json();
    },
    onSuccess: (payload: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/categories"] });
      queryClient.invalidateQueries({ queryKey: ["/api/categories", "active"] });
      queryClient.invalidateQueries({ queryKey: ["/api/seller/category-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/notifications"] });
      setOpen(false);
      form.reset();
      toast({
        title: "Category request submitted",
        description: payload?.message || "An admin must approve it before it appears on the homepage.",
      });
    },
    onError: (error: any) => {
      let description = error?.message || "Could not submit category request";
      const normalized = String(description).replace(/^\d+:\s*/, "");
      try {
        const parsed = JSON.parse(normalized);
        description = parsed?.error || description;
      } catch {
        description = normalized;
      }
      toast({
        title: "Request failed",
        description,
        variant: "destructive",
      });
    },
  });

  const handleNameChange = (name: string) => {
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .trim();
    form.setValue("slug", slug);
  };

  const handleRequestSubmit = form.handleSubmit((data) => {
    requestCategoryMutation.mutate(data);
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" disabled={!storeType} data-testid="button-request-category">
          <Plus className="mr-2 h-4 w-4" />
          Request Category
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Request New Category</DialogTitle>
          <DialogDescription>
            {storeType
              ? `This request will be submitted for ${storeType.replace(/_/g, " ")} stores and will stay hidden until an admin approves it.`
              : "Your store type must be configured before you can request a category."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <div className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Category Name</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder="e.g. Prayer Mats"
                      onChange={(e) => {
                        field.onChange(e);
                        handleNameChange(e.target.value);
                      }}
                      data-testid="input-request-category-name"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="slug"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Slug</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="prayer-mats" data-testid="input-request-category-slug" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea {...field} value={field.value || ""} rows={3} placeholder="Short note for review" data-testid="input-request-category-description" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="image"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Category Image (Optional)</FormLabel>
                  <FormControl>
                    <MediaUploadInput
                      id="seller-category-image"
                      label=""
                      value={field.value || ""}
                      onChange={field.onChange}
                      accept="image"
                      placeholder="https://example.com/category-image.jpg"
                      description="If you leave this empty, a default image for your store type will be used automatically."
                      mediaCategory="category"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => void handleRequestSubmit()}
                disabled={requestCategoryMutation.isPending || !storeType}
                data-testid="button-submit-category-request"
              >
                {requestCategoryMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Submit Request
              </Button>
            </div>
          </div>
        </Form>
      </DialogContent>

    </Dialog>
  );
}

function SellerCategoryRequestList({ storeType }: { storeType?: StoreType }) {
  const { data: requests = [], isLoading } = useQuery<SellerCategoryRequest[]>({
    queryKey: ["/api/seller/category-requests"],
    queryFn: async () => {
      const data = await fetchApiJson<SellerCategoryRequest[]>("/api/seller/category-requests");
      return Array.isArray(data) ? data : [];
    },
    enabled: !!storeType,
  });

  const [dismissedRequestIds, setDismissedRequestIds] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const stored = window.localStorage.getItem("seller.dismissedCategoryRequestIds");
      const parsed = stored ? JSON.parse(stored) : [];
      return Array.isArray(parsed) ? parsed.map((value) => String(value)) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(
      "seller.dismissedCategoryRequestIds",
      JSON.stringify(dismissedRequestIds),
    );
  }, [dismissedRequestIds]);

  const visibleRequests = requests
    .filter((request) => !dismissedRequestIds.includes(String(request.categoryId)))
    .slice(0, 5);

  if (!storeType) {
    return (
      <Card className="border-dashed p-3">
        <p className="text-sm text-muted-foreground">
          Set your store type first to request a category and track approval status.
        </p>
      </Card>
    );
  }

  if (isLoading) {
    return (
      <Card className="p-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading category request status...
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold">Pending Approval</h4>
          <p className="text-xs text-muted-foreground">
            Your recent category requests and their current status.
          </p>
        </div>
        <Badge variant="secondary">{requests.filter((request) => request.status === "pending").length} pending</Badge>
      </div>

      {visibleRequests.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          No category requests yet.
        </p>
      ) : (
        <div className="mt-3 space-y-2">
          {visibleRequests.map((request) => (
            <div key={request.categoryId} className="rounded-lg border p-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{request.name}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {request.slug ? `/${request.slug}` : "Requested category"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      request.status === "approved"
                        ? "default"
                        : request.status === "rejected"
                          ? "destructive"
                          : "outline"
                    }
                  >
                    {request.status === "approved" ? "Approved" : request.status === "rejected" ? "Rejected" : "Pending"}
                  </Badge>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0 rounded-full"
                    onClick={() =>
                      setDismissedRequestIds((prev) => Array.from(new Set([...prev, String(request.categoryId)])))
                    }
                    aria-label={`Dismiss ${request.name} request`}
                    data-testid={`button-dismiss-category-request-${request.categoryId}`}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{request.message}</p>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Requested {new Date(request.requestedAt).toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

// Variant Form Component
function VariantForm({ variant, isEditing = false, allowSharedStockOption = false, variantConfig, isSubmitting = false, onSubmit, onCancel }: {
  variant?: any;
  isEditing?: boolean;
  allowSharedStockOption?: boolean;
  variantConfig: ReturnType<typeof getStoreTypeVariantConfig>;
  isSubmitting?: boolean;
  onSubmit: (data: any) => void;
  onCancel: () => void;
}) {
  const primaryVariant = variant?.primaryVariant || variant;
  const initialSize = String(primaryVariant?.size || "").trim();
  const initialImages = getVariantImages(primaryVariant);
  const presetOptions = variantConfig.secondaryPresetOptions;
  const initialSizeList = Array.isArray(variant?.sizes) && variant.sizes.length > 0
    ? variant.sizes.map((value: unknown) => String(value || "").trim()).filter(Boolean)
    : splitVariantSizes(initialSize);
  const firstInitialSize = initialSizeList[0] || "";
  const initialSelectedSize = presetOptions.includes(firstInitialSize) ? firstInitialSize : firstInitialSize ? "__custom__" : "";
  const initialPerSizeStock = allowSharedStockOption ? Boolean(variant?.perSizeStock) : true;
  const initialSizeStockMap = variant?.sizeStockMap && typeof variant.sizeStockMap === "object"
    ? Object.fromEntries(
        Object.entries(variant.sizeStockMap).map(([size, stock]) => [size, Number(stock) || 0]),
      )
    : Object.fromEntries(initialSizeList.map((size: string) => [size, Number(primaryVariant?.stock) || 0]));
  const [formData, setFormData] = useState({
    color: primaryVariant?.color || variant?.color || "",
    size: initialSelectedSize,
    customSize: presetOptions.includes(firstInitialSize) ? "" : firstInitialSize,
    sizes: initialSizeList,
    images: initialImages,
    stock: primaryVariant?.stock || variant?.stock || 0,
    perSizeStock: initialPerSizeStock,
    sizeStocks: initialSizeStockMap as Record<string, number>,
  });

  useEffect(() => {
    if (allowSharedStockOption) return;
    setFormData((prev) => ({
      ...prev,
      perSizeStock: true,
      sizeStocks: Object.fromEntries(
        prev.sizes.map((size: string) => [size, prev.sizeStocks[size] ?? prev.stock ?? 0]),
      ),
    }));
  }, [allowSharedStockOption]);

  const resolvedCurrentSize = String(
    formData.size === "__custom__" ? formData.customSize : formData.size || "",
  ).trim();
  const canAddCurrentSize = Boolean(
    String(
      formData.size === "__custom__" || !formData.size
        ? formData.customSize
        : formData.size,
    ).trim(),
  );
  const hasAnySizeSelected = Array.from(
    new Set(
      [
        ...formData.sizes,
        ...(resolvedCurrentSize ? [resolvedCurrentSize] : []),
      ]
        .map((size) => String(size || "").trim())
        .filter(Boolean),
    ),
  ).length > 0;

  const addSize = () => {
    const nextSize = String(
      formData.size === "__custom__" || !formData.size
        ? formData.customSize
        : formData.size,
    ).trim();
    if (!nextSize) return;
    setFormData((prev) => {
      if (prev.sizes.includes(nextSize)) {
        return prev;
      }
      return {
        ...prev,
        sizes: [...prev.sizes, nextSize],
        size: "",
        customSize: "",
        sizeStocks: prev.perSizeStock ? { ...prev.sizeStocks, [nextSize]: prev.sizeStocks[nextSize] ?? 0 } : prev.sizeStocks,
      };
    });
  };

  const removeSize = (sizeToRemove: string) => {
    setFormData((prev) => ({
      ...prev,
      sizes: prev.sizes.filter((size: string) => size !== sizeToRemove),
      sizeStocks: Object.fromEntries(
        Object.entries(prev.sizeStocks).filter(([size]) => size !== sizeToRemove),
      ),
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const normalizedColor = String(formData.color || "").trim();
    const draftSize = resolvedCurrentSize;
    const normalizedSizes = Array.from(
      new Set(
        [
          ...formData.sizes,
          ...(resolvedCurrentSize ? [resolvedCurrentSize] : []),
        ]
          .map((size) => String(size || "").trim())
          .filter(Boolean),
      ),
    );
    const normalizedSizeStocks = Object.fromEntries(
      normalizedSizes.map((size) => [size, Math.max(0, parseInt(String(formData.sizeStocks[size] ?? 0), 10) || 0)]),
    );

    if (!normalizedColor || normalizedSizes.length === 0 || formData.images.length > 5) {
      return;
    }
    onSubmit({
      color: normalizedColor,
      size: normalizedSizes[0],
      sizes: normalizedSizes,
      images: formData.images,
      stock: parseInt(formData.stock.toString()) || 0,
      perSizeStock: allowSharedStockOption ? formData.perSizeStock : true,
      sizeStocks: normalizedSizeStocks,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="variant-color">{variantConfig.primaryLabel} *</Label>
          <Input
            id="variant-color"
            disabled={isSubmitting}
            value={formData.color}
            onChange={(e) => setFormData((prev) => ({ ...prev, color: e.target.value }))}
            placeholder={variantConfig.primaryPlaceholder}
          />
        </div>
        <div>
          <Label htmlFor="variant-size">{variantConfig.secondaryLabel} *</Label>
          <Select
            disabled={isSubmitting}
            value={formData.size || "__custom__"}
            onValueChange={(value) => setFormData((prev) => ({ ...prev, size: value }))}
          >
            <SelectTrigger id="variant-size">
              <SelectValue placeholder={`Choose or type a ${variantConfig.secondaryLabel.toLowerCase()}`} />
            </SelectTrigger>
            <SelectContent>
              {presetOptions.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
              <SelectItem value="__custom__">Type my own {variantConfig.secondaryLabel.toLowerCase()}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {(formData.size === "__custom__" || !formData.size) && (
        <div>
          <Label htmlFor="variant-custom-size">Custom {variantConfig.secondaryLabel} *</Label>
          <Input
            id="variant-custom-size"
            disabled={isSubmitting}
            value={formData.customSize}
            onChange={(e) => setFormData((prev) => ({ ...prev, customSize: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addSize();
              }
            }}
            placeholder={variantConfig.secondaryPlaceholder}
          />
          <p className="mt-1 text-xs text-muted-foreground">
            {variantConfig.secondaryDescription} Then click <span className="font-medium">{variantConfig.addOptionCta}</span>.
          </p>
        </div>
      )}

      <div className="space-y-3 rounded-lg border p-3">
          <div className="space-y-3">
            <div>
              <Label htmlFor="variant-stock-mode">Stock Setup *</Label>
              <p className="text-xs text-muted-foreground">
                {allowSharedStockOption
                  ? variantConfig.stockSetupDescription
                  : variantConfig.perOptionStockDescription}
              </p>
            </div>
            {allowSharedStockOption ? (
              <Select
                disabled={isSubmitting}
                value={formData.perSizeStock ? "per_size" : "shared"}
                onValueChange={(value) =>
                  setFormData((prev) => ({
                    ...prev,
                    perSizeStock: value === "per_size",
                    sizeStocks:
                      value === "per_size"
                        ? Object.fromEntries(prev.sizes.map((size: string) => [size, prev.sizeStocks[size] ?? 0]))
                        : prev.sizeStocks,
                  }))
                }
              >
                <SelectTrigger id="variant-stock-mode">
                  <SelectValue placeholder="Choose stock setup" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="per_size">Separate stock for each size</SelectItem>
                  <SelectItem value="shared">One shared stock for this color</SelectItem>
                </SelectContent>
              </Select>
            ) : (
              <div className="rounded-md border bg-muted/40 px-3 py-2 text-sm font-medium text-foreground">
                Separate stock for each size
              </div>
            )}
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label>Selected {variantConfig.optionsLabel} *</Label>
              <p className="text-xs text-muted-foreground">{variantConfig.secondaryDescription}</p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addSize}
              disabled={!canAddCurrentSize || isSubmitting}
            >
              {variantConfig.addOptionCta}
            </Button>
          </div>
          {formData.sizes.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {formData.sizes.map((size: string) => (
                <Badge key={size} variant="secondary" className="gap-2 px-3 py-1">
                  <span>{size}</span>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    className="text-muted-foreground hover:text-foreground"
                    onClick={() => removeSize(size)}
                    aria-label={`Remove size ${size}`}
                  >
                    ×
                  </button>
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No {variantConfig.optionsLabel.toLowerCase()} added yet.</p>
          )}
        </div>

      <ProductGallery
        images={formData.images}
        onChange={(images) => setFormData((prev) => ({ ...prev, images }))}
        maxImages={5}
        required={false}
        description="Optional. If this colour has no photos, buyers will see the product gallery."
      />

      {formData.perSizeStock ? (
        <div className="space-y-3 rounded-lg border p-3">
          <div>
            <Label>Stock For Each {variantConfig.secondaryLabel} *</Label>
            <p className="text-xs text-muted-foreground">{variantConfig.perOptionStockDescription}</p>
          </div>
          {formData.sizes.length > 0 ? (
            <div className="space-y-3">
              {formData.sizes.map((size: string) => (
                <div key={size} className="flex items-center gap-3">
                  <div className="min-w-[88px] text-sm font-medium">{size}</div>
                  <Input
                    type="number"
                    disabled={isSubmitting}
                    min="0"
                    value={formData.sizeStocks[size] ?? 0}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        sizeStocks: {
                          ...prev.sizeStocks,
                          [size]: parseInt(e.target.value, 10) || 0,
                        },
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Add at least one size first.</p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          <div>
            <Label htmlFor="variant-stock">Stock Quantity *</Label>
            <Input
              id="variant-stock"
              type="number"
              disabled={isSubmitting}
              value={formData.stock}
              onChange={(e) => setFormData((prev) => ({ ...prev, stock: parseInt(e.target.value) || 0 }))}
              min="0"
            />
          </div>
        </div>
      )}

      <div className="flex justify-end gap-3 pt-4">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={
            isSubmitting ||
            !String(formData.color || "").trim() ||
            !hasAnySizeSelected ||
            formData.images.length > 5
          }
        >
          {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {variant ? "Update Variant" : "Create Variant"}
        </Button>
      </div>
    </form>
  );
}

function SizeGuideEditor({
  title = "Size Guide",
  sizeGuide,
  availableSizes,
  onChange,
}: {
  title?: string;
  sizeGuide: SizeGuideData;
  availableSizes: string[];
  onChange: (next: SizeGuideData) => void;
}) {
  const updateRows = (section: "bodyRows" | "productRows", labelSize: string, field: keyof SizeGuideRow, value: string) => {
    onChange({
      ...sizeGuide,
      [section]: sizeGuide[section].map((row) =>
        row.labelSize === labelSize ? { ...row, [field]: value } : row,
      ),
    });
  };

  const renderSection = (
    title: string,
    description: string,
    section: "bodyRows" | "productRows",
    columns: Array<{ key: keyof SizeGuideRow; label: string; placeholder: string }>,
  ) => {
    const gridTemplateColumns = `100px repeat(${columns.length}, minmax(96px, 1fr))`;
    return (
    <div className="space-y-3">
      <div>
        <h4 className="text-sm font-semibold">{title}</h4>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <div className="min-w-[780px]">
          <div className="grid gap-2 border-b bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground" style={{ gridTemplateColumns }}>
            <div>Size</div>
            {columns.map((column) => (
              <div key={`${section}-${column.key}`}>{column.label}</div>
            ))}
          </div>
          <div className="space-y-0">
            {sizeGuide[section].map((row) => (
              <div
                key={`${section}-${row.labelSize}`}
                className="grid gap-2 border-b px-3 py-2 last:border-b-0"
                style={{ gridTemplateColumns }}
              >
                <div className="flex items-center">
                  <Badge variant="secondary" className="justify-center">{row.labelSize}</Badge>
                </div>
                {columns.map((column) => (
                  <Input
                    key={`${section}-${row.labelSize}-${column.key}`}
                    value={String(row[column.key] || "")}
                    onChange={(e) => updateRows(section, row.labelSize, column.key, e.target.value)}
                    placeholder={column.placeholder}
                    className="h-9"
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
    );
  };

  return (
    <Card className="p-4">
      <div className="space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
            <h3 className="text-lg font-semibold">{title}</h3>
            <p className="text-sm text-muted-foreground">
              Add a simple body chart and product chart for the sizes you already used in this product.
            </p>
          </div>
          <div className="w-full md:w-48">
            <Label>Size displayed</Label>
            <Select
              value={sizeGuide.displaySystem}
              onValueChange={(value) => onChange({ ...sizeGuide, displaySystem: value })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Choose size style" />
              </SelectTrigger>
              <SelectContent>
                {SIZE_DISPLAY_SYSTEMS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {availableSizes.length === 0 ? (
          <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            Add your product variants first, then the size guide rows will appear here automatically.
          </div>
        ) : (
          <div className="space-y-6">
            {renderSection(
              "Body Chart",
              "Fill in the body measurements your customer should compare before choosing a size.",
              "bodyRows",
              [
                { key: "uk", label: "UK", placeholder: "8" },
                { key: "bust", label: "Bust", placeholder: "86-90" },
                { key: "waist", label: "Waist", placeholder: "66-70" },
                { key: "hips", label: "Hips", placeholder: "91-95" },
                { key: "height", label: "Height", placeholder: "165-170" },
              ],
            )}

            {renderSection(
              "Product Chart",
              "Add the garment measurements for each size so buyers can compare the product itself.",
              "productRows",
              [
                { key: "length", label: "Length", placeholder: "138" },
                { key: "bust", label: "Bust", placeholder: "88" },
                { key: "waist", label: "Waist", placeholder: "80" },
                { key: "hips", label: "Hips", placeholder: "96" },
                { key: "shoulder", label: "Shoulder", placeholder: "38" },
                { key: "sleeve", label: "Sleeve", placeholder: "58" },
              ],
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

function DeleteProductDialog({ product, controlledOpen, onControlledOpenChange, hideTrigger }: { product: Product } & ControlledDialogProps) {
  // Phone pages open these from their own menus (controlled), desktop keeps the trigger buttons.
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = (v: boolean) => { if (onControlledOpenChange) onControlledOpenChange(v); else setInnerOpen(v); };
  const { toast } = useToast();

  const deleteProductMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/products/${product.id}`, {
        method: "DELETE",
        credentials: "include",
        cache: "no-store",
      });

      const text = await response.text();
      const payload = text ? JSON.parse(text) : null;

      if (!response.ok) {
        throw new Error(payload?.error || text || "Failed to delete product");
      }

      return payload;
    },
    onSuccess: (payload: any) => {
      toast({
        title: payload?.archived ? "Product archived" : "Success",
        description: payload?.imageCleanupWarning || payload?.message || "Product deleted successfully",
        variant: payload?.imageCleanupWarning ? "destructive" : "default",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/seller/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/homepage/featured-products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/homepage/new-arrivals"] });
      setOpen(false);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message || "Failed to delete product",
        variant: "destructive",
      });
    },
  });

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      {!hideTrigger && (
      <AlertDialogTrigger asChild>
        <Button 
          variant="secondary" 
          size="icon"
          className="h-7 w-7 border border-border/80 bg-background/95 shadow-sm backdrop-blur-sm hover:bg-background"
          data-testid={`button-delete-${product.id}`}
        >
          <Trash2 className="h-4 w-4 text-destructive" />
        </Button>
      </AlertDialogTrigger>
      )}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete Product?</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to delete "{product.name}"? This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => deleteProductMutation.mutate()}
            disabled={deleteProductMutation.isPending}
            className="bg-destructive hover:bg-destructive/90"
            data-testid="button-confirm-delete"
          >
            {deleteProductMutation.isPending && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            )}
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ProductShareDialog({ product, controlledOpen, onControlledOpenChange, hideTrigger }: { product: Product } & ControlledDialogProps) {
  // Phone pages open these from their own menus (controlled), desktop keeps the trigger buttons.
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = (v: boolean) => { if (onControlledOpenChange) onControlledOpenChange(v); else setInnerOpen(v); };
  const [copied, setCopied] = useState(false);
  const [localSlug, setLocalSlug] = useState<string | null | undefined>(product.slug);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const origin = window.location.origin;

  const magicLink = localSlug ? `${origin}/p/${localSlug}` : null;

  const generateSlugMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/products/${product.id}/generate-slug`);
      return res.json() as Promise<{ slug: string }>;
    },
    onSuccess: async (data) => {
      const slug = data?.slug;
      setLocalSlug(slug);
      queryClient.invalidateQueries({ queryKey: ["/api/products", "seller"] });
      toast({ title: "Link generated", description: "Your product now has a shareable link." });
    },
    onError: () => toast({ variant: "destructive", title: "Failed to generate link" }),
  });

  const handleCopy = () => {
    if (!magicLink) return;
    navigator.clipboard.writeText(magicLink).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!hideTrigger && (
      <DialogTrigger asChild>
        <Button
          variant="secondary"
          size="icon"
          className="h-7 w-7 border border-border/80 bg-background/95 shadow-sm backdrop-blur-sm hover:bg-background"
          title="Share product link"
          data-testid={`button-share-${product.id}`}
        >
          <Share2 className="h-3 w-3" />
        </Button>
      </DialogTrigger>
      )}
      <DialogContent className="w-[calc(100vw-1.5rem)] sm:w-auto max-w-[26rem] max-h-[90vh] overflow-y-auto overflow-x-hidden p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-start gap-2 pr-6 text-base sm:text-lg">
            <Share2 className="h-4 w-4 shrink-0 mt-0.5" />
            <span className="break-words">Share "{product.name}"</span>
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            Copy this link or scan the QR code to share your product. Customers can pay directly from this page — no account needed.
          </DialogDescription>
        </DialogHeader>

        {magicLink ? (
          <div className="space-y-4 min-w-0">
            {/* URL row */}
            <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-2.5 min-w-0">
              <Link2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <p className="flex-1 min-w-0 truncate text-xs font-mono text-muted-foreground">{magicLink}</p>
              <Button size="sm" variant="outline" className="shrink-0 h-7 gap-1 text-xs" onClick={handleCopy}>
                {copied ? <><Check className="h-3 w-3" /> Copied</> : <><Copy className="h-3 w-3" /> Copy</>}
              </Button>
            </div>

            {/* QR code — never wider than its container */}
            <div className="flex flex-col items-center gap-3 rounded-xl border bg-white p-4">
              <div className="w-full max-w-[200px]">
                <QRCode
                  value={magicLink}
                  size={200}
                  style={{ height: "auto", maxWidth: "100%", width: "100%" }}
                />
              </div>
              <p className="text-xs text-muted-foreground text-center">Scan to open product page</p>
            </div>

            {/* Share buttons — stack on narrow viewports so labels never clip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Check out ${product.name}: ${magicLink}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-lg border py-2.5 text-xs font-medium hover:bg-muted transition-colors"
              >
                Share on WhatsApp
              </a>
              <button
                type="button"
                className="flex items-center justify-center gap-1.5 rounded-lg border py-2.5 text-xs font-medium hover:bg-muted transition-colors"
                onClick={() => {
                  navigator.clipboard.writeText(magicLink);
                  toast({ title: "Link copied", description: "Paste it in your Instagram bio." });
                }}
              >
                Copy for Instagram
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <p className="text-sm text-muted-foreground">This product doesn't have a shareable link yet.</p>
            <Button
              size="sm"
              onClick={() => generateSlugMutation.mutate()}
              disabled={generateSlugMutation.isPending}
              className="gap-1.5"
            >
              {generateSlugMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
              Generate Link
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CartLinkGeneratorDialog({ products, controlledOpen, onControlledOpenChange, hideTrigger, initialProductId }: { products: Product[]; initialProductId?: string } & ControlledDialogProps) {
  // Phone pages open these from their own menus (controlled), desktop keeps the trigger buttons.
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = (v: boolean) => { if (onControlledOpenChange) onControlledOpenChange(v); else setInnerOpen(v); };
  const [mode, setMode] = useState<"prefilled" | "browse">("prefilled");
  const [cart, setCart] = useState<Array<{ product: Product; quantity: number }>>([]);
  // Opened from a product's menu on the phone: start with that product in the cart.
  useEffect(() => {
    if (!open || !initialProductId) return;
    const pr = products.find((x) => x.id === initialProductId);
    if (pr) setCart((c) => (c.some((x) => x.product.id === pr.id) ? c : [{ product: pr, quantity: 1 }, ...c]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialProductId]);
  const [note, setNote] = useState("");
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);
  const [copiedCart, setCopiedCart] = useState(false);
  const { toast } = useToast();

  const total = cart.reduce((sum, item) => sum + parseFloat(item.product.price || "0") * item.quantity, 0);

  const addProduct = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        return prev.map((c) => c.product.id === product.id ? { ...c, quantity: c.quantity + 1 } : c);
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQty = (productId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((c) => c.product.id !== productId));
    } else {
      setCart((prev) => prev.map((c) => c.product.id === productId ? { ...c, quantity: qty } : c));
    }
  };

  const generateMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/seller/cart-links", {
        mode,
        items:
          mode === "prefilled"
            ? cart.map((c) => ({ productId: c.product.id, quantity: c.quantity }))
            : [],
        note: note || undefined,
      });
      return res.json();
    },
    onSuccess: (data: any) => {
      const url = `${window.location.origin}/cart/${data.token}`;
      setGeneratedLink(url);
    },
    onError: (error: any) => {
      toast({ title: "Failed to generate link", description: error?.message || "Please try again.", variant: "destructive" });
    },
  });

  const handleCopyCart = () => {
    if (!generatedLink) return;
    navigator.clipboard.writeText(generatedLink).then(() => {
      setCopiedCart(true);
      setTimeout(() => setCopiedCart(false), 2000);
    });
  };

  const handleReset = () => {
    setCart([]);
    setNote("");
    setGeneratedLink(null);
    setMode("prefilled");
  };

  const activeProducts = products.filter((p) => p.isActive);

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) handleReset(); }}>
      {!hideTrigger && (
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5" data-testid="button-create-cart-link">
          <ShoppingCart className="h-4 w-4" />
          Cart Link
        </Button>
      </DialogTrigger>
      )}
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShoppingCart className="h-4 w-4" />
            Create Cart Link
          </DialogTitle>
          <DialogDescription>
            Build a shareable multi-item checkout link. Send it on WhatsApp or anywhere — the customer pays in one tap. Commission applies as normal.
          </DialogDescription>
        </DialogHeader>

        {generatedLink ? (
          <div className="space-y-4">
            <div className="rounded-xl border bg-primary/5 p-4 text-center space-y-3">
              <p className="text-sm font-semibold text-primary">Cart link ready!</p>
              <div className="flex items-center gap-2 rounded-lg border bg-background p-2.5">
                <p className="flex-1 truncate text-xs font-mono text-muted-foreground">{generatedLink}</p>
                <Button size="sm" variant="outline" className="shrink-0 h-7 gap-1 text-xs" onClick={handleCopyCart}>
                  {copiedCart ? <><Check className="h-3 w-3" /> Copied</> : <><Copy className="h-3 w-3" /> Copy</>}
                </Button>
              </div>
              <QRCode value={generatedLink} size={140} className="mx-auto" />
              <p className="text-xs text-muted-foreground">Expires in 48 hours · GHS {total.toFixed(2)} total</p>
            </div>
            <div className="flex gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Here's your cart: ${generatedLink}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-medium hover:bg-muted transition-colors"
              >
                Send on WhatsApp
              </a>
              <Button variant="outline" size="sm" className="flex-1 text-xs" onClick={handleReset}>
                New Cart
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Mode toggle — seller decides whether buyers see a locked
                pre-selected list or the full catalog to pick from. */}
            <div className="rounded-xl border bg-muted/30 p-3 space-y-2">
              <p className="text-sm font-semibold">How should the buyer use this link?</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode("prefilled")}
                  className={`text-left rounded-lg border p-3 transition-colors ${
                    mode === "prefilled" ? "border-primary bg-primary/10 ring-1 ring-primary/30" : "hover:bg-muted/50"
                  }`}
                  data-testid="cart-link-mode-prefilled"
                >
                  <p className="text-xs font-bold">🛒 Pre-selected cart</p>
                  <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                    You pick the items now. Buyer pays exactly that list.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("browse")}
                  className={`text-left rounded-lg border p-3 transition-colors ${
                    mode === "browse" ? "border-primary bg-primary/10 ring-1 ring-primary/30" : "hover:bg-muted/50"
                  }`}
                  data-testid="cart-link-mode-browse"
                >
                  <p className="text-xs font-bold">🏬 Browse my store</p>
                  <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                    Buyer opens your store, picks any items, pays.
                  </p>
                </button>
              </div>
            </div>

            {mode === "browse" ? (
              <div className="rounded-lg border border-dashed bg-muted/20 p-4 text-center">
                <ShoppingCart className="h-6 w-6 mx-auto text-muted-foreground mb-2" />
                <p className="text-sm font-medium">Browse-mode link</p>
                <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                  You don't pick items now. When the buyer opens this link they'll
                  see your full active catalog and pick what they want.
                </p>
              </div>
            ) : (
              <>
            {/* Product picker */}
            <div className="space-y-2">
              <p className="text-sm font-semibold">Add Products</p>
              <div className="max-h-48 overflow-y-auto space-y-1 rounded-lg border p-2">
                {activeProducts.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-2 text-center">No active products</p>
                ) : activeProducts.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => addProduct(product)}
                    className="w-full flex items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-muted transition-colors"
                  >
                    <div className="h-8 w-8 shrink-0 rounded overflow-hidden bg-muted">
                      {product.images[0] && <img src={product.images[0]} alt="" className="h-full w-full object-cover" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium truncate">{product.name}</p>
                      <p className="text-xs text-muted-foreground">GHS {product.price}</p>
                    </div>
                    <Plus className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  </button>
                ))}
              </div>
            </div>

            {/* Cart items */}
            {cart.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-semibold">Cart</p>
                <div className="space-y-1.5">
                  {cart.map(({ product, quantity }) => (
                    <div key={product.id} className="flex items-center gap-2 rounded-lg border px-3 py-2">
                      <p className="flex-1 text-xs font-medium truncate">{product.name}</p>
                      <div className="flex items-center gap-1">
                        <Button type="button" variant="outline" size="icon" className="h-6 w-6" onClick={() => updateQty(product.id, quantity - 1)}>
                          <span className="text-sm font-bold">−</span>
                        </Button>
                        <span className="w-6 text-center text-xs font-semibold">{quantity}</span>
                        <Button type="button" variant="outline" size="icon" className="h-6 w-6" onClick={() => updateQty(product.id, quantity + 1)}>
                          <Plus className="h-3 w-3" />
                        </Button>
                      </div>
                      <p className="w-20 text-right text-xs font-semibold text-primary">
                        GHS {(parseFloat(product.price || "0") * quantity).toFixed(2)}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2">
                  <p className="text-sm font-semibold">Total</p>
                  <p className="text-sm font-bold text-primary">GHS {total.toFixed(2)}</p>
                </div>
              </div>
            )}
              </>
            )}

            {/* Optional note */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Note for customer (optional)</label>
              <Input
                placeholder="E.g. Ready in 30 mins, delivery included"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="text-sm"
              />
            </div>

            <Button
              className="w-full"
              disabled={(mode === "prefilled" && cart.length === 0) || generateMutation.isPending}
              onClick={() => generateMutation.mutate()}
            >
              {generateMutation.isPending ? (
                <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Generating…</>
              ) : (
                <><ShoppingCart className="h-4 w-4 mr-2" /> Generate Cart Link</>
              )}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function SellerProducts() {
  const [searchQuery, setSearchQuery] = useState("");
  const { isMobile } = useMobileDevice();
  const { formatPrice } = useLanguage();
  const { toast } = useToast();
  const [phoneFilter, setPhoneFilter] = useState<"all" | "active" | "hidden" | "low" | "out">("all");
  const [phoneMenuFor, setPhoneMenuFor] = useState<string | null>(null);
  const [phoneDialog, setPhoneDialog] = useState<null | { kind: "edit" | "share" | "cart" | "delete"; id: string }>(null);
  const [phoneAddOpen, setPhoneAddOpen] = useState(false);
  const [location, navigate] = useLocation();
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const { data: phoneStore } = useQuery<Store>({ queryKey: ["/api/stores/my-store"], enabled: !!user?.id && isMobile });
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [justPurchasedPlan, setJustPurchasedPlan] = useState(false);
  const prevTierLimitRef = useRef<number | null>(null);
  const highlightedProductId = useMemo(() => {
    const query = location.split("?")[1] || "";
    return new URLSearchParams(query).get("productId") || "";
  }, [location]);

  // Debounce search query to avoid excessive filtering
  const debouncedSearchQuery = useDebounce(searchQuery, 300);
  
  // Show loading state while debouncing
  const isSearching = searchQuery !== debouncedSearchQuery;

  useEffect(() => {
    if (!authLoading && (!isAuthenticated || user?.role !== "seller")) {
      navigate("/auth");
    }
  }, [isAuthenticated, authLoading, user, navigate]);

  const { data: products = [], isLoading, isError, error, refetch } = useQuery<Product[]>({
    queryKey: ["/api/seller/products", user?.id],
    queryFn: async () => {
      if (!user?.id) return [];
      const data = await fetchApiJson<Product[]>("/api/seller/products");
      return Array.isArray(data) ? data : [];
    },
    enabled: isAuthenticated && user?.role === "seller",
    retry: 2,
    retryDelay: 1000,
  });
  const visibilityMutation = useMutation({
    mutationFn: async (product: Product) => {
      const response = await apiRequest("PATCH", `/api/products/${product.id}/status`, { isActive: !product.isActive });
      return await response.json() as Product;
    },
    onSuccess: (updatedProduct, product) => {
      toast({ title: product.isActive ? "Product hidden from your shop" : "Product shown in your shop" });
      queryClient.setQueryData<Product[]>(["/api/seller/products", user?.id], (current) =>
        current?.map((item) => item.id === updatedProduct.id ? { ...item, ...updatedProduct } : item),
      );
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/seller/products"] });
    },
    onError: (error: any) => {
      toast({
        title: "Couldn't change product visibility",
        description: error?.message || "Please try again.",
        variant: "destructive",
      });
    },
  });

  const { data: tierInfo } = useQuery<{
    effectiveLimit: number;
    productCount: number;
    planBExpired: boolean;
    sellerUpgradePlan: string | null;
    sellerPlanExpiresAt: string | null;
    freeTierLimit: number;
    sellerMonetizationEnabled: boolean;
  }>({
    queryKey: ["/api/seller/tier-info"],
    enabled: isAuthenticated && user?.role === "seller",
    staleTime: 0,
    refetchInterval: 15000,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
  // Override the gate when we just paid — don't block the seller until the DB actually
  // confirms the new limit. Clear the override once tier-info reflects the improvement.
  const atProductLimit = !justPurchasedPlan && tierInfo && tierInfo.sellerMonetizationEnabled && tierInfo.effectiveLimit > 0 && tierInfo.productCount >= tierInfo.effectiveLimit;
  // Plan-b expired but product count hasn't yet hit the free-tier floor — show warning
  const planBExpiredUnderLimit = !justPurchasedPlan && !!tierInfo?.sellerMonetizationEnabled && !!tierInfo?.planBExpired && !atProductLimit;
  const isRenewal = !!tierInfo?.planBExpired;

  useEffect(() => {
    if (!justPurchasedPlan || !tierInfo) return;
    const oldLimit = prevTierLimitRef.current ?? 0;
    // 0 = unlimited; or limit increased (plan upgraded); either clears the bypass
    if (tierInfo.effectiveLimit === 0 || tierInfo.effectiveLimit > oldLimit) {
      setJustPurchasedPlan(false);
    }
  }, [tierInfo?.effectiveLimit, justPurchasedPlan]);

  // Use debounced search query for filtering
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (p?.dynamicFields?.archived) return false;
      const query = debouncedSearchQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(query) ||
        p.description.toLowerCase().includes(query)
      );
    });
  }, [products, debouncedSearchQuery]);
  const deliveryDurationPendingCount = products.filter((p) => p?.dynamicFields?.deliveryDurationPending === true).length;

  useEffect(() => {
    if (!highlightedProductId || products.length === 0) return;
    const targetProduct = products.find((product) => product.id === highlightedProductId);
    if (!targetProduct) return;
    setSearchQuery(targetProduct.name || "");
    const frame = window.requestAnimationFrame(() => {
      const element = document.querySelector(`[data-testid="card-product-${highlightedProductId}"]`);
      if (element instanceof HTMLElement) {
        element.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [highlightedProductId, products]);

  if (authLoading || !isAuthenticated || user?.role !== "seller") {
    return <PageLoadingState title="Loading seller products" description="Preparing your catalog, stock levels, and product actions." />;
  }

  // ── Phone layout (approved design, 6 Dec 2026): number cards, photo cards, ⋯ actions ──
  if (isMobile) {
    const p = sellerPalette();
    const live = products.filter((x) => !x?.dynamicFields?.archived);
    const stockOf = (x: Product) => getProductRemainingStock(x);
    const counts = {
      all: live.length,
      active: live.filter((x) => x.isActive).length,
      hidden: live.filter((x) => !x.isActive).length,
      low: live.filter((x) => x.isActive && stockOf(x) > 0 && stockOf(x) <= 5).length,
      out: live.filter((x) => stockOf(x) <= 0).length,
    };
    const limit = tierInfo?.sellerMonetizationEnabled && Number(tierInfo?.effectiveLimit) > 0 ? Number(tierInfo.effectiveLimit) : null;
    const shown = filteredProducts.filter((x) =>
      phoneFilter === "active" ? x.isActive
        : phoneFilter === "hidden" ? !x.isActive
        : phoneFilter === "low" ? x.isActive && stockOf(x) > 0 && stockOf(x) <= 5
        : phoneFilter === "out" ? stockOf(x) <= 0
        : true);
    const statusOf = (x: Product): { label: string; color: string; bar: string } => {
      const left = stockOf(x);
      if (!x.isActive) return { label: "Inactive", color: p.soft, bar: "#BDBDBD" };
      if (left <= 0) return { label: "Out of stock", color: "#B3261E", bar: "#B3261E" };
      if (left <= 5) return { label: "Low stock", color: "#B25E00", bar: "#B25E00" };
      return { label: "Active", color: "#1E7E34", bar: MTEAL };
    };
    const maxStock = Math.max(10, ...live.map((x) => stockOf(x)));
    const numCard = (label: string, value: string, icon: IconSource, color?: string) => (
      <div style={{ border: `1px solid ${p.line}`, borderRadius: 14, padding: "10px 12px", minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 4 }}>
          <span style={{ fontSize: 12, color: p.soft, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label}</span>
          <Ico d={icon} size={15} color={MTEAL} />
        </div>
        <div style={{ fontSize: 20, fontWeight: 800, marginTop: 4, color: color || p.ink }}>{value}</div>
      </div>
    );
    const sheetProduct = phoneMenuFor ? products.find((x) => x.id === phoneMenuFor) || null : null;
    const dialogProduct = phoneDialog ? products.find((x) => x.id === phoneDialog.id) || null : null;
    const menuRow = (icon: IconSource, title: string, sub: string, onClick: () => void, danger = false, testId?: string) => (
      <button type="button" onClick={onClick} data-testid={testId}
        style={{ width: "100%", display: "flex", gap: 16, alignItems: "center", minHeight: 56, border: "none", borderBottom: `1px solid ${p.line}`, background: "transparent", color: danger ? "#B3261E" : p.ink, textAlign: "left", fontFamily: "inherit", cursor: "pointer", padding: 0 }}>
        <Ico d={icon} color={danger ? "#B3261E" : p.ink} />
        <span style={{ flex: 1 }}>
          <span style={{ display: "block", fontSize: 16 }}>{title}</span>
          {sub && <span style={{ display: "block", fontSize: 13, color: p.soft, marginTop: 2 }}>{sub}</span>}
        </span>
      </button>
    );
    const openDialog = (kind: "edit" | "share" | "cart" | "delete", id: string) => { setPhoneMenuFor(null); setPhoneDialog({ kind, id }); };
    const addProduct = () => (atProductLimit ? setUpgradeModalOpen(true) : setPhoneAddOpen(true));
    return (
      <MobileSellerShell title="My products" testId="m-seller-products"
        right={<button type="button" aria-label="Add product" onClick={addProduct} data-testid="m-products-add"
          style={{ width: 44, height: 44, border: "none", background: "transparent", color: p.ink, display: "grid", placeItems: "center", cursor: "pointer" }}><Ico d={Plus} size={24} w={2} /></button>}>
        <AddProductEntry hideTrigger controlledOpen={phoneAddOpen} onControlledOpenChange={setPhoneAddOpen} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, padding: "4px 20px 0" }}>
          {numCard("Active", String(counts.active), Package)}
          {numCard("Hidden", String(counts.hidden), EyeOff)}
          {numCard("All", String(counts.all), Boxes)}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${tierInfo?.sellerMonetizationEnabled ? 3 : 2}, 1fr)`, gap: 8, padding: "8px 20px 0" }}>
          {numCard("Low stock", String(counts.low), AlertCircle, counts.low ? "#B25E00" : undefined)}
          {numCard("Sold out", String(counts.out), AlertCircle, counts.out ? "#B3261E" : undefined)}
          {/* Plans switched off by the super admin → no plan card at all. */}
          {tierInfo?.sellerMonetizationEnabled && numCard("Plan slots", limit ? `${tierInfo?.productCount ?? counts.all}/${limit}` : "No limit", Layers)}
        </div>
        {deliveryDurationPendingCount > 0 && (
          <div role="status" style={{ margin: "12px 20px 0", padding: 14, borderRadius: 14, border: `1px solid ${p.line}`, color: p.ink, fontSize: 13, lineHeight: 1.45 }}>
            {deliveryDurationPendingCount} active product{deliveryDurationPendingCount === 1 ? " was" : "s were"} hidden because delivery time was missing. Edit {deliveryDurationPendingCount === 1 ? "it" : "them"} and enter an exact duration; each product will return to your shop after saving.
          </div>
        )}
        {(atProductLimit || planBExpiredUnderLimit) && (
          <div style={{ margin: "12px 20px 0", padding: 14, border: `1px solid ${p.line}`, borderRadius: 14 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: atProductLimit ? "#B3261E" : "#B25E00" }}>
              {atProductLimit ? (isRenewal ? "Plan B has expired — product limit restored" : "You've reached your product limit") : "Plan B expired — listing limit will apply soon"}
            </div>
            <div style={{ fontSize: 13, color: p.soft, marginTop: 4, lineHeight: 1.45 }}>
              {atProductLimit ? "Upgrade or renew your plan to add more products." : `You can still add products up to the free-tier limit of ${tierInfo?.freeTierLimit ?? 20}.`}
            </div>
            <div style={{ marginTop: 10 }}><PrimaryButton outline onClick={() => setUpgradeModalOpen(true)}>{isRenewal ? "Renew plan" : "Upgrade plan"}</PrimaryButton></div>
          </div>
        )}
        <label style={{ margin: "14px 20px 0", height: 44, borderRadius: 22, background: p.chip, display: "flex", alignItems: "center", gap: 10, padding: "0 16px" }}>
          <Ico d={Search} size={18} color={p.faint} />
          <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search products" inputMode="search" data-testid="m-products-search"
            style={{ flex: 1, minWidth: 0, border: "none", outline: "none", background: "transparent", fontSize: 16, color: p.ink, fontFamily: "inherit" }} />
        </label>
        <Pills items={[
          { value: "all", label: "All", count: counts.all },
          { value: "active", label: "Active", count: counts.active },
          { value: "hidden", label: "Hidden", count: counts.hidden },
          { value: "low", label: "Low stock", count: counts.low },
          { value: "out", label: "Sold out", count: counts.out },
        ]} value={phoneFilter} onChange={setPhoneFilter} />
        {isError ? (
          <div style={{ padding: "0 20px" }}>
            <EmptyState icon={AlertCircle} title="Your products didn't load" text="Check your connection and try again." />
            <PrimaryButton outline onClick={() => refetch()}>Try again</PrimaryButton>
          </div>
        ) : isLoading ? <Spinner /> : shown.length === 0 ? (
          <EmptyState
            icon={Package}
            title={debouncedSearchQuery ? "No products match your search" : phoneFilter === "hidden" ? "No hidden products yet" : live.length === 0 ? "No products yet" : "Nothing here"}
            text={phoneFilter === "hidden"
              ? "Products you hide stay in your catalog and appear here. Use Show in shop to make one visible again."
              : live.length === 0 ? "Tap + to add your first product." : undefined}
          />
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px 12px", padding: "16px 20px 0" }}>
            {shown.map((x) => {
              const st = statusOf(x);
              const left = stockOf(x);
              return (
                <div key={x.id} data-testid={`m-product-${x.id}`} style={{ minWidth: 0, outline: x.id === highlightedProductId ? `2px solid ${MTEAL}` : "none", outlineOffset: 4, borderRadius: 14 }}>
                  <div style={{ position: "relative", aspectRatio: "4 / 5", borderRadius: 14, overflow: "hidden", background: p.chip }}>
                    <button type="button" onClick={() => navigate(`/product/${x.id}?from=${encodeURIComponent(location)}`)} aria-label={`View ${x.name}`}
                      style={{ position: "absolute", inset: 0, border: "none", padding: 0, background: "transparent", cursor: "pointer" }}>
                      {x.images?.[0]
                        ? <img src={x.images[0]} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                        : <span style={{ display: "grid", placeItems: "center", height: "100%" }}><Ico d={Package} size={32} color={p.faint} /></span>}
                    </button>
                    <button type="button" aria-label={`Actions for ${x.name}`} onClick={() => setPhoneMenuFor(x.id)} data-testid={`m-product-menu-${x.id}`}
                      style={{ position: "absolute", top: 8, right: 8, width: 32, height: 32, borderRadius: 16, border: "none", background: "#fff", color: "#1A1A1A", display: "grid", placeItems: "center", boxShadow: "0 1px 4px rgba(0,0,0,.15)", cursor: "pointer" }}>
                      <Ico d={MoreHorizontal} size={18} color="#1A1A1A" w={2} />
                    </button>
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 600, marginTop: 8, lineHeight: 1.3, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", minHeight: 36 } as React.CSSProperties}>{x.name}</div>
                  <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>{formatPrice(Number(x.price) || 0)}</div>
                  <div style={{ height: 4, borderRadius: 2, background: p.dark ? "#262626" : "#EFEFEF", marginTop: 8 }}>
                    <div style={{ width: `${Math.max(left > 0 ? 6 : 0, Math.min(100, Math.round((left / maxStock) * 100)))}%`, height: "100%", borderRadius: 2, background: st.bar }} />
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 6, fontSize: 12, marginTop: 5 }}>
                    <span style={{ color: p.soft }}>{left > 0 ? `${left} left` : "0 left"}</span>
                    <span style={{ color: st.color, fontWeight: 700 }}>{st.label}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {sheetProduct && (
          <div role="dialog" aria-modal="true" aria-label="Product actions" data-fullscreen="" onClick={() => setPhoneMenuFor(null)}
            style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,.4)", display: "flex", alignItems: "flex-end" }}>
            <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", background: p.bg, color: p.ink, borderRadius: "22px 22px 0 0", padding: "12px 20px calc(20px + env(safe-area-inset-bottom, 0px))", boxSizing: "border-box" }}>
              <div style={{ width: 40, height: 4, borderRadius: 2, background: "#DADADA", margin: "0 auto 14px" }} />
              <div style={{ display: "flex", gap: 14, alignItems: "center", paddingBottom: 12, borderBottom: `1px solid ${p.line}` }}>
                {sheetProduct.images?.[0]
                  ? <img src={sheetProduct.images[0]} alt="" style={{ width: 56, height: 56, borderRadius: 12, objectFit: "cover" }} />
                  : <span style={{ width: 56, height: 56, borderRadius: 12, border: `1px solid ${p.line}`, display: "grid", placeItems: "center" }}><Ico d={Package} color={p.faint} /></span>}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 16, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sheetProduct.name}</div>
                  <div style={{ fontSize: 14, color: p.soft, marginTop: 2 }}>{formatPrice(Number(sheetProduct.price) || 0)} · {stockOf(sheetProduct)} left</div>
                </div>
              </div>
              {menuRow(Edit, "Edit product", "Name, photos, price, sizes, stock", () => openDialog("edit", sheetProduct.id), false, "m-product-edit")}
              {menuRow(Eye, "View as a buyer", "Open the product page", () => { setPhoneMenuFor(null); navigate(`/product/${sheetProduct.id}?from=${encodeURIComponent(location)}`); })}
              {menuRow(
                sheetProduct.isActive ? EyeOff : Eye,
                sheetProduct.isActive ? "Hide from shop" : "Show in shop",
                sheetProduct.isActive ? "Keep it in your catalog, but stop buyers ordering it" : "Make it available to buyers again",
                () => { setPhoneMenuFor(null); visibilityMutation.mutate(sheetProduct); },
                false,
                "m-product-visibility",
              )}
              {menuRow(Share2, "Share product link", "For Instagram, TikTok or WhatsApp status", () => openDialog("share", sheetProduct.id))}
              {menuRow(ShoppingCart, "Make a cart link", "A ready cart with this product", () => openDialog("cart", sheetProduct.id))}
              {menuRow(Trash2, "Delete product", "", () => openDialog("delete", sheetProduct.id), true, "m-product-delete")}
            </div>
          </div>
        )}
        {dialogProduct && phoneDialog?.kind === "edit" && user?.id && (
          <MobileAddProductWizard open editProduct={dialogProduct} onClose={() => { setPhoneDialog(null); void refetch(); }} store={phoneStore as any} userId={user.id} />
        )}
        {dialogProduct && phoneDialog?.kind === "share" && <ProductShareDialog product={dialogProduct} hideTrigger controlledOpen onControlledOpenChange={(v) => { if (!v) setPhoneDialog(null); }} />}
        {dialogProduct && phoneDialog?.kind === "delete" && <DeleteProductDialog product={dialogProduct} hideTrigger controlledOpen onControlledOpenChange={(v) => { if (!v) setPhoneDialog(null); }} />}
        {dialogProduct && phoneDialog?.kind === "cart" && <CartLinkGeneratorDialog products={products} initialProductId={dialogProduct.id} hideTrigger controlledOpen onControlledOpenChange={(v) => { if (!v) setPhoneDialog(null); }} />}
        <SellerUpgradeModal open={upgradeModalOpen} onClose={() => setUpgradeModalOpen(false)} isRenewal={isRenewal}
          onUpgraded={() => { prevTierLimitRef.current = tierInfo?.effectiveLimit ?? null; setJustPurchasedPlan(true); setUpgradeModalOpen(false); }} />
      </MobileSellerShell>
    );
  }

  return (
    <DashboardLayout role="seller">
      <div className="p-8">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground" data-testid="heading-products">My Products</h1>
            <p className="text-muted-foreground mt-1">Manage your product catalog</p>
          </div>
          <div className="flex items-center gap-2">
            <CartLinkGeneratorDialog products={products} />
            {atProductLimit ? (
              <Button
                onClick={() => setUpgradeModalOpen(true)}
                className={`gap-2 text-white ${isRenewal ? "bg-red-500 hover:bg-red-600" : "bg-amber-500 hover:bg-amber-600"}`}
              >
                <RefreshCw className="h-4 w-4" />
                {isRenewal ? "Renew Plan to Add Products" : "Add Product (Upgrade Required)"}
              </Button>
            ) : (
              <AddProductEntry />
            )}
          </div>
        </div>
        {deliveryDurationPendingCount > 0 && (
          <div role="status" className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200">
            <p className="font-semibold">Delivery time required</p>
            <p className="mt-1">
              {deliveryDurationPendingCount} active product{deliveryDurationPendingCount === 1 ? " was" : "s were"} hidden because delivery time was missing. Edit {deliveryDurationPendingCount === 1 ? "it" : "them"} and enter an exact duration; each product will return to your shop after saving.
            </p>
          </div>
        )}

        {/* Plan expiry banners */}
        {atProductLimit && isRenewal && (
          <div className="mb-5 rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/30 dark:border-red-700/50 p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-red-800 dark:text-red-300">Plan B has expired — product limit restored</p>
              <p className="text-sm text-red-700 dark:text-red-400 mt-0.5">
                You've reached your free-tier limit of {tierInfo?.freeTierLimit ?? 20} products.
                Renew Plan B to get unlimited listings again, or upgrade to Plan C for permanent access.
              </p>
              {tierInfo?.sellerPlanExpiresAt && (
                <p className="text-xs text-red-600/80 dark:text-red-500 mt-1">
                  Expired: {new Date(tierInfo.sellerPlanExpiresAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                </p>
              )}
            </div>
            <Button size="sm" onClick={() => setUpgradeModalOpen(true)} className="shrink-0 bg-red-600 hover:bg-red-700 text-white border-0 gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" /> Renew
            </Button>
          </div>
        )}

        {planBExpiredUnderLimit && (
          <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-700/50 p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-amber-800 dark:text-amber-300">Plan B expired — listing limit will apply soon</p>
              <p className="text-sm text-amber-700 dark:text-amber-400 mt-0.5">
                Your Plan B subscription has expired. You can still add products up to the free-tier limit of {tierInfo?.freeTierLimit ?? 20}.
                You currently have {tierInfo?.productCount ?? 0} products listed.
                Renew to keep unlimited access.
              </p>
              {tierInfo?.sellerPlanExpiresAt && (
                <p className="text-xs text-amber-600/80 dark:text-amber-500 mt-1">
                  Expired: {new Date(tierInfo.sellerPlanExpiresAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                </p>
              )}
            </div>
            <Button size="sm" onClick={() => setUpgradeModalOpen(true)} className="shrink-0 gap-1.5" variant="outline">
              <RefreshCw className="h-3.5 w-3.5" /> Renew
            </Button>
          </div>
        )}

        <SellerUpgradeModal
          open={upgradeModalOpen}
          onClose={() => setUpgradeModalOpen(false)}
          isRenewal={isRenewal}
          onUpgraded={() => {
            prevTierLimitRef.current = tierInfo?.effectiveLimit ?? null;
            setJustPurchasedPlan(true);
            setUpgradeModalOpen(false);
          }}
        />

        <div className="mb-6">
          <div className="relative">
            {isSearching ? (
              <Loader2 className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground animate-spin" />
            ) : (
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            )}
            <Input
              placeholder="Search products..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
              data-testid="input-search-products"
            />
            {isSearching && (
              <span className="absolute right-3 top-1/2 transform -translate-y-1/2 text-xs text-muted-foreground">
                Searching...
              </span>
            )}
          </div>
        </div>

        {isError ? (
          <Card className="p-8">
            <div className="text-center">
              <AlertCircle className="h-12 w-12 mx-auto text-destructive mb-4" />
              <h3 className="text-lg font-semibold mb-2">Failed to Load Products</h3>
              <p className="text-muted-foreground mb-4">
                {error instanceof Error ? error.message : "An error occurred while loading your products"}
              </p>
              <Button onClick={() => refetch()} data-testid="button-retry-products">
                <RotateCcw className="mr-2 h-4 w-4" />
                Try Again
              </Button>
            </div>
          </Card>
        ) : isLoading ? (
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="overflow-hidden border-border/70 bg-card/90 p-0 shadow-sm">
                <div className="animate-pulse">
                  <div className="aspect-[4/3] bg-muted" />
                  <div className="space-y-1.5 p-2">
                    <div className="h-4 w-2/3 rounded bg-muted" />
                    <div className="h-3 w-full rounded bg-muted" />
                    <div className="h-3 w-3/4 rounded bg-muted" />
                    <div className="flex gap-2">
                      <div className="h-4 w-14 rounded-full bg-muted" />
                      <div className="h-4 w-14 rounded-full bg-muted" />
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {filteredProducts.map((product) => (
              <Card
                key={product.id}
                className={`overflow-hidden border-border/70 bg-card/95 p-0 shadow-sm transition-all hover:shadow-md ${product.id === highlightedProductId ? "ring-2 ring-primary shadow-lg" : ""}`}
                data-testid={`card-product-${product.id}`}
              >
                <div className="relative aspect-[4/3] bg-muted/50">
                  {product.images[0] ? (
                    <img 
                      src={product.images[0]} 
                      alt={product.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <Package className="h-8 w-8 text-muted-foreground/50" />
                    </div>
                  )}
                  <div className="absolute right-1.5 top-1.5 flex gap-1">
                    <ProductFormDialog mode="edit" product={product} />
                    <DeleteProductDialog product={product} />
                     <Button
                       variant="secondary"
                       size="icon"
                        className="h-7 w-7 border border-border/80 bg-background/95 shadow-sm backdrop-blur-sm hover:bg-background"
                        onClick={() => navigate(`/product/${product.id}?from=${encodeURIComponent(location)}`)}
                        data-testid={`button-view-${product.id}`}
                      >
                       <Eye className="h-3 w-3" />
                     </Button>
                    <ProductShareDialog product={product} />
                  </div>
                </div>

                <div className="space-y-1.5 p-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold" data-testid={`text-name-${product.id}`}>
                      {product.name}
                    </h3>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                      {product.description}
                    </p>
                  </div>

                  <div className="space-y-0.5">
                    <div className="min-w-0">
                      <span className="text-base font-bold text-primary">GHS {product.price}</span>
                      {product.costPrice && (
                        <span className="ml-1.5 text-[11px] text-muted-foreground line-through">
                          GHS {product.costPrice}
                        </span>
                      )}
                    </div>
                    {product.category && (
                      <Badge variant="outline" className="max-w-full truncate text-[10px]">
                        {product.category}
                      </Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(() => {
                      const remainingStock = getProductRemainingStock(product);
                      return (
                        <Badge
                          variant={remainingStock > 5 ? "default" : "destructive"}
                          className="text-[10px]"
                        >
                          {remainingStock <= 0
                            ? "Out of stock"
                            : remainingStock <= 5
                              ? `Low stock: ${remainingStock} left`
                              : `${remainingStock} in stock`}
                        </Badge>
                      );
                    })()}
                    <Badge variant={product.isActive ? "default" : "secondary"} className="text-[10px]">
                      {product.isActive ? "Active" : "Inactive"}
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-6 gap-1 px-2 text-[10px]"
                      onClick={() => visibilityMutation.mutate(product)}
                      disabled={visibilityMutation.isPending}
                      aria-label={`${product.isActive ? "Hide" : "Show"} ${product.name} ${product.isActive ? "from" : "in"} your shop`}
                      data-testid={`button-product-visibility-${product.id}`}
                    >
                      {product.isActive ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      {product.isActive ? "Hide" : "Show"}
                    </Button>

                    {product.dynamicFields?.homepageFeatured && (
                      <Badge variant="outline" className="text-[10px]">Featured</Badge>
                    )}

                    {product.dynamicFields?.homepageNewArrival && (
                      <Badge variant="outline" className="text-[10px]">New Arrival</Badge>
                    )}
                  </div>
                </div>
              </Card>
            ))}
            
             {filteredProducts.length === 0 && !isSearching && (
               <div className="col-span-full text-center py-12">
                 <Package className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                 <p className="text-muted-foreground" data-testid="text-no-products">
                   {debouncedSearchQuery ? "No products found matching your search" : "No products yet. Add your first product to get started!"}
                 </p>
               </div>
            )}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
