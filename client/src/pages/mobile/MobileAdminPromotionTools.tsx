/**
 * Phone tools for Promotions (super admin / admin), built the Haraka way:
 * one clear form, a live preview drawn exactly like the buyer's home page,
 * colour swatches instead of codes, and a button-target picker.
 *
 *  - PhonePromotionCreate  Make a KiyuMart promotion (shop or products)
 *  - PhonePriceList        What sellers pay (add / edit / switch off / remove)
 *  - PhoneBannerDesigner   Design how a top-banner promotion looks
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchSameOriginJson } from "@/lib/queryClient";
import { Pills, PrimaryButton, Spinner, Ico, MI, MTEAL, sellerPalette, SectionLabel } from "@/components/mobile/MobileSellerShell";
import { PhoneSearch, ListRow, Thumb, Initial, Switch, SmallButton, Sheet, TextInput, ghs } from "@/components/mobile/AdminPhone";
import { PhoneBannerSlide, type PhoneSlide } from "@/components/mobile/PhoneBannerSlide";
import { GRADIENT_PRESETS, SOLID_PRESETS, type BannerConfig } from "@/components/BannerEditor";
import MediaRotationButton from "@/components/MediaRotationButton";

type Kind = "store" | "product";
type Placement = "banner" | "homepage";
type Unit = "hour" | "day" | "week" | "month";

const DURATIONS: { label: string; hours: number }[] = [
  { label: "1 day", hours: 24 }, { label: "3 days", hours: 72 }, { label: "1 week", hours: 168 },
  { label: "2 weeks", hours: 336 }, { label: "1 month", hours: 720 },
];

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const p = sellerPalette();
  return (
    <div style={{ padding: "14px 24px 0" }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: p.soft, marginBottom: 6 }}>{label}</div>
      {children}
      {hint && <div style={{ fontSize: 12.5, color: p.faint, marginTop: 6, lineHeight: 1.45 }}>{hint}</div>}
    </div>
  );
}

function Input({ value, onChange, placeholder, type = "text", testId }: { value: string; onChange: (v: string) => void; placeholder?: string; type?: string; testId?: string }) {
  const p = sellerPalette();
  return (
    <input value={value} type={type} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} data-testid={testId}
      style={{ width: "100%", boxSizing: "border-box", height: 48, borderRadius: 12, border: `1px solid ${p.line}`, background: "transparent", color: p.ink, padding: "0 14px", fontSize: 16, fontFamily: "inherit", outline: "none" }} />
  );
}

function Swatches({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const all = [...GRADIENT_PRESETS.slice(0, 10).map((g) => g.value), ...SOLID_PRESETS.slice(0, 6).map((c) => c.value)];
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
      {all.map((bg) => (
        <button key={bg} type="button" aria-label="Background colour" onClick={() => onChange(bg)}
          style={{ width: 40, height: 40, borderRadius: 20, background: bg, border: value === bg ? `3px solid ${MTEAL}` : "3px solid transparent", boxShadow: "0 0 0 1px rgba(0,0,0,.1)", cursor: "pointer" }} />
      ))}
    </div>
  );
}

function BannerPreview({ slide }: { slide: PhoneSlide }) {
  const p = sellerPalette();
  return (
    <div style={{ padding: "8px 24px 0" }}>
      <div style={{ fontSize: 12.5, color: p.faint, marginBottom: 6 }}>Preview · how buyers see it on the home page</div>
      <div style={{ height: 200, borderRadius: 18, overflow: "hidden", position: "relative", background: p.chip }} data-testid="m-promo-preview">
        <PhoneBannerSlide slide={slide} />
      </div>
    </div>
  );
}

function FeaturedPreview({ title, sub, image }: { title: string; sub: string; image: string | null }) {
  const p = sellerPalette();
  return (
    <div style={{ padding: "8px 24px 0" }}>
      <div style={{ fontSize: 12.5, color: p.faint, marginBottom: 6 }}>Preview · the Sponsored row on the home page</div>
      <div style={{ width: 220 }} data-testid="m-promo-preview">
        <div style={{ width: 220, height: 124, borderRadius: 16, overflow: "hidden", background: p.chip }}>
          {image && <img src={image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
        </div>
        <div style={{ fontSize: 14, fontWeight: 600, marginTop: 8 }}>{title || "Title"}</div>
        <div style={{ fontSize: 12.5, color: p.soft, marginTop: 1 }}>{sub || "Visit the shop"}</div>
      </div>
    </div>
  );
}

/** Make a KiyuMart promotion: shop or products, where, how long, words, picture, preview. */
export function PhonePromotionCreate({ stores, sellers, creating, onUpload, onCreate }: {
  stores: any[]; sellers: any[]; creating: boolean;
  onUpload: (file: File) => Promise<string | null>;
  onCreate: (payload: any) => void;
}) {
  const p = sellerPalette();
  const [kind, setKind] = useState<Kind>("store");
  const [placement, setPlacement] = useState<Placement>("banner");
  const [storeQ, setStoreQ] = useState("");
  const [store, setStore] = useState<any | null>(null);
  const [seller, setSeller] = useState<any | null>(null);
  const [productQ, setProductQ] = useState("");
  const [picked, setPicked] = useState<any[]>([]);
  const [hours, setHours] = useState(168);
  const [title, setTitle] = useState("");
  const [line, setLine] = useState("");
  const [button, setButton] = useState("Shop now");
  const [image, setImage] = useState("");
  const [uploading, setUploading] = useState(false);
  const [bg, setBg] = useState<string>(GRADIENT_PRESETS[13]?.value || GRADIENT_PRESETS[0].value);
  const [useColour, setUseColour] = useState(true);
  const [displayType, setDisplayType] = useState<BannerConfig["displayType"]>("full-background");

  const { data: products = [], isFetching } = useQuery<any[]>({
    queryKey: ["/api/products", "promo-pick", seller?.id, productQ],
    enabled: kind === "product" && !!seller?.id,
    queryFn: () => fetchSameOriginJson<any>(`/api/products?sellerId=${encodeURIComponent(seller.id)}&q=${encodeURIComponent(productQ)}&isActive=true`)
      .then((d: any) => (Array.isArray(d) ? d : Array.isArray(d?.products) ? d.products : [])),
  });

  const storeList = useMemo(() => {
    const q = storeQ.trim().toLowerCase();
    return (stores || []).filter((s: any) => !q || String(s.name || "").toLowerCase().includes(q)).slice(0, 30);
  }, [stores, storeQ]);
  const sellerList = useMemo(() => {
    const q = storeQ.trim().toLowerCase();
    return (sellers || []).filter((s: any) => !q || `${s.name || ""} ${s.storeName || ""}`.toLowerCase().includes(q)).slice(0, 30);
  }, [sellers, storeQ]);

  const autoImage = kind === "store" ? (store?.banner || store?.logo || null) : (picked[0]?.images?.[0] || null);
  const shownImage = image || autoImage;
  const autoTitle = kind === "store" ? store?.name || "" : picked[0]?.name || "";
  const config: BannerConfig = {
    background: useColour
      ? { type: "gradient", value: bg }
      : { type: shownImage ? "image" : "gradient", value: shownImage || bg },
    title: { text: title || autoTitle, color: "#ffffff", size: "3xl" },
    subtitle: { text: line, color: "rgba(255,255,255,0.9)" },
    cta: { text: button || "Shop now", bgColor: "#ffffff", textColor: "#111111" },
    overlay: null, layout: "left", showSponsored: true, positions: null, displayType,
  };
  const slide: PhoneSlide = {
    id: "preview", image: shownImage, title: title || autoTitle, subtitle: line || null,
    ctaText: button || "Shop now", ctaLink: "#", bannerConfig: config, autoImage: !image,
  };
  const ready = kind === "store" ? !!store : picked.length > 0;

  const submit = () => {
    const now = new Date();
    const endAt = new Date(now.getTime() + hours * 3600_000);
    const payload: any = {
      type: kind, startAt: now.toISOString(), endAt: endAt.toISOString(),
      title: title || null, description: line || null, imageUrl: image || autoImage || null,
      ctaText: button || null,
      ctaUrl: kind === "store" ? `/sellers/${store?.primarySellerId || store?.sellerId || store?.id}` : `/product/${picked[0]?.id}`,
      displaySection: placement,
    };
    if (placement === "banner") payload.bannerConfig = config;
    if (kind === "store") payload.targetId = store.id; else payload.targetIds = picked.map((x) => x.id);
    onCreate(payload);
  };

  return (
    <div data-testid="m-promo-create">
      <div style={{ padding: "0 24px", fontSize: 14, color: p.soft, lineHeight: 1.45 }}>Show any shop or product on the home page. No payment needed.</div>
      <SectionLabel>1 · What to promote</SectionLabel>
      <Pills items={[{ value: "store", label: "A shop" }, { value: "product", label: "Products" }]} value={kind}
        onChange={(v) => { setKind(v as Kind); setStore(null); setSeller(null); setPicked([]); setStoreQ(""); }} />
      {kind === "store" ? (
        store ? (
          <div style={{ padding: "8px 24px 0" }}>
            <ListRow last lead={store.logo ? <Thumb src={store.logo} size={42} round /> : <Initial name={store.name} />} title={store.name} sub="Chosen shop"
              right={<SmallButton onClick={() => setStore(null)}>Change</SmallButton>} />
          </div>
        ) : (<>
          <PhoneSearch value={storeQ} onChange={setStoreQ} placeholder="Search shops" />
          <div style={{ padding: "0 24px", maxHeight: 300, overflowY: "auto" }}>
            {storeList.map((s: any, i: number) => (
              <ListRow key={s.id} last={i === storeList.length - 1} onClick={() => setStore(s)} testId={`m-promo-store-${s.id}`}
                lead={s.logo ? <Thumb src={s.logo} size={42} round /> : <Initial name={s.name} />} title={s.name} sub={s.location || s.city || ""} />
            ))}
          </div>
        </>)
      ) : (
        seller ? (<>
          <div style={{ padding: "8px 24px 0" }}>
            <ListRow last lead={<Initial name={seller.storeName || seller.name} />} title={seller.storeName || seller.name} sub="Products from this seller"
              right={<SmallButton onClick={() => { setSeller(null); setPicked([]); }}>Change</SmallButton>} />
          </div>
          {picked.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: "8px 24px 0" }}>
              {picked.map((x) => (
                <button key={x.id} type="button" onClick={() => setPicked((l) => l.filter((y) => y.id !== x.id))}
                  style={{ height: 32, padding: "0 12px", borderRadius: 16, border: `1px solid ${p.line}`, background: p.chip, color: p.ink, fontSize: 13, fontFamily: "inherit", cursor: "pointer" }}>
                  {x.name} ✕
                </button>
              ))}
            </div>
          )}
          <PhoneSearch value={productQ} onChange={setProductQ} placeholder="Search this seller's products" />
          <div style={{ padding: "0 24px", maxHeight: 300, overflowY: "auto" }}>
            {isFetching && products.length === 0 ? <Spinner /> : (products as any[]).slice(0, 30).map((x: any, i: number, arr: any[]) => {
              const on = picked.some((y) => y.id === x.id);
              return (
                <ListRow key={x.id} last={i === arr.length - 1} onClick={() => setPicked((l) => on ? l.filter((y) => y.id !== x.id) : [...l, x])}
                  lead={x.images?.[0] ? <Thumb src={x.images[0]} size={42} /> : <Initial name={x.name} />} title={x.name} sub={ghs(x.price)}
                  right={<span style={{ color: on ? MTEAL : p.faint, fontWeight: 700 }}>{on ? <Ico d={MI.circlecheck} color={MTEAL} /> : "Add"}</span>} />
              );
            })}
          </div>
        </>) : (<>
          <PhoneSearch value={storeQ} onChange={setStoreQ} placeholder="Search sellers" />
          <div style={{ padding: "0 24px", maxHeight: 300, overflowY: "auto" }}>
            {sellerList.map((s: any, i: number) => (
              <ListRow key={s.id} last={i === sellerList.length - 1} onClick={() => { setSeller(s); setStoreQ(""); }}
                lead={<Initial name={s.storeName || s.name} />} title={s.storeName || s.name} sub={s.storeName ? s.name : ""} />
            ))}
          </div>
        </>)
      )}

      <SectionLabel>2 · Where it shows</SectionLabel>
      <Pills items={[{ value: "banner", label: "Top banner" }, { value: "homepage", label: "Sponsored row" }]} value={placement} onChange={(v) => setPlacement(v as Placement)} />
      <div style={{ padding: "6px 24px 0", fontSize: 12.5, color: p.faint }}>
        {placement === "banner" ? "Big banner at the top of the home page. Most people see it." : "A card in the Sponsored row on the home page."}
      </div>
      {placement === "banner" && (
        <Field label="Desktop display type" hint="Full image background matches the other homepage banners. Split keeps the full product image beside the text.">
          <Pills
            items={[{ value: "full-background", label: "Full background" }, { value: "split", label: "Split layout" }]}
            value={displayType || "full-background"}
            onChange={(v) => setDisplayType(v as BannerConfig["displayType"])}
          />
        </Field>
      )}

      <SectionLabel>3 · How long</SectionLabel>
      <Pills items={DURATIONS.map((d) => ({ value: String(d.hours), label: d.label }))} value={String(hours)} onChange={(v) => setHours(Number(v))} />

      <SectionLabel>4 · Words and picture</SectionLabel>
      <Field label="Title" hint={autoTitle ? `Leave empty to use "${autoTitle}"` : undefined}><Input value={title} onChange={setTitle} placeholder="e.g. Weekend deals" testId="m-promo-title" /></Field>
      <Field label="Short line"><Input value={line} onChange={setLine} placeholder="e.g. Up to 30% off abayas" /></Field>
      <Field label="Button"><Input value={button} onChange={setButton} placeholder="Shop now" /></Field>
      <Field label="Picture" hint={image ? undefined : autoImage ? "Using the shop or product picture. Upload one to replace it." : "Choose a shop or product first, or upload a picture."}>
        <label style={{ display: "flex", alignItems: "center", gap: 10, height: 48, borderRadius: 12, border: `1px dashed ${p.line}`, padding: "0 14px", cursor: "pointer", fontSize: 15 }}>
          <Ico d={MI.image} /> {uploading ? "Uploading…" : image ? "Change picture" : "Upload a picture"}
          <input type="file" accept="image/*" style={{ display: "none" }} disabled={uploading}
            onChange={async (e) => {
              const input = e.currentTarget;
              const file = input.files?.[0];
              if (!file) return;
              setUploading(true);
              try {
                const url = await onUpload(file);
                if (url) setImage(url);
              } finally {
                setUploading(false);
                input.value = "";
              }
            }} />
        </label>
        {image && (
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 8 }}>
            <SmallButton tone="danger" onClick={() => setImage("")}>Remove picture</SmallButton>
            <MediaRotationButton value={image} onChange={setImage} disabled={uploading} />
          </div>
        )}
      </Field>
      {placement === "banner" && !image && (
        <Field label="Background">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <span style={{ fontSize: 14 }}>Colour background with the picture beside the words</span>
            <Switch on={useColour} onChange={setUseColour} label="Colour background" />
          </div>
          {useColour && <Swatches value={bg} onChange={setBg} />}
        </Field>
      )}

      <SectionLabel>5 · Check it</SectionLabel>
      {placement === "banner" ? <BannerPreview slide={slide} /> : <FeaturedPreview title={title || autoTitle} sub={line} image={shownImage} />}
      <div style={{ padding: "20px 24px 8px" }}>
        <PrimaryButton onClick={submit} disabled={!ready || creating} testId="m-promo-create-submit">{creating ? "Creating…" : "Start promotion"}</PrimaryButton>
        {!ready && <div style={{ textAlign: "center", fontSize: 13, color: p.soft, marginTop: 8 }}>{kind === "store" ? "Choose a shop first." : "Add at least one product."}</div>}
      </div>
    </div>
  );
}

