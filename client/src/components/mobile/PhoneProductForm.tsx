/**
 * Add / edit product on phones (approved design, 6 Dec 2026). Same rules as
 * desktop: 3 photos (up to 8) are required, a video is optional; admins pick the seller.
 */
import ProductVideoField from "@/components/ProductVideoField";
import MediaRotationButton from "@/components/MediaRotationButton";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MobileSellerShell, Pills, PrimaryButton, SectionLabel, Ico, MI, sellerPalette } from "@/components/mobile/MobileSellerShell";
import { FormRow, PlainInput, TextArea, SmallButton, PhoneSearch, ListRow, Initial, Sheet } from "@/components/mobile/AdminPhone";
import type { DetectedImageColor } from "@/lib/imageColorDetection";
import { DetectedColorInventory } from "@/components/DetectedColorInventory";
import type { DetectedColorGroup } from "@/lib/productColorInventory";
import type { DynamicField } from "@shared/storeTypes";

async function uploadTo(endpoint: string, file: File): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(endpoint, { method: "POST", body: fd, credentials: "include" });
  if (!res.ok) throw new Error("Upload failed");
  const j = await res.json();
  if (!j?.url) throw new Error("Upload failed");
  return j.url;
}

export function PhoneProductForm({ title, form, images, setImages, video, setVideo, sellers, saving, saveLabel, onSubmit, onCancel, showDiscount = true, onBulkImageUpload, uploadingImageStatus, imageColorSuggestions, imageColorNames, colorStockByName, onImageColorChange, onColorStockChange, colorGroups, totalColorStock, storeSpecificFields = [] }: {
  title: string;
  form: any;
  images: string[];
  setImages: (v: string[]) => void;
  video: string;
  setVideo: (v: string) => void;
  /** Only for Add (admin picks the seller). */
  sellers?: { id: string; name?: string; storeName?: string; email?: string }[];
  saving: boolean;
  saveLabel: string;
  onSubmit: () => void;
  onCancel: () => void;
  showDiscount?: boolean;
  onBulkImageUpload?: (files: File[]) => Promise<void>;
  uploadingImageStatus?: string;
  imageColorSuggestions?: Record<string, DetectedImageColor | null>;
  imageColorNames: Record<string, string>;
  colorStockByName: Record<string, string>;
  onImageColorChange: (image: string, value: string) => void;
  onColorStockChange: (colorKey: string, value: string) => void;
  colorGroups: DetectedColorGroup[];
  totalColorStock: number;
  storeSpecificFields?: DynamicField[];
}) {
  const p = sellerPalette();
  const w = form.watch;
  const errors = form.formState.errors || {};
  const err = (k: string) => (errors as any)?.[k]?.message as string | undefined;
  const setV = (k: string, v: any) => form.setValue(k, v, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
  const [busy, setBusy] = useState<"" | "image" | "video">("");
  const [upErr, setUpErr] = useState("");
  const [pickSeller, setPickSeller] = useState(false);
  const [sq, setSq] = useState("");
  const { data: categories = [] } = useQuery<{ id: string; name: string }[]>({ queryKey: ["/api/categories", "active"] });
  const seller = sellers?.find((s) => s.id === w("sellerId"));
  const shownSellers = (sellers || []).filter((s) => !sq || `${s.name || ""} ${s.storeName || ""} ${s.email || ""}`.toLowerCase().includes(sq.toLowerCase())).slice(0, 40);
  const up = async (kind: "image" | "video", file?: File | null) => {
    if (!file) return;
    setBusy(kind); setUpErr("");
    try {
      const url = await uploadTo(kind === "image" ? "/api/upload/image" : "/api/upload/video", file);
      if (kind === "image") setImages([...images, url].slice(0, 8)); else setVideo(url);
    } catch { setUpErr("Upload failed. Try again."); } finally { setBusy(""); }
  };
  return (
    <MobileSellerShell title={title} testId="m-admin-product-form" back={onCancel}>
      <SectionLabel>Photos · {images.length} (3 needed, up to 8)</SectionLabel>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, padding: "0 24px" }}>
        {images.map((u, i) => (
          <div key={u + i} style={{ position: "relative", width: 76, height: 76 }}>
            <img src={u} alt="" style={{ width: 76, height: 76, borderRadius: 12, objectFit: "cover", border: `1px solid ${p.line}` }} />
            <button type="button" aria-label="Remove photo" onClick={() => setImages(images.filter((_, j) => j !== i))}
              style={{ position: "absolute", top: -6, right: -6, width: 22, height: 22, borderRadius: 11, border: "none", background: "#B3261E", color: "#fff", fontSize: 13, cursor: "pointer" }}>×</button>
            <div style={{ position: "absolute", bottom: 3, right: 3 }}>
              <MediaRotationButton
                value={u}
                compact
                onChange={(rotated) => setImages(images.map((image, index) => index === i ? rotated : image))}
              />
            </div>
            {imageColorSuggestions && Object.prototype.hasOwnProperty.call(imageColorSuggestions, u) && (
              <div title="Approximate color suggestion" style={{ display: "flex", alignItems: "center", gap: 4, paddingTop: 3, fontSize: 10, color: p.soft }}>
                <span style={{ width: 9, height: 9, flex: "0 0 auto", borderRadius: "50%", border: `1px solid ${p.line}`, background: imageColorSuggestions[u]?.hex || "transparent" }} />
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{imageColorSuggestions[u]?.name || "Color not detected"}</span>
              </div>
            )}
          </div>
        ))}
        {images.length < 8 && (
          <label style={{ width: 76, height: 76, borderRadius: 12, border: `1px dashed ${p.line}`, display: "grid", placeItems: "center", cursor: "pointer" }}>
            {busy === "image" || uploadingImageStatus ? <span style={{ fontSize: 11, color: p.soft }}>Uploading</span> : <Ico d={MI.image} color={p.faint} />}
            <input
              type="file"
              accept="image/*"
              multiple={Boolean(onBulkImageUpload)}
              aria-label={onBulkImageUpload ? "Upload multiple product photos" : "Upload a product photo"}
              style={{ display: "none" }}
              disabled={!!busy || Boolean(uploadingImageStatus)}
              onChange={(e) => {
                const files = Array.from(e.target.files || []);
                if (onBulkImageUpload) {
                  if (files.length) void onBulkImageUpload(files);
                } else if (files[0]) {
                  void up("image", files[0]);
                }
                e.target.value = "";
              }}
            />
          </label>
        )}
      </div>
      <div style={{ padding: "6px 24px 0", fontSize: 12.5, color: images.length < 3 ? "#B25E00" : p.faint }}>{images.length < 3 ? `Add ${3 - images.length} more photo${3 - images.length === 1 ? "" : "s"}. Three are needed.` : images.length < 8 ? "Enough photos. You can add more if you like." : "That's the most photos (8)."}</div>
      {onBulkImageUpload && <div style={{ padding: "6px 24px 0", fontSize: 12, color: p.faint }}>Select multiple photos at once. Color suggestions are approximate; review the colors and set stock per color.{uploadingImageStatus ? ` ${uploadingImageStatus}` : ""}</div>}
      <div style={{ padding: "16px 24px 0" }}>
        <DetectedColorInventory
          images={images}
          suggestions={imageColorSuggestions || {}}
          colorNames={imageColorNames}
          stockByColor={colorStockByName}
          onColorChange={onImageColorChange}
          onStockChange={onColorStockChange}
        />
      </div>
      <div style={{ padding: "18px 24px 0" }}>
        <ProductVideoField value={video} onChange={setVideo} testId="m-product-video" />
      </div>
      {upErr && <div style={{ padding: "6px 24px 0", fontSize: 12.5, color: "#B3261E" }}>{upErr}</div>}

      {sellers && (<>
        <SectionLabel>Seller</SectionLabel>
        <div style={{ padding: "0 24px" }}>
          <ListRow last title={seller ? seller.storeName || seller.name || "Seller" : "Choose the seller"} sub={seller?.email} onClick={() => setPickSeller(true)} right={<span style={{ color: p.faint }}>›</span>} />
        </div>
      </>)}
      {storeSpecificFields.length > 0 && (
        <>
          <SectionLabel>Product details</SectionLabel>
          {storeSpecificFields.map((field) => {
            const dynamicFields = w("dynamicFields") || {};
            const values = dynamicFields.storeSpecific || {};
            const update = (value: any) => setV("dynamicFields", {
              ...dynamicFields,
              storeSpecific: { ...values, [field.name]: value },
            });
            const value = values[field.name] ?? (field.type === "multiselect" ? [] : "");
            const fieldError = (errors as any)?.dynamicFields?.storeSpecific?.[field.name]?.message as string | undefined;
            if (field.type === "select" && field.options) {
              return (
                <FormRow key={field.name} label={`${field.label}${field.required ? " *" : ""}`} error={fieldError}>
                  <select value={value} onChange={(event) => update(event.target.value)} className="h-12 w-full rounded-xl border border-border bg-background px-3 text-[15px] text-foreground">
                    <option value="">Select</option>
                    {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </FormRow>
              );
            }
            if (field.type === "multiselect" && field.options) {
              const selected: string[] = Array.isArray(value) ? value : [];
              return (
                <FormRow key={field.name} label={`${field.label}${field.required ? " *" : ""}`} error={fieldError}>
                  <div className="flex flex-wrap gap-2">
                    {field.options.map((option) => {
                      const active = selected.includes(option);
                      return (
                        <button key={option} type="button" aria-pressed={active}
                          onClick={() => update(active ? selected.filter((item) => item !== option) : [...selected, option])}
                          className={`rounded-full border px-3 py-2 text-sm ${active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground"}`}>
                          {option}
                        </button>
                      );
                    })}
                  </div>
                </FormRow>
              );
            }
            if (field.type === "textarea") {
              return <FormRow key={field.name} label={`${field.label}${field.required ? " *" : ""}`} error={fieldError}><TextArea value={String(value)} onChange={update} rows={3} /></FormRow>;
            }
            return (
              <FormRow key={field.name} label={`${field.label}${field.required ? " *" : ""}`} error={fieldError}>
                <PlainInput type={field.type === "number" || field.type === "date" ? field.type : "text"} value={String(value)} onChange={update} placeholder={field.placeholder} />
              </FormRow>
            );
          })}
        </>
      )}
      <FormRow label="Product name" error={err("name")}><PlainInput value={w("name") || ""} onChange={(v) => setV("name", v)} testId="m-product-name" /></FormRow>
      <FormRow label="Description" error={err("description")}><TextArea value={w("description") || ""} onChange={(v) => setV("description", v)} rows={4} /></FormRow>
      {categories.length > 0 && (<>
        <div style={{ padding: "14px 24px 6px", fontSize: 13, fontWeight: 600, color: p.soft }}>Category</div>
        <Pills items={categories.map((c) => ({ value: c.id, label: c.name }))} value={w("categoryId") || ""} onChange={(v) => setV("categoryId", v)} />
      </>)}
      <SectionLabel>Price and stock</SectionLabel>
      <FormRow label="Selling price (GH₵)" error={err("price")}><PlainInput type="text" value={w("price") || ""} onChange={(v) => setV("price", v.replace(/[^\d.]/g, ""))} placeholder="0.00" /></FormRow>
      {showDiscount && (
        <FormRow label="Discount (%)" error={err("discount")} hint="Applied to the selling price; buyers see the original price crossed out.">
          <PlainInput type="tel" value={String(w("discount") ?? 0)} onChange={(v) => setV("discount", Math.min(99, Number(v.replace(/\D/g, "").slice(0, 2)) || 0))} />
        </FormRow>
      )}
      <FormRow label="Was price / seller cost (GH₵)" hint="Shown to buyers crossed out when higher than the sale price."><PlainInput type="text" value={w("costPrice") || ""} onChange={(v) => setV("costPrice", v.replace(/[^\d.]/g, ""))} placeholder="0.00" /></FormRow>
      {colorGroups.length > 0
        ? <FormRow label="Total stock across colors"><div className="flex h-12 items-center rounded-xl border border-border px-3 text-[15px]">{totalColorStock}</div></FormRow>
        : <FormRow label="In stock" error={err("stock")}><PlainInput type="tel" value={String(w("stock") ?? 0)} onChange={(v) => setV("stock", Number(v.replace(/\D/g, "")) || 0)} /></FormRow>}
      {"deliveryDuration" in (form.getValues() || {}) && (
        <FormRow label="Delivery duration *" hint="Enter the exact duration shown to buyers." error={err("deliveryDuration")}><PlainInput value={w("deliveryDuration") || ""} onChange={(v) => setV("deliveryDuration", v)} /></FormRow>
      )}
      <div style={{ padding: "20px 24px 0", display: "flex", flexDirection: "column", gap: 10 }}>
        <PrimaryButton testId="m-product-save" disabled={saving || !!busy || Boolean(uploadingImageStatus)} onClick={onSubmit}>{saving ? "Saving…" : saveLabel}</PrimaryButton>
        {Object.keys(errors).length > 0 && <div style={{ textAlign: "center", fontSize: 13, color: "#B3261E" }}>Check the fields marked in red.</div>}
        <SmallButton onClick={onCancel}>Cancel</SmallButton>
      </div>
      {sellers && (
        <Sheet open={pickSeller} onClose={() => setPickSeller(false)} title="Choose the seller">
          <div style={{ margin: "0 -24px" }}><PhoneSearch value={sq} onChange={setSq} placeholder="Search sellers" /></div>
          {shownSellers.map((s, i) => (
            <ListRow key={s.id} last={i === shownSellers.length - 1} onClick={() => { setV("sellerId", s.id); setPickSeller(false); }}
              lead={<Initial name={s.storeName || s.name} />} title={s.storeName || s.name || "Seller"} sub={s.storeName ? s.name : s.email} />
          ))}
        </Sheet>
      )}
    </MobileSellerShell>
  );
}
