/**
 * Phone-only "Add product" flow (owner-approved design, 26 Nov 2026).
 *
 *   Step 1 · Product info        name, category, description, the store type's
 *                                 product details, delivery time
 *   Step 2 · Prices, colours &   price, "was price" (shown crossed out),
 *            stock               sizes × colours stock grid (total is automatic)
 *                                 or one quantity for single items
 *   Step 3 · adapts to product   clothing → measuring picture + numbers per size
 *                                 shoes → EU/UK/US + foot length chart
 *                                 beauty → size/volume and product facts
 *                                 jewellery/belts/fabric → nothing to measure
 *
 * Saves through the same endpoints as the desktop form: POST /api/products,
 * then one POST /api/products/:id/variants per colour + size with stock.
 */
import ProductVideoField from "@/components/ProductVideoField";
import MediaRotationButton from "@/components/MediaRotationButton";
import { restoreCloudinaryOriginalUrl } from "@/lib/cloudinaryMedia";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  getStoreTypeProductFields,
  buildStoreTypeProductDefaults,
  type DynamicField,
  type StoreType,
} from "@shared/storeTypes";
import {
  MEASUREMENT_GUIDES,
  BODY_GUIDES,
  GARMENT_GUIDE_CHOICES,
  SHOE_SIZE_TABLE,
  measurementPicture,
  suggestMeasureMode,
  suggestSizePresets,
  toLegacySizeGuide,
  type MeasurementGuideData,
  type MeasurementGuideId,
  type BodyGuideId,
} from "@/lib/measurementGuides";

interface Props {
  open: boolean;
  onClose: () => void;
  store: { id: string; storeType?: string | null } | null | undefined;
  userId: string;
  adminMode?: boolean;
  /** Edit an existing product with the same phone screens (owner, 7 Dec 2026). */
  editProduct?: any | null;
}

interface ColourEntry { id: string; name: string; images: string[] }

const DELIVERY_OPTIONS = ["Same day", "Next day", "1-2 days", "2-3 days", "3-5 business days", "5-7 business days", "1-2 weeks"];
const SWATCHES: Record<string, string> = {
  black: "#121212", white: "#f8f8f6", red: "#c62828", blue: "#1e56c4", navy: "#1f2f5c", green: "#2e7d32",
  yellow: "#f2c200", orange: "#ef6c00", pink: "#ec5f95", purple: "#7b3fa0", brown: "#7a4e33", beige: "#d8c3a5",
  cream: "#f2ead8", grey: "#8a8a8a", gray: "#8a8a8a", gold: "#c9a227", silver: "#b9bec5", maroon: "#6d1b1b", wine: "#6d1b2e", nude: "#d6a77a",
};
const swatchFor = (name: string) => SWATCHES[name.trim().toLowerCase().split(/\s+/).pop() || ""] || "#c9c5be";
const HIDDEN_FIELD_NAMES = new Set(["sku", "barcode"]);
const isPrice = (v: string) => /^\d+(\.\d{1,2})?$/.test(v.trim());
const uid = () => Math.random().toString(36).slice(2, 10);

async function sendJson<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: "include",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let parsed: any = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { parsed = null; }
  if (!res.ok) {
    let msg = parsed?.error || parsed?.message || text || `Request failed (${res.status})`;
    if (typeof msg === "string" && msg.trim().startsWith("[")) {
      try { msg = JSON.parse(msg).map((e: any) => e.message).join(". "); } catch { /* keep raw */ }
    }
    throw new Error(String(msg));
  }
  return parsed as T;
}

type UploadedPhoto = { url: string; width?: number | null; height?: number | null };

async function uploadImage(file: File): Promise<UploadedPhoto> {
  for (const [endpoint, withCreds] of [["/api/upload/image", true], ["/api/upload/public", false]] as const) {
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(endpoint, { method: "POST", body: fd, credentials: withCreds ? "include" : "omit" });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.url) return { url: String(json.url), width: json.width ?? null, height: json.height ?? null };
    } catch { /* try next */ }
  }
  throw new Error("Photo upload failed. Check your connection and try again.");
}

/** Background removed, product on pure white. Falls back to the original photo. */
async function makeStudioPhoto(photo: UploadedPhoto): Promise<{ url: string; studio: boolean }> {
  try {
    const res = await fetch("/api/upload/studio-photo", {
      method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(photo),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.url) return { url: String(json.url), studio: !!json.studio };
  } catch { /* keep original */ }
  return { url: photo.url, studio: false };
}

/* ── Small building blocks (Tailwind tokens so light/dark both work) ───── */
const chipCls = (on: boolean) =>
  `h-10 rounded-full px-4 text-sm font-semibold transition-colors ${on ? "bg-primary text-primary-foreground" : "border border-border bg-background text-foreground"}`;
const inputCls = "h-12 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-[15px] text-foreground outline-none focus:border-primary";
const labelCls = "text-[13px] font-semibold text-foreground";

function Field({ label, htmlFor, children, hint }: { label: string; htmlFor?: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={htmlFor} className={labelCls}>{label}</label>
      {children}
      {hint && <p className="text-xs leading-snug text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors ${on ? "bg-primary" : "bg-muted-foreground/40"}`}>
      <span className={`absolute top-[3px] h-[26px] w-[26px] rounded-full bg-white shadow transition-all ${on ? "left-[23px]" : "left-[3px]"}`} />
    </button>
  );
}

function DynamicInput({ field, value, onChange }: { field: DynamicField; value: any; onChange: (v: any) => void }) {
  const id = `wiz-${field.name}`;
  const label = `${field.label}${field.required ? " *" : ""}`;
  if (field.type === "select" && Array.isArray(field.options)) {
    return (
      <div className="flex flex-col gap-2">
        <span className={labelCls}>{label}</span>
        <div className="flex flex-wrap gap-2">
          {field.options.map((opt) => (
            <button key={opt} type="button" className={chipCls(value === opt)} aria-pressed={value === opt} onClick={() => onChange(value === opt ? "" : opt)}>{opt}</button>
          ))}
        </div>
      </div>
    );
  }
  if (field.type === "multiselect" && Array.isArray(field.options)) {
    const list: string[] = Array.isArray(value) ? value : [];
    return (
      <div className="flex flex-col gap-2">
        <span className={labelCls}>{label}</span>
        <div className="flex flex-wrap gap-2">
          {field.options.map((opt) => {
            const on = list.includes(opt);
            return (
              <button key={opt} type="button" aria-pressed={on}
                className={`h-9 rounded-full px-3 text-[13px] font-semibold ${on ? "bg-primary/15 text-primary" : "border border-border bg-background text-foreground"}`}
                onClick={() => onChange(on ? list.filter((x) => x !== opt) : [...list, opt])}>{on ? `✓ ${opt}` : opt}</button>
            );
          })}
        </div>
      </div>
    );
  }
  if (field.type === "textarea") {
    return (
      <Field label={label} htmlFor={id}>
        <textarea id={id} rows={2} value={value || ""} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)}
          className="min-w-0 resize-none rounded-xl border border-border bg-background px-3 py-2.5 text-sm leading-relaxed text-foreground outline-none focus:border-primary" />
      </Field>
    );
  }
  return (
    <Field label={label} htmlFor={id}>
      <input id={id} type={field.type === "date" ? "date" : field.type === "number" ? "number" : "text"} value={value || ""}
        placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} className={inputCls} />
    </Field>
  );
}

