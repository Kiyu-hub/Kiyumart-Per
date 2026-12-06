/**
 * Edit banner on phones (approved design, 6 Dec 2026). Shared by Home banners
 * and Banners: live preview drawn exactly as buyers see it, words, picture,
 * where the button goes (pick a product or type a link), on/off.
 */
import { useMemo, useState, type ReactNode } from "react";
import { MobileSellerShell, PrimaryButton, SectionLabel, sellerPalette } from "@/components/mobile/MobileSellerShell";
import { FormRow, PlainInput, PictureField, SwitchRow, PhoneSearch, ListRow, Thumb, Initial, Sheet, SmallButton, ghs } from "@/components/mobile/AdminPhone";
import { PhoneBannerSlide } from "@/components/mobile/PhoneBannerSlide";

export interface BannerDraft {
  title: string;
  subtitle: string;
  image: string;
  ctaText: string;
  ctaLink: string;
  isActive: boolean;
  displayOrder?: number;
}

export function PhoneBannerEdit({ title, draft, onChange, onSave, onDelete, onClose, saving, products = [], extra, testId = "m-banner-edit" }: {
  title: string;
  draft: BannerDraft;
  onChange: (d: BannerDraft) => void;
  onSave: () => void;
  onDelete?: () => void;
  /** Back arrow: close the editor. */
  onClose?: () => void;
  saving: boolean;
  products?: { id: string; name: string; images?: string[]; price?: string }[];
  /** Extra rows (e.g. placement, collection, dates). */
  extra?: ReactNode;
  testId?: string;
}) {
  const p = sellerPalette();
  const [pick, setPick] = useState(false);
  const [q, setQ] = useState("");
  const set = (patch: Partial<BannerDraft>) => onChange({ ...draft, ...patch });
  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    return products.filter((x) => !s || x.name.toLowerCase().includes(s)).slice(0, 40);
  }, [products, q]);
  const linkLabel = (() => {
    const m = draft.ctaLink.match(/^\/product\/(.+)$/);
    if (m) return products.find((x) => x.id === m[1])?.name || "A product";
    return draft.ctaLink || "Nowhere yet";
  })();
  return (
    <MobileSellerShell title={title} testId={testId} back={onClose}>
      <div style={{ padding: "4px 24px 0" }}>
        <div style={{ fontSize: 12.5, color: p.faint, marginBottom: 6 }}>Preview · how buyers see it</div>
        <div style={{ height: 190, borderRadius: 18, overflow: "hidden", background: p.chip }}>
          <PhoneBannerSlide slide={{ id: "edit", image: draft.image || null, title: draft.title, subtitle: draft.subtitle || null, ctaText: draft.ctaText || null, ctaLink: draft.ctaLink || "#", bannerConfig: null }} />
        </div>
      </div>
      <FormRow label="Title"><PlainInput value={draft.title} onChange={(v) => set({ title: v })} placeholder="e.g. New season styles" testId="m-banner-title" /></FormRow>
      <FormRow label="Short line"><PlainInput value={draft.subtitle} onChange={(v) => set({ subtitle: v })} placeholder="e.g. Fresh looks from local shops" /></FormRow>
      <FormRow label="Button"><PlainInput value={draft.ctaText} onChange={(v) => set({ ctaText: v })} placeholder="e.g. Shop now" /></FormRow>
      <FormRow label="Picture" hint="Wide pictures look best."><PictureField value={draft.image} onChange={(v) => set({ image: v })} /></FormRow>
      <SectionLabel>Button opens</SectionLabel>
      <div style={{ padding: "0 24px" }}>
        <ListRow title={linkLabel} sub="Tap to choose a product" onClick={() => setPick(true)} right={<span style={{ color: p.faint }}>›</span>} />
      </div>
      <FormRow label="Or type a link" hint="For example /products or /sellers/…"><PlainInput value={draft.ctaLink} onChange={(v) => set({ ctaLink: v })} placeholder="/products" /></FormRow>
      {extra}
      <div style={{ padding: "6px 24px 0" }}>
        <SwitchRow title="Show on the site" on={draft.isActive} onChange={(v) => set({ isActive: v })} last={draft.displayOrder === undefined} />
        {draft.displayOrder !== undefined && (
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 0" }}>
            <span style={{ flex: 1, fontSize: 15 }}>Order</span>
            <SmallButton onClick={() => set({ displayOrder: Math.max(0, (draft.displayOrder || 0) - 1) })}>Earlier</SmallButton>
            <span style={{ minWidth: 24, textAlign: "center", fontWeight: 700 }}>{(draft.displayOrder || 0) + 1}</span>
            <SmallButton onClick={() => set({ displayOrder: (draft.displayOrder || 0) + 1 })}>Later</SmallButton>
          </div>
        )}
      </div>
      <div style={{ padding: "18px 24px 0", display: "flex", flexDirection: "column", gap: 10 }}>
        <PrimaryButton testId="m-banner-save" disabled={saving || !draft.title || !draft.image} onClick={onSave}>{saving ? "Saving…" : "Save banner"}</PrimaryButton>
        {(!draft.title || !draft.image) && <div style={{ textAlign: "center", fontSize: 13, color: p.soft }}>Add a title and a picture first.</div>}
        {onDelete && <SmallButton tone="danger" onClick={onDelete}>Delete banner</SmallButton>}
      </div>
      <Sheet open={pick} onClose={() => setPick(false)} title="Choose a product">
        <div style={{ margin: "0 -24px" }}><PhoneSearch value={q} onChange={setQ} placeholder="Search products" /></div>
        {found.map((x, i) => (
          <ListRow key={x.id} last={i === found.length - 1} onClick={() => { set({ ctaLink: `/product/${x.id}` }); setPick(false); }}
            lead={x.images?.[0] ? <Thumb src={x.images[0]} size={42} /> : <Initial name={x.name} />} title={x.name} sub={x.price ? ghs(x.price) : undefined} />
        ))}
      </Sheet>
    </MobileSellerShell>
  );
}
