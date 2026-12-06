/**
 * Add / edit product on phones (approved design, 6 Dec 2026). Same rules as
 * desktop: 5 photos and a video are required; admins pick the seller.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MobileSellerShell, Pills, PrimaryButton, SectionLabel, Ico, MI, sellerPalette } from "@/components/mobile/MobileSellerShell";
import { FormRow, PlainInput, TextArea, SmallButton, PhoneSearch, ListRow, Initial, Sheet } from "@/components/mobile/AdminPhone";

async function uploadTo(endpoint: string, file: File): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(endpoint, { method: "POST", body: fd, credentials: "include" });
  if (!res.ok) throw new Error("Upload failed");
  const j = await res.json();
  if (!j?.url) throw new Error("Upload failed");
  return j.url;
}

export function PhoneProductForm({ title, form, images, setImages, video, setVideo, sellers, saving, saveLabel, onSubmit, onCancel }: {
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
      if (kind === "image") setImages([...images, url].slice(0, 5)); else setVideo(url);
    } catch { setUpErr("Upload failed. Try again."); } finally { setBusy(""); }
  };
  return (
    <MobileSellerShell title={title} testId="m-admin-product-form" back={onCancel}>
      <SectionLabel>Photos · {images.length} of 5</SectionLabel>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, padding: "0 24px" }}>
        {images.map((u, i) => (
          <div key={u + i} style={{ position: "relative", width: 76, height: 76 }}>
            <img src={u} alt="" style={{ width: 76, height: 76, borderRadius: 12, objectFit: "cover", border: `1px solid ${p.line}` }} />
            <button type="button" aria-label="Remove photo" onClick={() => setImages(images.filter((_, j) => j !== i))}
              style={{ position: "absolute", top: -6, right: -6, width: 22, height: 22, borderRadius: 11, border: "none", background: "#B3261E", color: "#fff", fontSize: 13, cursor: "pointer" }}>×</button>
          </div>
        ))}
        {images.length < 5 && (
          <label style={{ width: 76, height: 76, borderRadius: 12, border: `1px dashed ${p.line}`, display: "grid", placeItems: "center", cursor: "pointer" }}>
            {busy === "image" ? <span style={{ fontSize: 11, color: p.soft }}>Uploading</span> : <Ico d={MI.image} color={p.faint} />}
            <input type="file" accept="image/*" style={{ display: "none" }} disabled={!!busy} onChange={(e) => void up("image", e.target.files?.[0])} />
          </label>
        )}
      </div>
      <div style={{ padding: "6px 24px 0", fontSize: 12.5, color: images.length < 5 ? "#B25E00" : p.faint }}>{images.length < 5 ? `Add ${5 - images.length} more photo${5 - images.length === 1 ? "" : "s"}. Five are needed.` : "All five photos added."}</div>
      <FormRow label="Video" hint={video ? "Video added." : "A short video is needed."}>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <label style={{ flex: 1, height: 44, borderRadius: 22, border: `1px solid ${p.line}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14.5, fontWeight: 600, cursor: "pointer" }}>
            {busy === "video" ? "Uploading…" : video ? "Change video" : "Upload video"}
            <input type="file" accept="video/*" style={{ display: "none" }} disabled={!!busy} onChange={(e) => void up("video", e.target.files?.[0])} />
          </label>
          {video && <SmallButton tone="danger" onClick={() => setVideo("")}>Remove</SmallButton>}
        </div>
      </FormRow>
      {upErr && <div style={{ padding: "6px 24px 0", fontSize: 12.5, color: "#B3261E" }}>{upErr}</div>}

      {sellers && (<>
        <SectionLabel>Seller</SectionLabel>
        <div style={{ padding: "0 24px" }}>
          <ListRow last title={seller ? seller.storeName || seller.name || "Seller" : "Choose the seller"} sub={seller?.email} onClick={() => setPickSeller(true)} right={<span style={{ color: p.faint }}>›</span>} />
        </div>
      </>)}
      <FormRow label="Product name" error={err("name")}><PlainInput value={w("name") || ""} onChange={(v) => setV("name", v)} testId="m-product-name" /></FormRow>
      <FormRow label="Description" error={err("description")}><TextArea value={w("description") || ""} onChange={(v) => setV("description", v)} rows={4} /></FormRow>
      {categories.length > 0 && (<>
        <div style={{ padding: "14px 24px 6px", fontSize: 13, fontWeight: 600, color: p.soft }}>Category</div>
        <Pills items={categories.map((c) => ({ value: c.id, label: c.name }))} value={w("categoryId") || ""} onChange={(v) => setV("categoryId", v)} />
      </>)}
      <SectionLabel>Price and stock</SectionLabel>
      <FormRow label="Selling price (GH₵)" error={err("price")}><PlainInput type="text" value={w("price") || ""} onChange={(v) => setV("price", v.replace(/[^\d.]/g, ""))} placeholder="0.00" /></FormRow>
      <FormRow label="Cost price (GH₵)" hint="Only you see this."><PlainInput type="text" value={w("costPrice") || ""} onChange={(v) => setV("costPrice", v.replace(/[^\d.]/g, ""))} placeholder="0.00" /></FormRow>
      <FormRow label="In stock" error={err("stock")}><PlainInput type="tel" value={String(w("stock") ?? 0)} onChange={(v) => setV("stock", Number(v.replace(/\D/g, "")) || 0)} /></FormRow>
      {"deliveryDuration" in (form.getValues() || {}) && (
        <FormRow label="Delivery time" hint="e.g. 1 to 3 days"><PlainInput value={w("deliveryDuration") || ""} onChange={(v) => setV("deliveryDuration", v)} /></FormRow>
      )}
      <div style={{ padding: "20px 24px 0", display: "flex", flexDirection: "column", gap: 10 }}>
        <PrimaryButton testId="m-product-save" disabled={saving || !!busy} onClick={onSubmit}>{saving ? "Saving…" : saveLabel}</PrimaryButton>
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