const UNIT_LABEL: Record<Unit, [string, string]> = { hour: ["hour", "hours"], day: ["day", "days"], week: ["week", "weeks"], month: ["month", "months"] };
const durationText = (u: Unit, n: number) => `${n} ${UNIT_LABEL[u][n === 1 ? 0 : 1]}`;

/** What sellers pay, as a phone list. */
export function PhonePriceList({ rows, saving, onAdd, onUpdate, onDelete }: {
  rows: { id: number; type: Kind; durationType: Unit; duration: number; price: string; isActive: boolean }[];
  saving: boolean;
  onAdd: (row: { type: Kind; durationType: Unit; duration: number; price: string }) => void;
  onUpdate: (id: number, patch: { price?: string; isActive?: boolean }) => void;
  onDelete: (id: number) => void;
}) {
  const p = sellerPalette();
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState<number | null>(null);
  const [type, setType] = useState<Kind>("product");
  const [unit, setUnit] = useState<Unit>("day");
  const [n, setN] = useState("1");
  const [price, setPrice] = useState("");
  const editing = rows.find((r) => r.id === edit) || null;
  useEffect(() => { if (editing) setPrice(String(editing.price)); }, [editing]);

  const group = (k: Kind) => rows.filter((r) => r.type === k).sort((a, b) => a.price.localeCompare(b.price, undefined, { numeric: true }));
  const list = (k: Kind, title: string) => {
    const g = group(k);
    return (<>
      <SectionLabel>{title}</SectionLabel>
      <div style={{ padding: "0 24px" }}>
        {g.length === 0 ? <div style={{ fontSize: 14, color: p.soft, padding: "6px 0" }}>No prices yet.</div> : g.map((r, i) => (
          <ListRow key={r.id} last={i === g.length - 1} onClick={() => setEdit(r.id)} testId={`m-price-${r.id}`}
            title={durationText(r.durationType, r.duration)} sub={r.isActive ? "Sellers can choose this" : "Switched off"}
            right={<span style={{ fontWeight: 700, color: r.isActive ? p.ink : p.faint }}>{ghs(r.price)}</span>} />
        ))}
      </div>
    </>);
  };

  return (
    <div data-testid="m-price-list">
      <div style={{ padding: "0 24px", fontSize: 14, color: p.soft, lineHeight: 1.45 }}>What sellers pay to promote. New requests use these prices straight away.</div>
      {list("product", "Product promotions")}
      {list("store", "Shop promotions")}
      <div style={{ padding: "18px 24px 8px" }}><PrimaryButton outline onClick={() => { setAdding(true); setPrice(""); setN("1"); }}>Add a price</PrimaryButton></div>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add a price">
        <div style={{ fontSize: 13, color: p.soft, margin: "4px 0 6px" }}>For</div>
        <Pills items={[{ value: "product", label: "Products" }, { value: "store", label: "Shops" }]} value={type} onChange={(v) => setType(v as Kind)} />
        <div style={{ fontSize: 13, color: p.soft, margin: "12px 0 6px" }}>How long</div>
        <div style={{ display: "flex", gap: 10 }}>
          <div style={{ width: 90 }}><Input value={n} onChange={(v) => setN(v.replace(/\D/g, "").slice(0, 3))} type="tel" /></div>
          <div style={{ flex: 1 }}><Pills items={(["hour", "day", "week", "month"] as Unit[]).map((u) => ({ value: u, label: UNIT_LABEL[u][Number(n) === 1 ? 0 : 1] }))} value={unit} onChange={(v) => setUnit(v as Unit)} /></div>
        </div>
        <TextInput label="Price (GH₵)" value={price} onChange={(v) => setPrice(v.replace(/[^\d.]/g, ""))} placeholder="e.g. 15.00" />
        <div style={{ marginTop: 14 }}>
          <PrimaryButton disabled={saving || !price || !Number(n)} onClick={() => { onAdd({ type, durationType: unit, duration: Math.max(1, Number(n) || 1), price }); setAdding(false); }}>Save price</PrimaryButton>
        </div>
      </Sheet>

      <Sheet open={!!editing} onClose={() => setEdit(null)} title={editing ? `${editing.type === "store" ? "Shop" : "Product"} · ${durationText(editing.durationType, editing.duration)}` : ""}>
        {editing && (<>
          <TextInput label="Price (GH₵)" value={price} onChange={(v) => setPrice(v.replace(/[^\d.]/g, ""))} />
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 0", borderBottom: `1px solid ${p.line}` }}>
            <span style={{ fontSize: 15 }}>Sellers can choose this</span>
            <Switch on={editing.isActive} onChange={(v) => onUpdate(editing.id, { isActive: v })} label="Sellers can choose this" />
          </div>
          <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            <PrimaryButton disabled={saving || !price} onClick={() => { onUpdate(editing.id, { price }); setEdit(null); }}>Save price</PrimaryButton>
            <SmallButton tone="danger" onClick={() => { if (window.confirm("Remove this price?")) { onDelete(editing.id); setEdit(null); } }}>Remove this price</SmallButton>
          </div>
        </>)}
      </Sheet>
    </div>
  );
}