/* ── The wizard ──────────────────────────────────────────────────────────── */
export default function MobileAddProductWizard({ open, onClose, store, userId, adminMode = false, editProduct }: Props) {
  const isEdit = Boolean(editProduct?.id);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const storeType = (store?.storeType || "clothing") as StoreType;
  const isBeauty = storeType === "beauty_cosmetics";
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: allCategories = [] } = useQuery<any[]>({
    queryKey: ["/api/categories", "active"],
    queryFn: async () => (await fetch("/api/categories?isActive=true")).json(),
    enabled: open,
  });
  const categories = useMemo(
    () => (Array.isArray(allCategories) ? allCategories : []).filter(
      (c: any) => !c.storeTypes || c.storeTypes.length === 0 || c.storeTypes.includes(storeType),
    ),
    [allCategories, storeType],
  );

  const productFields = useMemo(
    () => getStoreTypeProductFields(storeType).filter((f) => !HIDDEN_FIELD_NAMES.has(f.name)),
    [storeType],
  );

  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  // Step 1
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [description, setDescription] = useState("");
  const [specific, setSpecific] = useState<Record<string, any>>({});
  const [availabilityType, setAvailabilityType] = useState<"instant" | "pre_order" | "">("");
  const [preOrderDeliveryTime, setPreOrderDeliveryTime] = useState("");
  const [delivery, setDelivery] = useState("");
  const [customDelivery, setCustomDelivery] = useState("");
  // Step 2
  const [price, setPrice] = useState("");
  const [wasPrice, setWasPrice] = useState("");
  const [discount, setDiscount] = useState("0");
  const [wholesaleEnabled, setWholesaleEnabled] = useState(false);
  const [wholesaleMinQuantity, setWholesaleMinQuantity] = useState("10");
  const [hasOptions, setHasOptions] = useState(true);
  const [sizes, setSizes] = useState<string[]>([]);
  const [customSize, setCustomSize] = useState("");
  const [colours, setColours] = useState<ColourEntry[]>([]);
  const [newColour, setNewColour] = useState("");
  const [stock, setStock] = useState<Record<string, string>>({}); // `${colourId}|${size}` → qty
  const [singlePhotos, setSinglePhotos] = useState<string[]>([]);
  const [video, setVideo] = useState("");
  const [singleQty, setSingleQty] = useState("1");
  const [uploadingFor, setUploadingFor] = useState<string | null>(null);
  const [studioPhotos, setStudioPhotos] = useState(true);
  // Step 3
  const [guideOverride, setGuideOverride] = useState<MeasurementGuideId | null>(null);
  const [unit, setUnit] = useState<"cm" | "in">("cm");
  const [activeSize, setActiveSize] = useState<string>("");
  const [measures, setMeasures] = useState<Record<string, Record<string, string>>>({});
  const [withBody, setWithBody] = useState(false);
  const [bodyMeasures, setBodyMeasures] = useState<Record<string, Record<string, string>>>({});
  const [shoeChart, setShoeChart] = useState<Record<string, { uk?: string; us?: string; footLength?: string; footWidth?: string }>>({});
  const [shoeFit, setShoeFit] = useState<"small" | "true" | "large">("true");
  const [error, setError] = useState<string | null>(null);
  const [existingVariants, setExistingVariants] = useState<Array<{ id: string; color: string; size: string; stock: number; images: string[] }>>([]);
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestName, setRequestName] = useState("");
  const [requestState, setRequestState] = useState<{ busy: boolean; message: string | null }>({ busy: false, message: null });

  // Reset everything when the flow is opened fresh.
  useEffect(() => {
    if (!open) return;
    setStep(1); setSaving(false); setError(null);
    setName(""); setCategoryId(""); setDescription(""); setSpecific({}); setAvailabilityType(""); setPreOrderDeliveryTime(""); setDelivery(""); setCustomDelivery("");
    setPrice(""); setWasPrice(""); setDiscount("0"); setWholesaleEnabled(false); setWholesaleMinQuantity("10"); setHasOptions(!isBeauty); setSizes([]); setCustomSize(""); setColours([]); setNewColour("");
    setStock({}); setSinglePhotos([]); setSingleQty("1"); setVideo("");
    setGuideOverride(null); setUnit("cm"); setActiveSize(""); setMeasures({}); setWithBody(false); setBodyMeasures({});
    setShoeChart({}); setShoeFit("true");
    setRequestOpen(false); setRequestName(""); setRequestState({ busy: false, message: null });
    setExistingVariants([]);
    if (!editProduct?.id) return;
    // Edit: fill every step with what the product has now.
    const ep = editProduct;
    const df = (ep.dynamicFields || {}) as Record<string, any>;
    setName(String(ep.name || ""));
    setCategoryId(String(ep.categoryId || ""));
    setDescription(String(ep.description || ""));
    setSpecific({ ...(df.storeSpecific || {}) });
    setAvailabilityType(df.availabilityType === "pre_order" ? "pre_order" : "instant");
    setPreOrderDeliveryTime(String(df.preOrderDeliveryTime || ""));
    const savedDelivery = String(ep.deliveryDuration || "").trim();
    if (DELIVERY_OPTIONS.includes(savedDelivery)) {
      setDelivery(savedDelivery);
      setCustomDelivery("");
    } else if (savedDelivery) {
      setDelivery("custom");
      setCustomDelivery(savedDelivery);
    } else {
      setDelivery("");
      setCustomDelivery("");
    }
    setPrice(ep.price != null ? String(Number(ep.price)) : "");
    setWasPrice(ep.costPrice != null && Number(ep.costPrice) > 0 ? String(Number(ep.costPrice)) : "");
    setDiscount(String(Math.min(99, Math.max(0, Number(ep.discount) || 0))));
    setWholesaleEnabled(Boolean(ep.wholesaleEnabled));
    setWholesaleMinQuantity(String(ep.wholesaleMinQuantity || 10));
    setVideo(String(ep.video || ""));
    const mg = df.measurementGuide as MeasurementGuideData | undefined;
    if (mg?.type) {
      setGuideOverride(mg.type);
      setUnit(mg.unit === "in" ? "in" : "cm");
      setMeasures(mg.rows || {});
      if (mg.body?.rows) { setWithBody(true); setBodyMeasures(mg.body.rows); }
      if (mg.shoeSizes || MEASUREMENT_GUIDES[mg.type]?.kind === "shoes") {
        const chart: Record<string, { uk?: string; us?: string; footLength?: string; footWidth?: string }> = {};
        for (const [sz, row] of Object.entries(mg.rows || {})) chart[sz] = { ...(chart[sz] || {}), footLength: (row as any).footLength, footWidth: (row as any).footWidth };
        for (const [sz, row] of Object.entries(mg.shoeSizes || {})) chart[sz] = { ...(chart[sz] || {}), uk: row.uk, us: row.us };
        setShoeChart(chart);
        if (mg.shoeFit) setShoeFit(mg.shoeFit);
      }
    }
    let cancelled = false;
    const variantsPath = adminMode ? `/api/admin/products/${encodeURIComponent(ep.id)}/variants` : `/api/seller/products/${encodeURIComponent(ep.id)}/variants`;
    void fetch(variantsPath, { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load this product's saved color options.");
        return response.json();
      })
      .catch((loadError: unknown) => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Could not load this product's saved color options.");
        return null;
      })
      .then((list: any[] | null) => {
        if (cancelled || !Array.isArray(list)) return;
        const variants = (Array.isArray(list) ? list : []).filter((v) => v && (v.color || v.size));
        setExistingVariants(variants.map((v) => ({ id: String(v.id), color: String(v.color || "").trim(), size: String(v.size || "").trim(), stock: Number(v.stock) || 0, images: Array.isArray(v.images) ? v.images : [] })));
        if (variants.length === 0) {
          setHasOptions(false);
          setSinglePhotos(Array.isArray(ep.images) ? ep.images.slice(0, 8) : []);
          setSingleQty(String(Math.max(0, Number(ep.stock) || 0)));
          return;
        }
        setHasOptions(true);
        const byColour = new Map<string, ColourEntry>();
        const sizeSet: string[] = [];
        const nextStock: Record<string, string> = {};
        for (const v of variants) {
          const colourName = String(v.color || "").trim() || "Default";
          let entry = byColour.get(colourName.toLowerCase());
          if (!entry) { entry = { id: uid(), name: colourName, images: [] }; byColour.set(colourName.toLowerCase(), entry); }
          for (const img of (Array.isArray(v.images) ? v.images : [])) if (img && !entry.images.includes(img)) entry.images.push(img);
          const sz = String(v.size || "").trim();
          const key = sz && sz !== "One size" ? sz : "";
          if (key && !sizeSet.includes(key)) sizeSet.push(key);
          nextStock[`${entry.id}|${key}`] = String(Math.max(0, Number(v.stock) || 0));
        }
        const colourList = Array.from(byColour.values());
        // Product photos not tied to a colour go on the first colour.
        if (colourList.length && Array.isArray(ep.images)) {
          for (const img of ep.images) if (img && !colourList.some((c) => c.images.includes(img))) colourList[0].images.push(img);
        }
        setColours(colourList);
        setSizes(sizeSet);
        setStock(nextStock);
      });
    return () => { cancelled = true; };
  }, [open, isBeauty, editProduct?.id, adminMode]);

  // Lock page scroll behind the full-screen flow.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  useEffect(() => { scrollRef.current?.scrollTo({ top: 0 }); setError(null); }, [step]);
  // Hide the error as soon as the seller changes something.
  useEffect(() => { setError(null); }, [name, categoryId, description, specific, price, wasPrice, discount, wholesaleEnabled, wholesaleMinQuantity, hasOptions, sizes, colours, stock, singlePhotos, singleQty, measures, shoeChart]);

  const category = categories.find((c: any) => c.id === categoryId);
  const measureMode = useMemo(
    () => suggestMeasureMode({ storeType, categorySlug: category?.slug, categoryName: category?.name, genderTarget: specific.genderTarget }),
    [storeType, category?.slug, category?.name, specific.genderTarget],
  );
  const guideId: MeasurementGuideId | null =
    measureMode.mode === "garment" ? (guideOverride || measureMode.guide) : null;
  const guide = guideId ? MEASUREMENT_GUIDES[guideId] : null;
  const isShoes = guide?.kind === "shoes";
  const oneSizeGuide = !!guide?.oneSize;
  const bodyGuideId: BodyGuideId = /^(men|boys)$/i.test(String(specific.genderTarget || "")) ? "body-men" : "body-women";

  // Step 1 shows the store type's product details that fit THIS item: "Fit"
  // only for garments (not shoes, bags, hijabs or jewellery). Beauty facts are
  // asked in step 3 instead.
  const isGarment = measureMode.mode === "garment" && !MEASUREMENT_GUIDES[guideOverride || measureMode.guide].kind;
  const step1Fields: DynamicField[] = isBeauty ? [] : productFields
    .filter((f) => f.name !== "fitType" || isGarment || !categoryId)
    .map((f) => (f.name === "fitType" ? { ...f, required: isGarment } : f));
  const step3BeautyFields = isBeauty ? productFields : [];

  const sizePresets = isBeauty ? [] : suggestSizePresets({ categorySlug: category?.slug, categoryName: category?.name, guide: guideId });
  const effectiveSizes = hasOptions ? sizes : [];
  const sizeLabels = effectiveSizes.length > 0 ? effectiveSizes : ["One size"];
  const measureSizes = oneSizeGuide ? ["One size"] : sizeLabels;
  const currentMeasureSize = measureSizes.includes(activeSize) ? activeSize : measureSizes[0];

  const qty = (colourId: string, size: string) => Math.max(0, parseInt(stock[`${colourId}|${size}`] || "0", 10) || 0);
  const stockKeys = (effectiveSizes.length > 0 ? effectiveSizes : [""]);
  const totalStock = hasOptions
    ? colours.reduce((sum, c) => sum + stockKeys.reduce((s, sz) => s + qty(c.id, sz), 0), 0)
    : Math.max(0, parseInt(singleQty || "0", 10) || 0);
  const allPhotos = hasOptions
    ? Array.from(new Set([...singlePhotos, ...colours.flatMap((c) => c.images)]))
    : singlePhotos;

  if (!open) return null;

  /* ── handlers ── */
  const toggleSize = (s: string) => setSizes((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));
  const addCustomSize = () => {
    const v = customSize.trim();
    if (v && !sizes.includes(v)) setSizes((p) => [...p, v]);
    setCustomSize("");
  };
  const addColour = () => {
    const v = newColour.trim();
    if (!v) return;
    if (colours.some((c) => c.name.toLowerCase() === v.toLowerCase())) { setNewColour(""); return; }
    const id = uid();
    const migratingSingleProduct = !hasOptions && colours.length === 0 && existingVariants.length === 0;
    setColours((p) => [...p, { id, name: v, images: migratingSingleProduct ? singlePhotos : [] }]);
    if (migratingSingleProduct) {
      const sizeKeys = sizes.length > 0 ? sizes : [""];
      setStock((current) => ({
        ...current,
        ...Object.fromEntries(sizeKeys.map((size, index) => [`${id}|${size}`, index === 0 ? singleQty : "0"])),
      }));
    }
    setHasOptions(true);
    setNewColour("");
  };
  const requestCategory = async () => {
    const nameToRequest = requestName.trim();
    if (nameToRequest.length < 2) { setRequestState({ busy: false, message: "Type the category name first." }); return; }
    setRequestState({ busy: true, message: null });
    try {
      const res = await sendJson<any>("POST", "/api/seller/categories/request", { name: nameToRequest });
      setRequestState({
        busy: false,
        message: res?.isActive
          ? `“${res.name}” already exists. Pick it from the list above.`
          : `Requested “${nameToRequest}”. You'll be notified when an admin approves it; until then, pick the closest category.`,
      });
      setRequestName("");
      queryClient.invalidateQueries({ queryKey: ["/api/categories", "active"] });
    } catch (e: any) {
      setRequestState({ busy: false, message: e?.message || "Couldn't send the request. Try again." });
    }
  };
  const removeColour = (id: string) => setColours((p) => p.filter((c) => c.id !== id));
  const handlePhotos = async (files: FileList | null, target: string) => {
    if (!files || files.length === 0) return;
    setUploadingFor(target);
    try {
      const uploaded: UploadedPhoto[] = [];
      for (const file of Array.from(files).slice(0, 8)) uploaded.push(await uploadImage(file));
      let urls = uploaded.map((u) => u.url);
      if (studioPhotos) {
        const results = await Promise.all(uploaded.map(makeStudioPhoto));
        urls = results.map((r) => r.url);
        if (results.some((r) => !r.studio)) {
          toast({ title: "Some photos kept as they are", description: "The white background couldn't be made for every photo. You can still use them." });
        }
      }
      if (target === "__single") setSinglePhotos((p) => [...p, ...urls].slice(0, 8));
      else setColours((p) => p.map((c) => (c.id === target ? { ...c, images: [...c.images, ...urls].slice(0, 8) } : c)));
    } catch (e: any) {
      toast({ title: "Photo not added", description: e?.message || "Upload failed", variant: "destructive" });
    } finally {
      setUploadingFor(null);
    }
  };
  const removePhoto = (target: string, url: string) => {
    if (target === "__single") setSinglePhotos((p) => p.filter((u) => u !== url));
    else setColours((p) => p.map((c) => (c.id === target ? { ...c, images: c.images.filter((u) => u !== url) } : c)));
  };
  const handleStudioPhotosToggle = async (enabled: boolean) => {
    if (uploadingFor) return;
    setUploadingFor("__studio");
    try {
      const mapPhotos = async (photos: string[]) => Promise.all(photos.map(async (url) => {
        if (!enabled) return restoreCloudinaryOriginalUrl(url) || url;
        return (await makeStudioPhoto({ url })).url;
      }));

      if (hasOptions) {
        const updatedColours = await Promise.all(colours.map(async (colour) => ({
          ...colour,
          images: await mapPhotos(colour.images),
        })));
        setColours(updatedColours);
        if (enabled && updatedColours.some((colour) => colour.images.some((url) => !url.includes("/e_background_removal/")))) {
          toast({ title: "Some photos kept as they are", description: "Studio processing wasn't available for every photo. Original photos are still selected." });
        }
      } else {
        const updatedPhotos = await mapPhotos(singlePhotos);
        setSinglePhotos(updatedPhotos);
        if (enabled && updatedPhotos.some((url) => !url.includes("/e_background_removal/"))) {
          toast({ title: "Some photos kept as they are", description: "Studio processing wasn't available for every photo. Original photos are still selected." });
        }
      }
      setStudioPhotos(enabled);
    } finally {
      setUploadingFor(null);
    }
  };
  const makePhotoPrimary = (target: string, url: string) => {
    const moveToFront = (photos: string[]) => [url, ...photos.filter((photo) => photo !== url)];
    if (target === "__single") setSinglePhotos((photos) => moveToFront(photos));
    else setColours((current) => current.map((colour) => (
      colour.id === target ? { ...colour, images: moveToFront(colour.images) } : colour
    )));
  };
  const setMeasure = (size: string, key: string, v: string, body = false) => {
    const clean = v.replace(/[^0-9.]/g, "");
    (body ? setBodyMeasures : setMeasures)((prev) => ({ ...prev, [size]: { ...(prev[size] || {}), [key]: clean } }));
  };
  const copyFromPrevious = () => {
    const i = measureSizes.indexOf(currentMeasureSize);
    if (i <= 0) return;
    const prevSize = measureSizes[i - 1];
    setMeasures((p) => ({ ...p, [currentMeasureSize]: { ...(p[prevSize] || {}) } }));
  };
  const shoeRow = (size: string) => {
    const preset = SHOE_SIZE_TABLE[size];
    const row = shoeChart[size] || {};
    return { uk: row.uk ?? preset?.uk ?? "", us: row.us ?? "", footLength: row.footLength ?? preset?.cm ?? "", footWidth: row.footWidth ?? "" };
  };

  /* ── validation per step ── */
  const validate = (s: number): string | null => {
    if (s === 1) {
      if (name.trim().length < 2) return "Add a product name.";
      if (!categoryId) return "Choose a category.";
      if (description.trim().length < 10) return "Write a short description (at least 10 characters).";
      if (!availabilityType) return "Choose whether this product is instant or pre-order.";
      if (availabilityType === "pre_order" && preOrderDeliveryTime.trim().length < 10) return "Add a clear pre-order delivery estimate (at least 10 characters).";
      if (!delivery || (delivery === "custom" && !customDelivery.trim())) return "Enter the exact delivery time before publishing.";
      for (const f of step1Fields) {
        const v = specific[f.name];
        if (f.required && (v == null || (Array.isArray(v) ? v.length === 0 : String(v).trim() === ""))) return `Fill in “${f.label}”.`;
      }
    }
    if (s === 2) {
      if (!isPrice(price)) return "Enter the selling price, e.g. 450 or 450.00.";
      if (wasPrice.trim() && !isPrice(wasPrice)) return "The cost price must be a number, e.g. 250.";
      if (!/^[1-9]?\d$/.test(discount)) return "Enter a discount from 0 to 99%.";
      if (!/^\d+$/.test(wholesaleMinQuantity) || Number(wholesaleMinQuantity) < 2 || Number(wholesaleMinQuantity) > 10000) return "Set a wholesale minimum from 2 to 10,000.";
      if (hasOptions) {
        if (colours.length === 0) return isBeauty ? "Add at least one shade." : "Add at least one colour.";
      }
      if (allPhotos.length < 3) return `Add at least 3 photos in total (you have ${allPhotos.length}).`;
      if (totalStock <= 0) return "Enter how many you have in stock.";
    }
    if (s === 3) {
      if (isBeauty) {
        for (const f of step3BeautyFields) {
          const v = specific[f.name];
          if (f.required && (v == null || String(v).trim() === "")) return `Fill in “${f.label}”.`;
        }
      } else if (guide && isShoes) {
        const missing = sizeLabels.find((sz) => !shoeRow(sz).footLength);
        if (missing) return `Add the foot length for size ${missing}.`;
      } else if (guide) {
        for (const sz of measureSizes) {
          const row = measures[sz] || {};
          const gap = guide.fields.find((f) => !f.optional && !String(row[f.key] || "").trim());
          if (gap) return `Add “${gap.label}” for ${sz === "One size" ? "this item" : `size ${sz}`}.`;
        }
      }
    }
    return null;
  };
  const next = () => {
    const err = validate(step);
    if (err) { setError(err); return; }
    if (step < 3) setStep(step + 1);
    else void publish();
  };

  /* ── save ── */
  const publish = async () => {
    setSaving(true);
    setError(null);
    try {
      let measurementGuide: MeasurementGuideData | undefined;
      if (guide && guideId) {
        measurementGuide = {
          type: guideId,
          unit,
          rows: isShoes
            ? Object.fromEntries(sizeLabels.map((sz) => { const r = shoeRow(sz); return [sz, { footLength: r.footLength, footWidth: r.footWidth }]; }))
            : Object.fromEntries(measureSizes.map((sz) => [sz, measures[sz] || {}])),
          ...(withBody && !isShoes && !oneSizeGuide ? { body: { guide: bodyGuideId, rows: Object.fromEntries(measureSizes.map((sz) => [sz, bodyMeasures[sz] || {}])) } } : {}),
          ...(isShoes ? {
            shoeSizes: Object.fromEntries(sizeLabels.map((sz) => { const r = shoeRow(sz); return [sz, { uk: r.uk, us: r.us }]; })),
            shoeFit,
          } : {}),
        };
      }
      // Drop "Fit" if the seller picked it before switching to a non-garment category.
      const { fitType: _fit, ...nonGarmentSpecific } = specific;
      const storeSpecific = buildStoreTypeProductDefaults(storeType, isGarment ? specific : nonGarmentSpecific);
      const productData: any = {
        name: name.trim(),
        description: description.trim(),
        price: Number(price).toFixed(2),
        costPrice: wasPrice.trim() ? Number(wasPrice).toFixed(2) : null,
        discount: Number(discount),
        wholesaleEnabled,
        wholesaleMinQuantity: Number(wholesaleMinQuantity),
        categoryId,
        stock: totalStock,
        images: allPhotos.slice(0, 8),
        video: video.trim() || null,
        deliveryDuration: delivery === "custom" ? customDelivery.trim() : delivery.trim(),
        sellerId: userId,
        storeId: store?.id || null,
        tags: [],
        dynamicFields: {
          storeType,
          storeSpecific,
          availabilityType,
          preOrderDeliveryTime: availabilityType === "pre_order" ? preOrderDeliveryTime.trim() : "",
          homepageFeatured: false,
          homepageNewArrival: false,
          variantSummary: [],
          ...(measurementGuide ? { measurementGuide, sizeGuide: isShoes ? undefined : toLegacySizeGuide(measurementGuide) } : {}),
        },
      };
      if (isEdit) {
        delete productData.sellerId;
        delete productData.storeId;
        productData.dynamicFields = { ...(editProduct?.dynamicFields || {}), ...productData.dynamicFields,
          homepageFeatured: editProduct?.dynamicFields?.homepageFeatured ?? false,
          homepageNewArrival: editProduct?.dynamicFields?.homepageNewArrival ?? false };
      }
      const created = isEdit
        ? await sendJson<any>("PATCH", `/api/products/${editProduct.id}`, productData)
        : await sendJson<any>("POST", "/api/products", productData);
      let variantFailures = 0;
      if (isEdit) {
        // Keep the colour/size options in step with what the seller set.
        const wanted = new Map<string, { color: string; size: string; stock: number; images: string[] }>();
        if (hasOptions) {
          for (const c of colours) for (const sz of stockKeys) {
            const q = qty(c.id, sz);
            if (q > 0) wanted.set(`${c.name.toLowerCase()}|${(sz || "One size").toLowerCase()}`, { color: c.name, size: sz || "One size", stock: q, images: c.images.slice(0, 8) });
          }
        }
        for (const v of existingVariants) {
          const key = `${v.color.toLowerCase()}|${(v.size || "One size").toLowerCase()}`;
          const want = wanted.get(key);
          try {
            if (!want) await sendJson("DELETE", `/api/products/${editProduct.id}/variants/${v.id}`);
            else if (want.stock !== v.stock || JSON.stringify(want.images) !== JSON.stringify(v.images)) {
              await sendJson("PUT", `/api/products/${editProduct.id}/variants/${v.id}`, want);
            }
          } catch { variantFailures += 1; }
          wanted.delete(key);
        }
        for (const want of Array.from(wanted.values())) {
          try { await sendJson("POST", `/api/products/${editProduct.id}/variants`, want); } catch { variantFailures += 1; }
        }
      } else if (hasOptions && created?.id) {
        for (const c of colours) {
          for (const sz of stockKeys) {
            const q = qty(c.id, sz);
            if (q <= 0) continue;
            try {
              // No sizes chosen → save as "One size" so every option has a size
              // (older server rules dropped size-less options from stock/photos).
              await sendJson("POST", `/api/products/${created.id}/variants`, { color: c.name, size: sz || "One size", images: c.images.slice(0, 8), stock: q });
            } catch { variantFailures += 1; }
          }
        }
      }
      for (const key of [["/api/products"], ["/api/products", "seller", userId], ["/api/products", "seller-dashboard", userId], ["/api/homepage/new-arrivals"], ["/api/homepage/featured-products"]]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
      toast({
        title: variantFailures ? "Product saved, check options" : isEdit ? "Changes saved" : "Product published",
        description: variantFailures
          ? `${variantFailures} colour/size option(s) didn't save. Open the product to add them.`
          : isEdit ? `${name.trim()} is updated.` : `${name.trim()} is now in your store.`,
        variant: variantFailures ? "destructive" : undefined,
      });
      onClose();
    } catch (e: any) {
      setError(e?.message || "Couldn't save the product. Try again.");
    } finally {
      setSaving(false);
    }
  };

  /* ── render ── */
  const stepTitle = step === 1 ? "Product info"
    : step === 2 ? (isBeauty ? "Prices, shades & stock" : "Prices, colours & stock")
    : isBeauty ? "Size & product facts" : isShoes ? "Shoe sizes" : measureMode.mode === "none" ? "Finish" : "Measurements";
  const colourWord = isBeauty ? "shade" : "colour";
  const hasDiscount = Number(discount) > 0 && Number(discount) < 100;
  const previewPrice = isPrice(price) ? Number(price) * (hasDiscount ? 1 - Number(discount) / 100 : 1) : 0;
  const previewWasPrice = wasPrice && isPrice(wasPrice) && Number(wasPrice) > previewPrice
    ? Number(wasPrice)
    : hasDiscount && isPrice(price) ? Number(price) : null;
  const pct = previewWasPrice && previewWasPrice > previewPrice
    ? Math.round(((previewWasPrice - previewPrice) / previewWasPrice) * 100)
    : null;

  // Portalled to <body> so the dashboard's phone layout rules (flex-wrap,
  // padding) and any transformed ancestor can't reshape this full-screen flow.
  return createPortal(
    <div className="fixed inset-0 z-[12500] flex flex-col bg-background text-foreground" role="dialog" aria-modal="true" aria-label={isEdit ? "Edit product" : "Add product"} data-fullscreen="">
      <header className="border-b border-border px-5 pb-3 pt-[max(12px,env(safe-area-inset-top,0px))]">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-bold tracking-wide text-primary">{isEdit ? "EDIT · " : ""}STEP {step} OF 3</div>
            <h1 className="mt-0.5 text-[19px] font-bold">{stepTitle}</h1>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>
        <div className="mt-2.5 grid grid-cols-3 gap-1.5" aria-hidden="true">
          {[1, 2, 3].map((n) => <span key={n} className={`h-1 rounded-full ${n <= step ? "bg-primary" : "bg-muted"}`} />)}
        </div>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-4">
        {step === 1 && (
          <div className="flex flex-col gap-[18px]">
            <Field label="Product name *" htmlFor="wiz-name">
              <input id="wiz-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Black abaya with gold embroidery" className={inputCls} />
            </Field>
            <Field label="Category *" htmlFor="wiz-cat">
              <select id="wiz-cat" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setGuideOverride(null); }} className={inputCls}>
                <option value="">Choose a category</option>
                {categories.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              {!requestOpen ? (
                <button type="button" onClick={() => setRequestOpen(true)} className="self-start py-1 text-[13px] font-semibold text-primary">
                  Can't find your category? Request one
                </button>
              ) : (
                <div className="mt-1 flex flex-col gap-2 rounded-xl border border-dashed border-border p-3">
                  <label htmlFor="wiz-req" className="text-xs text-muted-foreground">New category name. An admin reviews it before anyone can use it.</label>
                  <div className="flex gap-2">
                    <input id="wiz-req" value={requestName} onChange={(e) => setRequestName(e.target.value)} placeholder="e.g. Bridal shoes" className={`${inputCls} h-11`} />
                    <button type="button" onClick={() => void requestCategory()} disabled={requestState.busy} className="h-11 shrink-0 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-60">
                      {requestState.busy ? "Sending…" : "Request"}
                    </button>
                  </div>
                  {requestState.message && <p role="status" className="text-xs leading-snug text-foreground">{requestState.message}</p>}
                </div>
              )}
            </Field>
            <Field label="Description *" htmlFor="wiz-desc">
              <textarea id="wiz-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)}
                placeholder="What makes it special? Fabric feel, details, how it's worn…"
                className="min-w-0 resize-none rounded-xl border border-border bg-background px-3 py-2.5 text-sm leading-relaxed text-foreground outline-none focus:border-primary" />
            </Field>
            <Field
              label="Product availability *"
              htmlFor="wiz-availability"
              hint="Anything needing sewing or importing and taking more than a week must be marked pre-order."
            >
              <select id="wiz-availability" value={availabilityType} onChange={(event) => {
                const value = event.target.value;
                setAvailabilityType(value === "instant" || value === "pre_order" ? value : "");
              }} className={inputCls}>
                <option value="">Choose availability</option>
                <option value="instant">Instant — ready in Ghana, usually within a week</option>
                <option value="pre_order">Pre-order — needs making or importing</option>
              </select>
            </Field>
            {availabilityType === "pre_order" && (
              <Field
                label="Pre-order delivery estimate *"
                htmlFor="wiz-preorder-estimate"
                hint="Estimate delivery to Ghana using your past shipping or production experience."
              >
                <textarea
                  id="wiz-preorder-estimate"
                  rows={3}
                  value={preOrderDeliveryTime}
                  onChange={(event) => setPreOrderDeliveryTime(event.target.value)}
                  placeholder="e.g. Usually takes 2–3 weeks to arrive in Ghana based on our previous shipments."
                  className="min-w-0 resize-none rounded-xl border border-border bg-background px-3 py-2.5 text-sm leading-relaxed text-foreground outline-none focus:border-primary"
                />
              </Field>
            )}
            {step1Fields.map((f) => (
              <DynamicInput key={f.name} field={f} value={specific[f.name]} onChange={(v) => setSpecific((p) => ({ ...p, [f.name]: v }))} />
            ))}
            <Field label="Delivery time *" htmlFor="wiz-del" hint="This exact estimate will appear on the product page.">
              <select id="wiz-del" value={delivery} onChange={(e) => setDelivery(e.target.value)} className={inputCls}>
                <option value="">Choose delivery time</option>
                {DELIVERY_OPTIONS.map((d) => <option key={d} value={d}>{d}</option>)}
                <option value="custom">Other — enter exact time</option>
              </select>
              {delivery === "custom" && (
                <input value={customDelivery} onChange={(e) => setCustomDelivery(e.target.value)} placeholder="e.g. 4-6 business days" className={inputCls} />
              )}
            </Field>
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-[18px]">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Selling price (GH₵) *" htmlFor="wiz-price">
                <input id="wiz-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="450.00" className={inputCls} />
              </Field>
              {isEdit ? (
                <Field label="Was price / seller cost (GH₵)" htmlFor="wiz-was" hint="Buyers see this crossed out when it is higher than the sale price.">
                  <input id="wiz-was" inputMode="decimal" value={wasPrice} onChange={(e) => setWasPrice(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="Optional" className={inputCls} />
                </Field>
              ) : (
                <Field label="Discount (%)" htmlFor="wiz-discount">
                  <input id="wiz-discount" inputMode="numeric" value={discount} onChange={(e) => setDiscount(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="0" className={inputCls} />
                </Field>
              )}
            </div>
            <p className="-mt-2.5 text-xs leading-relaxed text-muted-foreground">
              {pct != null ? <>Buyers see GH₵{previewPrice.toFixed(2)}, <s>GH₵{previewWasPrice?.toFixed(2)}</s>, and a {pct}% badge.</> : "Set a discount or a higher was price to show a sale badge and crossed-out price."}
            </p>
            <div className="space-y-3 rounded-xl border border-border p-3.5">
             <div className="flex items-center justify-between gap-3">
               <div>
                 <p className="text-sm font-bold">Offer wholesale quotes</p>
                 <p className="mt-0.5 text-xs text-muted-foreground">Buyers can request a total price for a bulk quantity.</p>
               </div>
               <Toggle on={wholesaleEnabled} onChange={setWholesaleEnabled} label="Offer wholesale quotes" />
             </div>
             {wholesaleEnabled && (
               <Field label="Minimum wholesale quantity" htmlFor="wiz-wholesale-min" hint="Buyers must request at least this many items.">
                 <input id="wiz-wholesale-min" type="number" min="2" max="10000" inputMode="numeric" value={wholesaleMinQuantity}
                   onChange={(e) => setWholesaleMinQuantity(e.target.value.replace(/\D/g, "").slice(0, 5))} className={inputCls} />
               </Field>
             )}
            </div>
            {!isEdit && (
              <Field label="Was price / seller cost (GH₵)" htmlFor="wiz-was" hint="Buyers see this crossed out when it is higher than the sale price.">
                <input id="wiz-was" inputMode="decimal" value={wasPrice} onChange={(e) => setWasPrice(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="Optional" className={inputCls} />
              </Field>
            )}
            {availabilityType === "pre_order" && (
              <p className="-mt-3 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                The stock quantity below is your preorder limit. Buyers can only reserve the number of items you can fulfil.
              </p>
            )}

            <div className="flex items-center justify-between gap-3 rounded-xl border border-border p-3.5">
              <div>
                <div className="text-sm font-semibold">Different {isBeauty ? "shades or sizes" : "colours or sizes"}</div>
                <div className="mt-0.5 text-xs text-muted-foreground">{hasOptions ? "Off for a one-size, one-colour item" : `This item has one ${colourWord} and one size`}</div>
              </div>
              <Toggle on={hasOptions} onChange={setHasOptions} label={`Different ${colourWord}s or sizes`} />
            </div>
            {!hasOptions && (
              <div className="flex gap-2">
                <input
                  aria-label={`New ${colourWord} name`}
                  value={newColour}
                  onChange={(e) => setNewColour(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addColour(); } }}
                  placeholder={isBeauty ? "Shade name, e.g. Nude 02" : "Colour, e.g. Black"}
                  className={`${inputCls} h-11`}
                />
                <button type="button" onClick={addColour} className="h-11 shrink-0 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground">+ Add {colourWord}</button>
              </div>
            )}

            {hasOptions ? (
              <>
                <div className="flex flex-col gap-2">
                  <div className="text-[13px] font-bold">{isShoes ? "Shoe sizes you sell (EU)" : isBeauty ? "Sizes / volumes (optional)" : "Sizes you sell"}</div>
                  <div className="flex flex-wrap gap-2">
                    {[...sizePresets, ...sizes.filter((s) => !sizePresets.includes(s))].map((s) => (
                      <button key={s} type="button" aria-pressed={sizes.includes(s)} onClick={() => toggleSize(s)} className={`min-w-[46px] ${chipCls(sizes.includes(s))}`}>{s}</button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input aria-label="Other size" value={customSize} onChange={(e) => setCustomSize(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustomSize(); } }}
                      placeholder={isBeauty ? "e.g. 100ml" : isShoes ? "e.g. 47" : "Other size, e.g. 44 or Tall"} className={`${inputCls} h-10`} />
                    <button type="button" onClick={addCustomSize} className="h-10 shrink-0 rounded-full border border-dashed border-muted-foreground px-4 text-sm font-semibold text-primary">+ Add</button>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl bg-muted/50 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-bold">Studio photos</div>
                    <p className="text-xs leading-snug text-muted-foreground">Removes the background and puts your product on clean white, like the photos on KiyuMart.</p>
                  </div>
                  <Toggle on={studioPhotos} onChange={(enabled) => { void handleStudioPhotosToggle(enabled); }} label="Studio photos" />
                </div>
                <div className="flex flex-col gap-2">
                  <div className="text-[13px] font-bold">{isBeauty ? "Shades & photos" : "Colours & photos"}</div>
                  <p className="text-xs leading-relaxed text-muted-foreground">Photos are optional for each colour. Add at least 3 photos total across the product; colours without their own photos use the product gallery.</p>
                  <div className="flex flex-col rounded-xl border border-border">
                    {colours.map((c) => (
                      <div key={c.id} className="flex flex-col gap-2 border-b border-border px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="h-6 w-6 shrink-0 rounded-full border border-border" style={{ background: swatchFor(c.name) }} />
                          <span className="flex-1 text-sm font-semibold">{c.name}</span>
                          <span className="text-xs text-muted-foreground">{c.images.length ? `${c.images.length} photo${c.images.length === 1 ? "" : "s"}` : "No photos"}</span>
                          <button type="button" aria-label={`Remove ${c.name}`} onClick={() => removeColour(c.id)} className="grid h-9 w-9 place-items-center text-muted-foreground">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12" /></svg>
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          {c.images.map((u, index) => (
                            <div key={u} className="overflow-hidden rounded-xl border border-border bg-background">
                              <div className="relative aspect-square bg-muted/40 p-2">
                                <img src={u} alt={`${c.name} product photo ${index + 1}`} className="h-full w-full rounded object-contain" loading="lazy" />
                                {colours[0]?.id === c.id && index === 0 && (
                                  <span className="absolute left-3 top-3 rounded bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground">Cover image</span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 border-t border-border p-2">
                                {index > 0 && (
                                  <button type="button" onClick={() => makePhotoPrimary(c.id, u)} className="min-h-9 rounded-lg border border-border px-2 text-xs font-semibold text-foreground">
                                    Set first for colour
                                  </button>
                                )}
                                <MediaRotationButton
                                  value={u}
                                  compact
                                  onChange={(rotated) => {
                                    setColours((current) => current.map((colour) => ({
                                      ...colour,
                                      images: colour.images.map((image) => image === u ? rotated : image),
                                    })));
                                  }}
                                />
                                <button type="button" aria-label={`Remove ${c.name} photo ${index + 1}`} onClick={() => removePhoto(c.id, u)} className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted">
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12" /></svg>
                                </button>
                              </div>
                            </div>
                          ))}
                          {c.images.length < 8 && (
                            <label className="grid aspect-square cursor-pointer place-items-center rounded-xl border-2 border-dashed border-muted-foreground text-2xl text-primary">
                              {uploadingFor === c.id ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" /> : "+"}
                              <input type="file" accept="image/*" multiple className="sr-only" aria-label={`Add photos for ${c.name}`} onChange={(e) => { void handlePhotos(e.target.files, c.id); e.target.value = ""; }} />
                            </label>
                          )}
                        </div>
                      </div>
                    ))}
                    <div className="flex gap-2 p-2.5">
                      <input aria-label={`New ${colourWord} name`} value={newColour} onChange={(e) => setNewColour(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addColour(); } }}
                        placeholder={isBeauty ? "Shade name, e.g. Nude 02" : "Colour, e.g. Black"} className={`${inputCls} h-11`} />
                      <button type="button" onClick={addColour} className="h-11 shrink-0 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground">+ Add {colourWord}</button>
                    </div>
                  </div>
                </div>

                {colours.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <div className="text-[13px] font-bold">How many of each?</div>
                    <div className="-mt-1 text-xs text-muted-foreground">Type the quantity. Leave 0 if you don't have it.</div>
                    <div className="overflow-x-auto rounded-xl border border-border p-3">
                      <div className="grid items-center gap-2" style={{ gridTemplateColumns: `72px repeat(${stockKeys.length}, minmax(48px, 1fr))` }}>
                        <span />
                        {stockKeys.map((sz) => <span key={sz || "qty"} className="text-center text-xs font-bold text-muted-foreground">{sz || "Qty"}</span>)}
                        {colours.map((c) => (
                          <div key={c.id} className="contents">
                            <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold">
                              <span className="h-3 w-3 shrink-0 rounded-full border border-border" style={{ background: swatchFor(c.name) }} />
                              <span className="truncate">{c.name}</span>
                            </span>
                            {stockKeys.map((sz) => {
                              const k = `${c.id}|${sz}`;
                              const val = stock[k] ?? "";
                              return (
                                <input key={k} inputMode="numeric" aria-label={`${c.name} ${sz || ""} quantity`} value={val} placeholder="0"
                                  onChange={(e) => setStock((p) => ({ ...p, [k]: e.target.value.replace(/\D/g, "").slice(0, 5) }))}
                                  className={`h-11 min-w-0 rounded-lg border text-center text-[15px] font-bold outline-none focus:border-primary ${val && val !== "0" ? "border-border bg-background" : "border-border/60 bg-muted/50 text-muted-foreground"}`} />
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-primary/10 px-3.5 py-3">
                      <span className="text-[13px] text-primary">Total in stock (automatic)</span>
                      <strong className="text-lg text-primary">{totalStock}</strong>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="flex items-center gap-3 rounded-xl bg-muted/50 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-bold">Studio photos</div>
                    <p className="text-xs leading-snug text-muted-foreground">Removes the background and puts your product on clean white, like the photos on KiyuMart.</p>
                  </div>
                  <Toggle on={studioPhotos} onChange={(enabled) => { void handleStudioPhotosToggle(enabled); }} label="Studio photos" />
                </div>
                <div className="flex flex-col gap-2">
                  <div className="text-[13px] font-bold">Photos (at least 3)</div>
                  <div className="grid grid-cols-2 gap-3">
                    {singlePhotos.map((u, index) => (
                      <div key={u} className="overflow-hidden rounded-xl border border-border bg-background">
                        <div className="relative aspect-square bg-muted/40 p-2">
                          <img src={u} alt={`Product photo ${index + 1}`} className="h-full w-full rounded object-contain" loading="lazy" />
                          {index === 0 && <span className="absolute left-3 top-3 rounded bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground">Cover image</span>}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 border-t border-border p-2">
                          {index > 0 && (
                            <button type="button" onClick={() => makePhotoPrimary("__single", u)} className="min-h-9 rounded-lg border border-border px-3 text-xs font-semibold text-foreground">
                              Make cover
                            </button>
                          )}
                          <MediaRotationButton
                            value={u}
                            compact
                            onChange={(rotated) => setSinglePhotos((photos) => photos.map((photo) => photo === u ? rotated : photo))}
                          />
                          <button type="button" aria-label={`Remove product photo ${index + 1}`} onClick={() => removePhoto("__single", u)} className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12" /></svg>
                          </button>
                        </div>
                      </div>
                    ))}
                    {singlePhotos.length < 8 && (
                      <label className="grid aspect-square cursor-pointer place-items-center rounded-xl border-2 border-dashed border-muted-foreground text-2xl text-primary">
                        {uploadingFor === "__single" ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" /> : "+"}
                        <input type="file" accept="image/*" multiple className="sr-only" aria-label="Add photos" onChange={(e) => { void handlePhotos(e.target.files, "__single"); e.target.value = ""; }} />
                      </label>
                    )}
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <div className="text-[13px] font-bold">How many do you have?</div>
                  <div className="flex items-center gap-2">
                    <button type="button" aria-label="Fewer" onClick={() => setSingleQty(String(Math.max(0, (parseInt(singleQty, 10) || 0) - 1)))} className="h-[52px] w-[52px] rounded-xl border border-border text-2xl">−</button>
                    <input aria-label="Quantity in stock" inputMode="numeric" value={singleQty} onChange={(e) => setSingleQty(e.target.value.replace(/\D/g, "").slice(0, 5))} className="h-[52px] w-[90px] rounded-xl border border-border bg-background text-center text-xl font-extrabold" />
                    <button type="button" aria-label="More" onClick={() => setSingleQty(String((parseInt(singleQty, 10) || 0) + 1))} className="h-[52px] w-[52px] rounded-xl border border-border text-2xl">+</button>
                  </div>
                  <div className="text-xs text-muted-foreground">Goes down by itself when an order is paid.</div>
                </div>
              </>
            )}
            {storeType !== "food_beverages" && storeType !== "restaurant" && (
              <div className="border-t border-border pt-4">
                <ProductVideoField value={video} onChange={setVideo} testId="product-video" />
              </div>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="flex flex-col gap-4">
            {isBeauty && (
              <>
                <p className="text-xs text-muted-foreground">No body or clothing measurements for beauty products.</p>
                {step3BeautyFields.map((f) => (
                  <DynamicInput key={f.name} field={f} value={specific[f.name]} onChange={(v) => setSpecific((p) => ({ ...p, [f.name]: v }))} />
                ))}
              </>
            )}

            {!isBeauty && measureMode.mode === "none" && (
              <div className="rounded-2xl border border-border bg-muted/30 p-5 text-sm leading-relaxed">
                <strong className="block text-base">Nothing to measure</strong>
                {category?.name ? `${category.name} don't need a size chart.` : "This item doesn't need a size chart."} Press Publish to put it in your store.
              </div>
            )}

            {guide && guideId && (
              <>
                <div className="flex flex-col gap-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[13px] font-bold">{guide.kind ? guide.label : "Type of clothing"}</span>
                    {category?.name && <span className="text-xs text-muted-foreground">Set from category: {category.name}</span>}
                  </div>
                  {/* Clothing can switch picture (e.g. short vs long sleeve); shoes, bags
                      and hijabs are fixed by their category. Selected type shown first. */}
                  {!guide.kind && <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
                    {[guideId, ...GARMENT_GUIDE_CHOICES.filter((g) => g !== guideId && !MEASUREMENT_GUIDES[g].kind)].map((g) => (
                      <button key={g} type="button" aria-pressed={g === guideId} onClick={() => setGuideOverride(g)}
                        className={`h-9 shrink-0 rounded-full px-3 text-[13px] font-semibold ${g === guideId ? "bg-primary text-primary-foreground" : "border border-border bg-background"}`}>
                        {MEASUREMENT_GUIDES[g].label}
                      </button>
                    ))}
                  </div>}
                </div>

                <div className="flex gap-3.5 rounded-2xl border border-border bg-white p-3 text-[#4A4640]">
                  <img src={measurementPicture(guideId)} alt={`${guide.label} measuring guide`} className="h-[170px] w-[130px] shrink-0 object-contain" />
                  <div className="flex min-w-0 flex-col gap-2 text-xs leading-snug">
                    <strong className="text-[13px] text-[#161616]">How to measure</strong>
                    {guide.howTo.map((h) => <span key={h}>{h}</span>)}
                    <div className="mt-auto grid grid-cols-2 gap-1">
                      {(["cm", "in"] as const).map((u) => (
                        <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)}
                          className={`h-9 rounded-lg text-sm font-bold ${unit === u ? "bg-[#161616] text-white" : "border border-[#D9D6D0] bg-white text-[#161616]"}`}>{u === "cm" ? "cm" : "inches"}</button>
                      ))}
                    </div>
                  </div>
                </div>

                {isShoes ? (
                  <div className="flex flex-col gap-2">
                    <div className="text-[13px] font-bold">Size chart</div>
                    <div className="overflow-x-auto rounded-xl border border-border p-2.5">
                      <div className="grid grid-cols-4 items-center gap-2">
                        {["EU", "UK", "US", `1 Foot ${unit}`].map((h) => <span key={h} className="text-center text-[11px] font-bold text-muted-foreground">{h}</span>)}
                        {sizeLabels.map((sz) => {
                          const r = shoeRow(sz);
                          const set = (k: "uk" | "us" | "footLength", v: string) => setShoeChart((p) => ({ ...p, [sz]: { ...shoeRow(sz), ...(p[sz] || {}), [k]: v.replace(/[^0-9.]/g, "") } }));
                          return (
                            <div key={sz} className="contents">
                              <span className="grid h-11 place-items-center rounded-lg bg-muted font-extrabold">{sz}</span>
                              <input aria-label={`UK size for ${sz}`} inputMode="decimal" value={r.uk} onChange={(e) => set("uk", e.target.value)} className="h-11 min-w-0 rounded-lg border border-border bg-background text-center font-bold" />
                              <input aria-label={`US size for ${sz}`} inputMode="decimal" value={r.us} onChange={(e) => set("us", e.target.value)} placeholder="–" className="h-11 min-w-0 rounded-lg border border-border bg-background text-center font-bold" />
                              <input aria-label={`Foot length for ${sz}`} inputMode="decimal" value={r.footLength} onChange={(e) => set("footLength", e.target.value)} className="h-11 min-w-0 rounded-lg border border-border bg-background text-center font-bold" />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <div className="text-xs text-muted-foreground">Sizes come from step 2. UK and foot length are pre-filled from the standard chart; change them if your brand differs.</div>
                    <div className="mt-2 text-[13px] font-bold">How do they fit?</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([["small", "Runs small"], ["true", "True to size"], ["large", "Runs large"]] as const).map(([k, l]) => (
                        <button key={k} type="button" aria-pressed={shoeFit === k} onClick={() => setShoeFit(k)}
                          className={`h-11 rounded-xl text-[13px] font-semibold ${shoeFit === k ? "bg-primary text-primary-foreground" : "border border-border bg-background"}`}>{l}</button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    {!oneSizeGuide && measureSizes.length > 1 && (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-baseline justify-between">
                          <span className="text-[13px] font-bold">Size</span>
                          {measureSizes.indexOf(currentMeasureSize) > 0 && (
                            <button type="button" onClick={copyFromPrevious} className="h-8 text-xs font-bold text-primary">
                              Copy from {measureSizes[measureSizes.indexOf(currentMeasureSize) - 1]}
                            </button>
                          )}
                        </div>
                        <div className="flex gap-1.5 overflow-x-auto rounded-xl bg-muted p-1 [scrollbar-width:none]">
                          {measureSizes.map((sz) => {
                            const done = guide.fields.every((f) => String(measures[sz]?.[f.key] || "").trim());
                            const on = sz === currentMeasureSize;
                            return (
                              <button key={sz} type="button" aria-pressed={on} onClick={() => setActiveSize(sz)}
                                className={`h-10 min-w-[56px] flex-1 rounded-lg px-2 text-sm ${on ? "bg-background font-extrabold shadow" : "font-semibold"}`}>
                                {sz}{done ? " ✓" : ""}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2.5">
                      {guide.fields.map((f, i) => (
                        <div key={f.key} className="flex min-w-0 flex-col gap-1">
                          <label htmlFor={`m-${f.key}`} className="flex items-center gap-1.5 text-xs font-semibold">
                            <span className="grid h-[18px] w-[18px] place-items-center rounded-full bg-foreground text-[10px] text-background">{i + 1}</span>{f.label}{f.optional ? <span className="font-normal text-muted-foreground"> (optional)</span> : null}
                          </label>
                          <div className="flex h-12 items-center rounded-xl border border-border bg-background px-3 focus-within:border-primary">
                            <input id={`m-${f.key}`} inputMode="decimal" value={measures[currentMeasureSize]?.[f.key] || ""}
                              onChange={(e) => setMeasure(currentMeasureSize, f.key, e.target.value)}
                              className="min-w-0 flex-1 bg-transparent text-[15px] font-bold outline-none" />
                            <span className="text-xs text-muted-foreground">{unit}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                    {!oneSizeGuide && (
                      <div className="flex flex-col gap-3 rounded-xl border border-border p-3">
                        <div className="flex items-center gap-3">
                          <img src={measurementPicture(bodyGuideId)} alt="" className="h-[72px] w-[40px] rounded bg-white object-contain" />
                          <div className="flex-1">
                            <div className="text-sm font-semibold">Also add body sizes</div>
                            <div className="mt-0.5 text-xs text-muted-foreground">Optional: the body each size fits</div>
                          </div>
                          <Toggle on={withBody} onChange={setWithBody} label="Also add body sizes" />
                        </div>
                        {withBody && (
                          <div className="grid grid-cols-2 gap-2.5">
                            {BODY_GUIDES[bodyGuideId].fields.map((f, i) => (
                              <div key={f.key} className="flex min-w-0 flex-col gap-1">
                                <label htmlFor={`b-${f.key}`} className="text-xs font-semibold">{i + 1}. {f.label}{measureSizes.length > 1 ? ` (${currentMeasureSize})` : ""}</label>
                                <div className="flex h-11 items-center rounded-xl border border-border bg-background px-3">
                                  <input id={`b-${f.key}`} inputMode="decimal" value={bodyMeasures[currentMeasureSize]?.[f.key] || ""}
                                    onChange={(e) => setMeasure(currentMeasureSize, f.key, e.target.value, true)} className="min-w-0 flex-1 bg-transparent font-bold outline-none" />
                                  <span className="text-xs text-muted-foreground">{unit}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <footer className="border-t border-border px-5 pb-[max(14px,env(safe-area-inset-bottom,0px))] pt-3">
        {error && <p role="alert" className="mb-2.5 rounded-lg bg-destructive/10 px-3 py-2 text-[13px] font-medium text-destructive">{error}</p>}
        <div className="flex gap-2.5">
          {step > 1 && (
            <button type="button" onClick={() => setStep(step - 1)} disabled={saving} className="h-[50px] rounded-xl border border-border px-4 font-bold">← Back</button>
          )}
          <button type="button" onClick={next} disabled={saving || !!uploadingFor}
            className="h-[50px] flex-1 rounded-xl bg-primary text-[15px] font-extrabold text-primary-foreground disabled:opacity-60">
            {saving ? (isEdit ? "Saving…" : "Publishing…") : uploadingFor ? "Uploading photo…" : step === 1 ? (isBeauty ? "Next: Prices & shades →" : "Next: Prices & colours →") : step === 2 ? (isBeauty ? "Next: Size & facts →" : isShoes ? "Next: Shoe sizes →" : measureMode.mode === "none" ? "Next →" : "Next: Measurements →") : isEdit ? "Save changes" : "Publish product"}
          </button>
        </div>
      </footer>
    </div>,
    document.body,
  );
}