/** Design a top banner with a live preview (used when approving and for live banners). */
export function PhoneBannerDesigner({ open, onClose, base, initial, saving, saveLabel, onSave }: {
  open: boolean; onClose: () => void; base: PhoneSlide | null; initial: BannerConfig | null;
  saving: boolean; saveLabel: string; onSave: (cfg: BannerConfig) => void;
}) {
  const p = sellerPalette();
  const [cfg, setCfg] = useState<BannerConfig | null>(null);
  const initialSignature = initial ? JSON.stringify(initial) : "";
  const baseId = base?.id || "";
  const baseImage = base?.image || "";
  const baseTitle = base?.title || "";
  const baseSubtitle = base?.subtitle || "";
  const baseCtaText = base?.ctaText || "";
  useEffect(() => {
    if (!open) return;
    const savedConfig = initialSignature ? JSON.parse(initialSignature) as BannerConfig : null;
    setCfg(savedConfig || {
      background: { type: "gradient", value: GRADIENT_PRESETS[13]?.value || GRADIENT_PRESETS[0].value },
      displayType: "full-background",
      title: { text: baseTitle, color: "#ffffff", size: "3xl" },
      subtitle: { text: baseSubtitle, color: "rgba(255,255,255,0.9)" },
      cta: { text: baseCtaText || "Shop now", bgColor: "#ffffff", textColor: "#111111" },
      overlay: null, layout: "left", showSponsored: true, positions: null,
    });
  }, [open, initialSignature, baseId, baseImage, baseTitle, baseSubtitle, baseCtaText]);
  if (!open || !cfg || !base) return null;
  const set = (patch: Partial<BannerConfig>) => setCfg((c) => (c ? { ...c, ...patch } : c));
  const usePhoto = cfg.background.type === "image";
  return (
    <Sheet open={open} onClose={onClose} title="Design the banner">
      <div style={{ margin: "0 -24px" }}><BannerPreview slide={{ ...base, autoImage: true, bannerConfig: cfg }} /></div>
      <div style={{ margin: "0 -24px" }}>
        <Field label="Title"><Input value={cfg.title.text} onChange={(v) => set({ title: { ...cfg.title, text: v } })} /></Field>
        <Field label="Short line"><Input value={cfg.subtitle.text} onChange={(v) => set({ subtitle: { ...cfg.subtitle, text: v } })} /></Field>
        <Field label="Button"><Input value={cfg.cta.text} onChange={(v) => set({ cta: { ...cfg.cta, text: v } })} /></Field>
        <Field label="Words on the">
          <Pills items={[{ value: "left", label: "Left" }, { value: "center", label: "Middle" }, { value: "right", label: "Right" }]} value={cfg.layout} onChange={(v) => set({ layout: v as BannerConfig["layout"] })} />
        </Field>
        <Field label="Desktop display type" hint="Full image background matches the other homepage banners. Split keeps the full product image beside the text.">
          <Pills
            items={[{ value: "full-background", label: "Full background" }, { value: "split", label: "Split layout" }]}
            value={cfg.displayType || "full-background"}
            onChange={(v) => set({ displayType: v as BannerConfig["displayType"] })}
          />
        </Field>
        <Field label="Background">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <span style={{ fontSize: 14 }}>Use the photo as the background</span>
            <Switch on={usePhoto} label="Use the photo as the background" onChange={(v) => set({ background: v ? { type: "image", value: base.image || "" } : { type: "gradient", value: GRADIENT_PRESETS[13]?.value || GRADIENT_PRESETS[0].value } })} />
          </div>
          {!usePhoto && <Swatches value={cfg.background.value} onChange={(v) => set({ background: { type: v.startsWith("linear") ? "gradient" : "solid", value: v } })} />}
        </Field>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 24px 0" }}>
          <span style={{ fontSize: 15 }}>Show the word "Sponsored"</span>
          <Switch on={cfg.showSponsored} onChange={(v) => set({ showSponsored: v })} label="Show Sponsored" />
        </div>
      </div>
      <div style={{ marginTop: 18 }}><PrimaryButton onClick={() => onSave(cfg)} disabled={saving} testId="m-banner-save">{saving ? "Saving…" : saveLabel}</PrimaryButton></div>
      <div style={{ fontSize: 12.5, color: p.faint, marginTop: 8, textAlign: "center" }}>The preview is exactly what buyers will see.</div>
    </Sheet>
  );
}
