/**
 * Phone "Become a seller" flow — approved design "Option C · Type 1 (Clean)", 29 Nov 2026.
 *
 * 1 About you        photo, name, phone, WhatsApp, backup number, best way to reach you
 * 2 Your shop        shop type → who you sell for / what you sell (or beauty products),
 *                    name, tagline, about, address, one-tap location, business days
 * 3 Shop photos      cover + logo placed on the real phone shop page
 * 4 Check every view shops-list tile, phone shop page, computer strip; adjust position
 * 5 Verify and send  Ghana Card, terms, submit → /api/users/apply
 *
 * Contact details go to users.sellerApplication (admin-only). The previews use the
 * same frames as MobileStoreAtelier (phone shop page), MobileAllStores (3:4 tile)
 * and SellerStorePage (160px-tall strip on a ~1248px page).
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { goBack } from "@/lib/navigation";
import { formatGhanaCardInput, GHANA_CARD_MAX_LENGTH, isValidGhanaCardNumber } from "@/lib/ghanaCard";
import { describePlace, isValidGhanaPhone, locateDevice, locationErrorMessage } from "@/lib/deliveryLocation";
import { findContactInfo } from "@shared/contactFilter";
import {
  ABOUT_MAX, BEAUTY_PRODUCT_TYPES, CLOTHING_PRODUCT_GROUPS, PREFERRED_CONTACT_OPTIONS,
  SELLS_FOR_OPTIONS, TAGLINE_MAX, WEEK_DAYS, formatBusinessDays, normalizeBusinessDays, normalizeCoverPosition,
  type WeekDay,
} from "@shared/sellerApplication";

const F = '-apple-system,"SF Pro Text","SF Pro",system-ui,"Segoe UI",Roboto,sans-serif';
const SERIF = "Georgia,'Times New Roman',serif";
const TEAL = "#00796B";
const STEPS = ["About you", "Your shop", "Shop photos", "Check every view", "Verify and send"];
const CTA = ["Next: your shop", "Next: shop photos", "Next: check every view", "Looks good", "Submit application"];

type ShopType = "clothing" | "beauty_cosmetics";
type Preferred = (typeof PREFERRED_CONTACT_OPTIONS)[number];
type UploadKey = "profile" | "cover" | "logo" | "front" | "back";

interface Draft {
  photo: string; name: string; phone: string; whatsapp: string; sameAsPhone: boolean; backup: string; preferred: Preferred;
  shopType: ShopType | null; sellsFor: string[]; groups: string[]; beautyTypes: string[];
  storeName: string; tagline: string; about: string; address: string;
  lat: number | null; lng: number | null; placeLabel: string; days: WeekDay[];
  cover: string; logo: string; coverPos: string | null;
  card: string; front: string; back: string;
}

const EMPTY: Draft = {
  photo: "", name: "", phone: "", whatsapp: "", sameAsPhone: true, backup: "", preferred: "WhatsApp",
  shopType: null, sellsFor: [], groups: [], beautyTypes: [],
  storeName: "", tagline: "", about: "", address: "",
  lat: null, lng: null, placeLabel: "", days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  cover: "", logo: "", coverPos: null,
  card: "", front: "", back: "",
};

function palette(dark: boolean) {
  return dark
    ? { bg: "#121212", ink: "#F2F2F2", soft: "#A8A8A8", faint: "#7A7A7A", line: "#2A2A2A", border: "#3A3A3A", field: "#1C1C1C", ro: "#191919", track: "#333333" }
    : { bg: "#FFFFFF", ink: "#1A1A1A", soft: "#6B6B6B", faint: "#8A8A8A", line: "#EFEFEF", border: "#D6D6D6", field: "#FFFFFF", ro: "#F7F7F7", track: "#E3E3E3" };
}
type P = ReturnType<typeof palette>;

const draftKey = (uid?: string | null) => `kiyumart.becomeSeller.draft.${uid || "anon"}`;
function readDraft(uid?: string | null): Partial<Draft> | null {
  try { const raw = localStorage.getItem(draftKey(uid)); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
function writeDraft(uid: string | null | undefined, d: Draft) {
  try { localStorage.setItem(draftKey(uid), JSON.stringify(d)); } catch { /* storage may be unavailable */ }
}
function clearDraft(uid?: string | null) {
  try { localStorage.removeItem(draftKey(uid)); } catch { /* ignore */ }
}

function imageSize(url: string): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/* ───────────────────────── Shop previews (real frames) ───────────────────────── */

function LogoCircle({ src, name, px, border = 2.5 }: { src: string; name: string; px: number; border?: number }) {
  const base: CSSProperties = { width: px, height: px, borderRadius: "50%", border: `${border}px solid #fff`, boxSizing: "border-box", flexShrink: 0, overflow: "hidden", background: "#1A1A1A" };
  return src
    ? <img src={src} alt="" style={{ ...base, objectFit: "cover", display: "block", background: "#fff" }} />
    : <span aria-hidden="true" style={{ ...base, color: "#fff", display: "grid", placeItems: "center", fontFamily: SERIF, fontSize: Math.round(px * 0.4) }}>{(name || "?").trim().charAt(0).toUpperCase()}</span>;
}

/** MobileStoreAtelier opening: 390 × 620 on a typical phone, scaled to width W. */
function PhoneShopPreview({ W, cover, logo, name, tagline, pos, guides, onCover, onLogo, dragRef }: {
  W: number; cover: string; logo: string; name: string; tagline: string; pos: string | null; guides?: boolean;
  onCover?: () => void; onLogo?: () => void; dragRef?: React.Ref<HTMLDivElement>;
}) {
  const s = W / 390;
  const H = Math.round(620 * s);
  const btn = <span style={{ width: Math.round(40 * s), height: Math.round(40 * s), borderRadius: "50%", background: "rgba(255,255,255,.95)" }} />;
  return (
    <div ref={dragRef} style={{ position: "relative", width: W, height: H, overflow: "hidden", borderRadius: Math.round(18 * s), background: cover ? "#222" : "#EDEDED", touchAction: dragRef ? "none" : undefined, userSelect: "none" }}>
      {cover ? (
        <img src={cover} alt="" draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: pos || "center", pointerEvents: "none" }} />
      ) : null}
      {cover && <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg,rgba(0,0,0,.3),rgba(0,0,0,.05) 25%,rgba(0,0,0,.1) 45%,rgba(0,0,0,.78))", pointerEvents: "none" }} />}
      {onCover && (
        <button type="button" onClick={onCover} aria-label={cover ? "Change cover photo" : "Add cover photo"}
          style={{ position: "absolute", inset: 0, border: "none", background: "transparent", cursor: "pointer", padding: 0 }}>
          {!cover && (
            <span style={{ position: "absolute", left: 0, right: 0, top: "26%", display: "flex", flexDirection: "column", alignItems: "center", gap: 6, color: "#555", font: `600 14px ${F}` }}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#6B6B6B" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" /></svg>
              Tap to add cover photo
              <span style={{ fontWeight: 400, fontSize: 12, color: "#777" }}>Tall photo, 1600 × 2000 px or larger</span>
            </span>
          )}
        </button>
      )}
      <div style={{ position: "absolute", left: Math.round(16 * s), right: Math.round(16 * s), top: Math.round(14 * s), display: "flex", justifyContent: "space-between", pointerEvents: "none" }}>{btn}{btn}</div>
      {guides && cover && (
        <div style={{ position: "absolute", left: 8, right: 8, top: Math.round(70 * s), bottom: Math.round(260 * s), border: "1.5px dashed #fff", borderRadius: 8, pointerEvents: "none" }}>
          <span style={{ position: "absolute", left: 6, top: 4, font: `700 11px ${F}`, color: "#fff", textShadow: "0 1px 2px rgba(0,0,0,.6)" }}>Always in view</span>
        </div>
      )}
      <div style={{ position: "absolute", left: Math.round(24 * s), right: Math.round(24 * s), bottom: Math.round(30 * s), color: cover ? "#fff" : "#1A1A1A", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", pointerEvents: "none" }}>
        <span style={{ position: "relative", pointerEvents: onLogo ? "auto" : "none" }}>
          {onLogo ? (
            <button type="button" onClick={onLogo} aria-label={logo ? "Change logo" : "Add logo"} style={{ border: "none", background: "transparent", padding: 0, cursor: "pointer", borderRadius: "50%" }}>
              {logo ? <LogoCircle src={logo} name={name} px={Math.round(84 * s)} border={Math.max(1.5, 2.5 * s)} /> : (
                <span style={{ width: Math.round(84 * s), height: Math.round(84 * s), borderRadius: "50%", border: "1.5px dashed #9A9A9A", background: "#fff", display: "grid", placeItems: "center" }}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#6B6B6B" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" /><circle cx="12" cy="13" r="3" /></svg>
                </span>
              )}
            </button>
          ) : <LogoCircle src={logo} name={name} px={Math.round(84 * s)} border={Math.max(1.5, 2.5 * s)} />}
        </span>
        <div style={{ fontFamily: SERIF, fontSize: Math.round(34 * s), lineHeight: 1.08, marginTop: Math.round(10 * s), textTransform: "capitalize" }}>{name || "Your shop name"}</div>
        {tagline && <div style={{ fontSize: Math.max(9, Math.round(13.5 * s)), opacity: 0.88, marginTop: Math.round(8 * s) }}>{tagline}</div>}
        <span style={{ marginTop: Math.round(18 * s), height: Math.round(46 * s), padding: `0 ${Math.round(24 * s)}px`, borderRadius: Math.round(23 * s), background: cover ? "#fff" : "#1A1A1A", color: cover ? "#111" : "#fff", fontSize: Math.max(9, Math.round(14 * s)), fontWeight: 700, display: "inline-flex", alignItems: "center" }}>Shop the collection</span>
      </div>
    </div>
  );
}

/** MobileAllStores tile: 3:4, cover from the top unless the seller set a position. */
function ShopTile({ W, cover, logo, name, pos }: { W: number; cover: string; logo: string; name: string; pos: string | null }) {
  return (
    <div style={{ position: "relative", width: W, height: Math.round(W * 4 / 3), borderRadius: 18, overflow: "hidden", background: cover ? "#222" : "#EDEDED", flexShrink: 0 }}>
      {cover && <img src={cover} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: pos || "center top" }} />}
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg,rgba(0,0,0,0) 45%,rgba(0,0,0,.72))" }} />
      <span style={{ position: "absolute", top: 10, left: 10 }}><LogoCircle src={logo} name={name} px={40} /></span>
      <div style={{ position: "absolute", left: 12, right: 12, bottom: 12, color: "#fff" }}>
        <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.2 }}>{name || "Your shop name"}</div>
        <span style={{ marginTop: 8, height: 28, padding: "0 12px", borderRadius: 14, background: "#fff", color: "#111", fontWeight: 700, fontSize: 12, display: "inline-flex", alignItems: "center" }}>Visit store</span>
      </div>
    </div>
  );
}

/** SellerStorePage header: 160px-tall strip on a ~1248px page, 64px logo bottom-left. */
function ComputerPreview({ W, cover, logo, name, tagline, pos, p }: { W: number; cover: string; logo: string; name: string; tagline: string; pos: string | null; p: P }) {
  const inner = W - 20;
  const H = Math.max(30, Math.round(inner * 160 / 1248));
  return (
    <div style={{ width: W, border: `1px solid ${p.line}`, borderRadius: 12, padding: 10, boxSizing: "border-box" }}>
      <div style={{ position: "relative", height: H, borderRadius: 6, overflow: "hidden", background: cover ? "#222" : "#EDEDED" }}>
        {cover && <img src={cover} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: pos || "center" }} />}
      </div>
      <div style={{ marginTop: -14, paddingLeft: 8, position: "relative" }}><LogoCircle src={logo} name={name} px={30} border={2} /></div>
      <div style={{ fontSize: 13, fontWeight: 700, marginTop: 6, color: p.ink }}>{name || "Your shop name"}</div>
      <div style={{ fontSize: 11, color: p.soft, marginTop: 2 }}>0 Products{tagline ? ` · ${tagline}` : ""}</div>
    </div>
  );
}

/* ───────────────────────── Small building blocks ───────────────────────── */

function Field({ p, label, value, onChange, placeholder, hint, error, readOnly, type = "text", inputMode, maxLength, id }: {
  p: P; label: string; value: string; onChange?: (v: string) => void; placeholder?: string; hint?: string; error?: string;
  readOnly?: boolean; type?: string; inputMode?: "text" | "tel" | "email" | "numeric"; maxLength?: number; id: string;
}) {
  return (
    <label htmlFor={id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ fontSize: 14, fontWeight: 600, color: p.ink }}>{label}</span>
      <input id={id} type={type} inputMode={inputMode} value={value} readOnly={readOnly} maxLength={maxLength} placeholder={placeholder}
        onChange={(e) => onChange?.(e.target.value)} aria-invalid={!!error}
        style={{ width: "100%", boxSizing: "border-box", height: 48, border: `1px solid ${error ? "#D93025" : p.border}`, borderRadius: 12, padding: "0 14px", fontSize: 16, color: readOnly ? p.soft : p.ink, background: readOnly ? p.ro : p.field, fontFamily: F, outline: "none" }} />
      {error ? <span style={{ fontSize: 12, color: "#D93025" }}>{error}</span> : hint ? <span style={{ fontSize: 12, color: p.faint }}>{hint}</span> : null}
    </label>
  );
}

function Area({ p, label, value, onChange, placeholder, max, error, id }: { p: P; label: string; value: string; onChange: (v: string) => void; placeholder?: string; max: number; error?: string; id: string }) {
  return (
    <label htmlFor={id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ fontSize: 14, fontWeight: 600, color: p.ink, display: "flex", justifyContent: "space-between" }}>{label}<span style={{ fontSize: 12, color: p.faint, fontWeight: 400 }}>{value.length}/{max}</span></span>
      <textarea id={id} value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} rows={4} aria-invalid={!!error}
        style={{ width: "100%", boxSizing: "border-box", minHeight: 104, border: `1px solid ${error ? "#D93025" : p.border}`, borderRadius: 12, padding: "12px 14px", fontSize: 16, lineHeight: 1.45, color: p.ink, background: p.field, fontFamily: F, resize: "vertical", outline: "none" }} />
      {error && <span style={{ fontSize: 12, color: "#D93025" }}>{error}</span>}
    </label>
  );
}

function Label({ p, title, sub }: { p: P; title: string; sub?: string }) {
  return (
    <div>
      <div style={{ fontSize: 14, fontWeight: 600, color: p.ink }}>{title}</div>
      {sub && <div style={{ fontSize: 12, color: p.faint, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function Chips({ p, items, selected, onToggle, label }: { p: P; items: readonly string[]; selected: string[]; onToggle: (v: string) => void; label: string }) {
  return (
    <div role="group" aria-label={label} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {items.map((t) => {
        const on = selected.includes(t);
        return (
          <button key={t} type="button" aria-pressed={on} onClick={() => onToggle(t)}
            style={{ padding: "9px 14px", borderRadius: 20, font: `600 14px ${F}`, cursor: "pointer", border: `1px solid ${on ? TEAL : p.border}`, background: on ? TEAL : p.field, color: on ? "#fff" : p.ink }}>
            {t}
          </button>
        );
      })}
    </div>
  );
}

function Note({ p, children }: { p: P; children: ReactNode }) {
  return <div style={{ fontSize: 13, color: p.soft, lineHeight: 1.5 }}>{children}</div>;
}

function Err({ text }: { text?: string }) {
  return text ? <div role="alert" style={{ fontSize: 12, color: "#D93025" }}>{text}</div> : null;
}

function OutlineBtn({ p, label, onClick, icon, busy }: { p: P; label: string; onClick: () => void; icon?: ReactNode; busy?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={busy}
      style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, height: 46, border: `1.5px solid ${p.ink}`, borderRadius: 23, background: p.bg, color: p.ink, font: `700 14px ${F}`, cursor: "pointer", opacity: busy ? 0.6 : 1 }}>
      {icon}{busy ? "Uploading…" : label}
    </button>
  );
}

const ImgIcon = ({ c }: { c: string }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" /></svg>;
const CamIcon = ({ c, s = 18 }: { c: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" /><circle cx="12" cy="13" r="3" /></svg>;
const Check = ({ s = 22 }: { s?: number }) => <span style={{ width: s, height: s, borderRadius: "50%", background: TEAL, display: "grid", placeItems: "center", flexShrink: 0 }}><svg width={Math.round(s * 0.62)} height={Math.round(s * 0.62)} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg></span>;

/* ───────────────────────── The flow ───────────────────────── */

export default function MobileBecomeSeller() {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const uid = (user as any)?.id as string | undefined;
  const dark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  const p = useMemo(() => palette(dark), [dark]);

  const [step, setStep] = useState(1);
  const [d, setD] = useState<Draft>(EMPTY);
  const [ready, setReady] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState<UploadKey | null>(null);
  const [locating, setLocating] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [sizeNote, setSizeNote] = useState<{ cover?: string; logo?: string }>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const pendingUpload = useRef<UploadKey | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setD((prev) => ({ ...prev, [k]: v }));
    setErrors((prev) => { if (!prev[k as string]) return prev; const n = { ...prev }; delete n[k as string]; return n; });
  };
  const toggle = (k: "sellsFor" | "groups" | "beautyTypes" | "days", v: string) =>
    setD((prev) => {
      const list = prev[k] as string[];
      const next = list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
      setErrors((e) => { const n = { ...e }; delete n[k]; return n; });
      return { ...prev, [k]: k === "days" ? normalizeBusinessDays(next) : next } as Draft;
    });

  // Prefill: saved draft first, then anything already on the account.
  useEffect(() => {
    if (!user || ready) return;
    const u = user as any;
    const extras = (u.sellerApplication || {}) as Record<string, any>;
    const meta = (u.storeTypeMetadata || {}) as Record<string, any>;
    const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : typeof v === "string" && v ? [v] : []);
    const fashionType: ShopType | null = u.storeType === "clothing" || u.storeType === "beauty_cosmetics" ? u.storeType : null;
    const fromAccount: Partial<Draft> = {
      photo: u.profileImage || u.profilePicture || "",
      name: u.name || "",
      phone: u.phone || "",
      whatsapp: extras.whatsappNumber || "",
      sameAsPhone: !extras.whatsappNumber || extras.whatsappNumber === u.phone,
      backup: extras.backupPhone || "",
      preferred: (PREFERRED_CONTACT_OPTIONS as readonly string[]).includes(extras.preferredContact) ? extras.preferredContact : "WhatsApp",
      shopType: fashionType,
      sellsFor: list(meta.genderCategory).filter((x) => (SELLS_FOR_OPTIONS as readonly string[]).includes(x)),
      groups: list(meta.productGroups).filter((x) => (CLOTHING_PRODUCT_GROUPS as readonly string[]).includes(x)),
      beautyTypes: list(meta.productTypes).filter((x) => (BEAUTY_PRODUCT_TYPES as readonly string[]).includes(x)),
      storeName: u.storeName || "",
      tagline: extras.tagline || "",
      about: u.storeDescription || "",
      address: u.businessAddress || "",
      lat: u.storeLatitude != null ? Number(u.storeLatitude) : null,
      lng: u.storeLongitude != null ? Number(u.storeLongitude) : null,
      days: normalizeBusinessDays(extras.businessDays).length ? normalizeBusinessDays(extras.businessDays) : EMPTY.days,
      cover: u.storeBanner || "",
      logo: extras.shopLogo || "",
      coverPos: normalizeCoverPosition(extras.coverPosition) || null,
      card: u.nationalIdCard ? formatGhanaCardInput(u.nationalIdCard) : "",
      front: u.ghanaCardFront || "",
      back: u.ghanaCardBack || "",
    };
    const saved = readDraft(uid) || {};
    const merged: Draft = { ...EMPTY };
    (Object.keys(EMPTY) as (keyof Draft)[]).forEach((k) => {
      const sv = (saved as any)[k];
      const av = (fromAccount as any)[k];
      const has = (v: unknown) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0);
      (merged as any)[k] = has(sv) ? sv : has(av) ? av : (EMPTY as any)[k];
    });
    setD(merged);
    setReady(true);
  }, [user, uid, ready]);

  useEffect(() => { if (ready && !done) writeDraft(uid, d); }, [d, ready, done, uid]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [step]);

  /* uploads */
  const pick = (key: UploadKey) => { pendingUpload.current = key; fileRef.current?.click(); };
  const onFile = async (file: File | undefined) => {
    const key = pendingUpload.current;
    if (fileRef.current) fileRef.current.value = "";
    if (!file || !key) return;
    if (!["image/jpeg", "image/png", "image/jpg", "image/webp"].includes(file.type)) {
      toast({ title: "Use a JPG, PNG or WebP photo", variant: "destructive" }); return;
    }
    if (file.size > 10 * 1024 * 1024) { toast({ title: "Photo is over 10 MB", description: "Choose a smaller photo.", variant: "destructive" }); return; }
    setUploading(key);
    try {
      const local = URL.createObjectURL(file);
      const size = await imageSize(local);
      URL.revokeObjectURL(local);
      const fd = new FormData();
      fd.append("file", file);
      if (key === "front" || key === "back") fd.append("purpose", "ghana_card");
      const res = await fetch("/api/upload/public", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) throw new Error(data?.error || "Upload failed");
      const field: Record<UploadKey, keyof Draft> = { profile: "photo", cover: "cover", logo: "logo", front: "front", back: "back" };
      set(field[key], data.url);
      if (key === "cover") {
        set("coverPos", null);
        setSizeNote((n) => ({ ...n, cover: size && (Math.min(size.w, size.h) < 1080 || size.h < size.w) ? (size.h < size.w ? "This photo is wide. On phones the sides will be cut off; a tall photo works best." : "This photo is small and may look blurry on bigger screens.") : undefined }));
      }
      if (key === "logo") setSizeNote((n) => ({ ...n, logo: size && Math.min(size.w, size.h) < 400 ? "This logo is small and may look blurry." : undefined }));
    } catch (e: any) {
      toast({ title: "Upload failed", description: e?.message || "Please try again.", variant: "destructive" });
    } finally {
      setUploading(null);
    }
  };

  /* location */
  const useLocation1 = async () => {
    setLocating(true);
    try {
      const pos = await locateDevice();
      const place = await describePlace(pos.lat, pos.lng).catch(() => null);
      const label = place ? [place.area, place.region].filter(Boolean).join(" · ") : "";
      setD((prev) => ({ ...prev, lat: pos.lat, lng: pos.lng, placeLabel: label, address: prev.address || place?.street || place?.area || "" }));
    } catch (e: any) {
      toast({ title: "Couldn't get your location", description: locationErrorMessage(e), variant: "destructive" });
    } finally {
      setLocating(false);
    }
  };

  /* validation per step */
  const contactErr = (text: string, label: string) => (findContactInfo(text).length ? `${label} can't include phone numbers, links or social handles.` : "");
  const validate = (n: number): Record<string, string> => {
    const e: Record<string, string> = {};
    if (n === 1) {
      if (!d.photo) e.photo = "Add a clear photo of your face.";
      if (d.name.trim().length < 2) e.name = "Enter your full name as on your Ghana Card.";
      if (!isValidGhanaPhone(d.phone)) e.phone = "Enter a valid Ghana phone number, e.g. 024 123 4567.";
      if (!d.sameAsPhone && !isValidGhanaPhone(d.whatsapp)) e.whatsapp = "Enter a valid WhatsApp number.";
      if (d.backup.trim() && !isValidGhanaPhone(d.backup)) e.backup = "Enter a valid phone number, or leave it empty.";
    }
    if (n === 2) {
      if (!d.shopType) e.shopType = "Choose what your shop sells.";
      if (d.shopType === "clothing") {
        if (!d.sellsFor.length) e.sellsFor = "Choose who you sell for.";
        if (!d.groups.length) e.groups = "Choose what you sell.";
      }
      if (d.shopType === "beauty_cosmetics" && !d.beautyTypes.length) e.beautyTypes = "Choose which beauty products you sell.";
      if (d.storeName.trim().length < 3) e.storeName = "Your shop name needs at least 3 characters.";
      else if (contactErr(d.storeName, "Your shop name")) e.storeName = contactErr(d.storeName, "Your shop name");
      if (contactErr(d.tagline, "Your tagline")) e.tagline = contactErr(d.tagline, "Your tagline");
      if (d.about.trim().length < 10) e.about = "Tell buyers a little more about your shop (at least 10 characters).";
      else if (contactErr(d.about, "About your shop")) e.about = contactErr(d.about, "About your shop");
      if (d.address.trim().length < 5) e.address = "Enter your shop address or a landmark.";
      if (!d.days.length) e.days = "Choose at least one business day.";
    }
    if (n === 3) {
      if (!d.cover) e.cover = "Add a cover photo for your shop.";
      if (!d.logo) e.logo = "Add your logo or a profile photo for your shop.";
    }
    if (n === 5) {
      if (!isValidGhanaCardNumber(d.card)) e.card = "Enter your Ghana Card number, e.g. GHA-123456789-0.";
      if (!d.front) e.front = "Add a photo of the front of your Ghana Card.";
      if (!d.back) e.back = "Add a photo of the back of your Ghana Card.";
    }
    return e;
  };

  const next = () => {
    const e = validate(step);
    setErrors(e);
    if (Object.keys(e).length) {
      toast({ title: "Please check this page", description: Object.values(e)[0], variant: "destructive" });
      return;
    }
    if (step < 5) setStep(step + 1);
    else submit();
  };
  const back = () => { if (step > 1) setStep(step - 1); else goBack("/"); };

  const submit = async () => {
    const u = user as any;
    setSubmitting(true);
    try {
      const baseMeta = (u?.storeTypeMetadata && typeof u.storeTypeMetadata === "object" && u.storeType === d.shopType) ? u.storeTypeMetadata : {};
      const storeTypeMetadata = d.shopType === "clothing"
        ? { ...baseMeta, genderCategory: d.sellsFor, productGroups: d.groups }
        : { ...baseMeta, productTypes: d.beautyTypes };
      const payload = {
        role: "seller",
        businessType: "store",
        name: d.name.trim(),
        phone: d.phone.trim(),
        storeName: d.storeName.trim(),
        storeDescription: d.about.trim(),
        businessAddress: d.address.trim(),
        profileImage: d.photo,
        ghanaCardFront: d.front,
        ghanaCardBack: d.back,
        nationalIdCard: d.card.trim(),
        storeType: d.shopType,
        storeTypeMetadata,
        storeBanner: d.cover,
        ...(d.lat != null && d.lng != null ? { storeLatitude: d.lat, storeLongitude: d.lng } : {}),
        sellerApplication: {
          whatsappNumber: (d.sameAsPhone ? d.phone : d.whatsapp).trim(),
          backupPhone: d.backup.trim() || undefined,
          preferredContact: d.preferred,
          shopLogo: d.logo,
          tagline: d.tagline.trim() || undefined,
          businessDays: d.days,
          coverPosition: d.coverPos || undefined,
        },
      };
      const res = await apiRequest("POST", "/api/users/apply", payload);
      const body = await res.json().catch(() => ({}));
      if (body?.alreadyApplied) {
        toast({ title: "Application already sent", description: body?.userMessage || "We're reviewing it." });
      }
      clearDraft(uid);
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
      setDone(true);
    } catch (e: any) {
      toast({ title: "Couldn't send your application", description: e?.message || "Please try again.", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const page: CSSProperties = { minHeight: "100dvh", background: p.bg, color: p.ink, fontFamily: F, paddingBottom: "calc(32px + env(safe-area-inset-bottom, 0px))" };
  const W = Math.min(342, (typeof window !== "undefined" ? window.innerWidth : 390) - 48);

  const header = (title: string, onBack: () => void) => (
    <header style={{ position: "sticky", top: 0, zIndex: 5, background: p.bg, display: "flex", alignItems: "center", height: 56, padding: "max(8px, env(safe-area-inset-top, 0px)) 8px 0" }}>
      <button type="button" aria-label="Back" onClick={onBack} style={{ width: 44, height: 44, border: "none", background: "transparent", display: "grid", placeItems: "center", cursor: "pointer", color: p.ink }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
      </button>
      <div style={{ flex: 1, textAlign: "center", fontSize: 17, fontWeight: 700 }}>{title}</div>
      <div style={{ width: 44 }} />
    </header>
  );

  if (done) {
    return (
      <div style={page}>
        {header("", () => navigate("/"))}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", padding: "72px 32px 0" }}>
          <Check s={72} />
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 20 }}>Application sent</div>
          <div style={{ fontSize: 15, color: p.soft, marginTop: 8, lineHeight: 1.5 }}>
            Thanks, {d.name.split(" ")[0] || "there"}. We'll review {d.storeName || "your shop"} and get back to you within 72 hours by email.
          </div>
        </div>
        <div style={{ padding: "32px 24px 0" }}>
          <button type="button" onClick={() => navigate("/")} style={{ width: "100%", height: 52, border: "none", borderRadius: 26, background: TEAL, color: "#fff", font: `700 16px ${F}`, cursor: "pointer" }}>Back to home</button>
        </div>
      </div>
    );
  }

  const shopName = d.storeName.trim();
  const tagline = d.tagline.trim();

  const body = (() => {
    if (step === 1) return (
      <>
        <div>
          <button type="button" onClick={() => pick("profile")} style={{ display: "flex", alignItems: "center", gap: 16, border: "none", background: "transparent", padding: 0, cursor: "pointer", color: p.ink, textAlign: "left" }}>
            {d.photo
              ? <img src={d.photo} alt="" style={{ width: 72, height: 72, borderRadius: 36, objectFit: "cover" }} />
              : <span style={{ width: 72, height: 72, borderRadius: 36, border: `1.5px dashed ${errors.photo ? "#D93025" : p.border}`, display: "grid", placeItems: "center" }}><CamIcon c={p.soft} s={24} /></span>}
            <span>
              <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{uploading === "profile" ? "Uploading…" : d.photo ? "Change your photo" : "Your photo"}</span>
              <span style={{ display: "block", fontSize: 12, color: p.soft, marginTop: 2 }}>A clear photo of your face</span>
            </span>
          </button>
          <div style={{ marginTop: 6 }}><Err text={errors.photo} /></div>
        </div>
        <Field p={p} id="bs-name" label="Full name (as on Ghana Card)" value={d.name} onChange={(v) => set("name", v)} error={errors.name} />
        <Field p={p} id="bs-email" label="Email" value={(user as any)?.email || ""} readOnly hint="From your account" />
        <Field p={p} id="bs-phone" label="Phone number" type="tel" inputMode="tel" value={d.phone} onChange={(v) => set("phone", v)} placeholder="024 123 4567" error={errors.phone} />
        <Field p={p} id="bs-wa" label="WhatsApp number" type="tel" inputMode="tel" value={d.sameAsPhone ? d.phone : d.whatsapp} readOnly={d.sameAsPhone}
          onChange={(v) => set("whatsapp", v)} placeholder="024 123 4567" error={errors.whatsapp} />
        <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: -4, cursor: "pointer" }}>
          <span style={{ fontSize: 14 }}>Same as phone number</span>
          <span role="switch" aria-checked={d.sameAsPhone} tabIndex={0}
            onClick={() => set("sameAsPhone", !d.sameAsPhone)}
            onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); set("sameAsPhone", !d.sameAsPhone); } }}
            style={{ width: 51, height: 31, borderRadius: 16, background: d.sameAsPhone ? TEAL : p.track, position: "relative", flexShrink: 0, display: "block", transition: "background .15s" }}>
            <span style={{ position: "absolute", top: 2, left: d.sameAsPhone ? 22 : 2, width: 27, height: 27, borderRadius: 14, background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,.25)", transition: "left .15s" }} />
          </span>
        </label>
        <Field p={p} id="bs-backup" label="Another number (optional)" type="tel" inputMode="tel" value={d.backup} onChange={(v) => set("backup", v)} placeholder="A backup contact" error={errors.backup} />
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Label p={p} title="Best way to reach you" />
          <div role="radiogroup" aria-label="Best way to reach you" style={{ display: "flex", gap: 8 }}>
            {PREFERRED_CONTACT_OPTIONS.map((o) => {
              const on = d.preferred === o;
              return (
                <button key={o} type="button" role="radio" aria-checked={on} onClick={() => set("preferred", o)}
                  style={{ flex: 1, height: 44, borderRadius: 22, font: `600 14px ${F}`, cursor: "pointer", border: `1px solid ${on ? TEAL : p.border}`, background: on ? TEAL : p.field, color: on ? "#fff" : p.ink }}>{o}</button>
              );
            })}
          </div>
        </div>
        <Note p={p}>Only the KiyuMart team uses these to reach you. Buyers never see them.</Note>
      </>
    );

    if (step === 2) return (
      <>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Label p={p} title="What does your shop sell?" />
          <div role="radiogroup" aria-label="Shop type" style={{ display: "flex", gap: 10 }}>
            {([
              ["clothing", "Clothing & Fashion", "Clothes, shoes, bags, jewellery, watches and accessories"],
              ["beauty_cosmetics", "Beauty & Cosmetics", "Skincare, makeup, hair, fragrance and grooming"],
            ] as const).map(([val, title, sub]) => {
              const on = d.shopType === val;
              return (
                <button key={val} type="button" role="radio" aria-checked={on} onClick={() => set("shopType", val)}
                  style={{ flex: 1, padding: 14, borderRadius: 14, border: on ? `2px solid ${TEAL}` : `1px solid ${errors.shopType ? "#D93025" : p.border}`, background: p.field, color: p.ink, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 10, textAlign: "left", cursor: "pointer", fontFamily: F }}>
                  {on ? <Check /> : <span style={{ width: 22, height: 22, borderRadius: "50%", border: `1.5px solid ${p.border}`, boxSizing: "border-box" }} />}
                  <span style={{ fontSize: 15, fontWeight: 700 }}>{title}</span>
                  <span style={{ fontSize: 12, color: p.soft, lineHeight: 1.35 }}>{sub}</span>
                </button>
              );
            })}
          </div>
          <Err text={errors.shopType} />
        </div>
        {d.shopType && (
          <div style={{ display: "flex", flexDirection: "column", gap: 18, paddingLeft: 14, borderLeft: `2px solid ${TEAL}` }}>
            {d.shopType === "clothing" ? (
              <>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <Label p={p} title="Who do you sell for?" sub="Pick all that apply" />
                  <Chips p={p} label="Who do you sell for" items={SELLS_FOR_OPTIONS} selected={d.sellsFor} onToggle={(v) => toggle("sellsFor", v)} />
                  <Err text={errors.sellsFor} />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <Label p={p} title="What do you sell?" sub="Pick all that apply" />
                  <Chips p={p} label="What do you sell" items={CLOTHING_PRODUCT_GROUPS} selected={d.groups} onToggle={(v) => toggle("groups", v)} />
                  <Err text={errors.groups} />
                </div>
              </>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <Label p={p} title="What beauty products do you sell?" sub="Pick all that apply" />
                <Chips p={p} label="Beauty products" items={BEAUTY_PRODUCT_TYPES} selected={d.beautyTypes} onToggle={(v) => toggle("beautyTypes", v)} />
                <Err text={errors.beautyTypes} />
              </div>
            )}
          </div>
        )}
        <Field p={p} id="bs-store" label="Business name" value={d.storeName} onChange={(v) => set("storeName", v)} placeholder="e.g. Amira Modest Wear" error={errors.storeName} maxLength={80} />
        <Field p={p} id="bs-tag" label="Tagline" value={d.tagline} onChange={(v) => set("tagline", v)} placeholder="e.g. Modest wear, made in Accra" maxLength={TAGLINE_MAX}
          hint={`Shown under your shop name · ${d.tagline.length}/${TAGLINE_MAX}`} error={errors.tagline} />
        <Area p={p} id="bs-about" label="About your shop" value={d.about} onChange={(v) => set("about", v)} max={ABOUT_MAX} placeholder="Tell buyers what you sell and what makes your shop special" error={errors.about} />
        <Field p={p} id="bs-addr" label="Shop address or landmark" value={d.address} onChange={(v) => set("address", v)} placeholder="e.g. Oxford Street, next to Koala" error={errors.address} />
        {d.lat != null && d.lng != null ? (
          <div style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 56, padding: "8px 14px", border: `1px solid ${p.border}`, borderRadius: 12, boxSizing: "border-box" }}>
            <Check />
            <span style={{ flex: 1 }}>
              <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>Location saved</span>
              {d.placeLabel && <span style={{ display: "block", fontSize: 12, color: p.soft }}>{d.placeLabel}</span>}
            </span>
            <button type="button" onClick={useLocation1} disabled={locating} style={{ border: "none", background: "transparent", color: p.ink, font: `600 14px ${F}`, textDecoration: "underline", cursor: "pointer" }}>{locating ? "…" : "Redo"}</button>
          </div>
        ) : (
          <button type="button" onClick={useLocation1} disabled={locating}
            style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, width: "100%", height: 52, border: `1.5px solid ${p.ink}`, borderRadius: 26, background: p.bg, color: p.ink, font: `700 15px ${F}`, cursor: "pointer" }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" /><circle cx="12" cy="10" r="3" /></svg>
            {locating ? "Finding you…" : "Use my current location"}
          </button>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Label p={p} title="Business days" sub="Days you accept and send out orders" />
          <div role="group" aria-label="Business days" style={{ display: "flex", gap: 6 }}>
            {WEEK_DAYS.map((day) => {
              const on = d.days.includes(day);
              return (
                <button key={day} type="button" aria-pressed={on} onClick={() => toggle("days", day)}
                  style={{ flex: 1, height: 44, borderRadius: 10, font: `600 13px ${F}`, cursor: "pointer", padding: 0, border: `1px solid ${on ? TEAL : p.border}`, background: on ? TEAL : p.field, color: on ? "#fff" : p.ink }}>{day}</button>
              );
            })}
          </div>
          <Err text={errors.days} />
        </div>
      </>
    );

    if (step === 3) return (
      <>
        <Note p={p}>Your shop page on a phone, exactly as buyers see it. Tap the cover or the circle to add your photos.</Note>
        <PhoneShopPreview W={W} cover={d.cover} logo={d.logo} name={shopName} tagline={tagline} pos={d.coverPos} guides
          onCover={() => pick("cover")} onLogo={() => pick("logo")} />
        <div style={{ display: "flex", gap: 10 }}>
          <OutlineBtn p={p} label={d.cover ? "Change cover" : "Add cover"} onClick={() => pick("cover")} icon={<ImgIcon c={p.ink} />} busy={uploading === "cover"} />
          <OutlineBtn p={p} label={d.logo ? "Change logo" : "Add logo"} onClick={() => pick("logo")} icon={<CamIcon c={p.ink} />} busy={uploading === "logo"} />
        </div>
        <Err text={errors.cover || errors.logo} />
        {sizeNote.cover && <div style={{ fontSize: 13, color: "#A35A00" }}>{sizeNote.cover}</div>}
        {sizeNote.logo && <div style={{ fontSize: 13, color: "#A35A00" }}>{sizeNote.logo}</div>}
        <Spec p={p} title="Cover photo" rows={[["Shape", "Tall (portrait)"], ["Best size", "1600 × 2000 px or larger"], ["Shows on", "Phone, shops list and computer"]]}
          tip={`Keep the main thing inside the dashed box. The top holds the back and share buttons; the bottom holds your logo, name and tagline. ${d.shopType === "beauty_cosmetics" ? "Beauty & Cosmetics: your products neatly laid out, or your counter, in daylight." : "Clothing & Fashion: a model wearing your pieces, or your best rail, in daylight with a plain background."}`} />
        <Spec p={p} title="Logo or profile photo" rows={[["Shape", "Square, shown as a circle"], ["Best size", "800 × 800 px or larger"]]}
          tip="Keep your logo away from the corners; they are cut off by the circle." />
        <Note p={p}>Already set a cover or logo on your account? It's filled in here and you can change it.</Note>
      </>
    );

    if (step === 4) return (
      <>
        <Note p={p}>Your cover is cropped differently in each place. Check nothing important is cut off.</Note>
        <ViewRow p={p} title="Shops list on a phone" sub={<>3:4 tile, cropped from the top.<br />Your logo sits top-left.</>}>
          <ShopTile W={150} cover={d.cover} logo={d.logo} name={shopName} pos={d.coverPos} />
        </ViewRow>
        <ViewRow p={p} title="Your shop page on a phone" sub={<>Tall, centred.<br />Name and buttons cover the bottom.</>}>
          <PhoneShopPreview W={150} cover={d.cover} logo={d.logo} name={shopName} tagline={tagline} pos={d.coverPos} />
        </ViewRow>
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: p.faint, marginBottom: 8 }}>Your shop page on a computer</div>
          <ComputerPreview W={W} cover={d.cover} logo={d.logo} name={shopName} tagline={tagline} pos={d.coverPos} p={p} />
          <div style={{ fontSize: 12, color: p.soft, marginTop: 6 }}>Wide strip from the middle of your photo.</div>
        </div>
        <OutlineBtn p={p} label="Adjust position" onClick={() => setAdjusting(true)} icon={<ImgIcon c={p.ink} />} />
        <Note p={p}>Drag your photo to choose what stays in view. The same position is used everywhere.</Note>
      </>
    );

    return (
      <>
        <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
          <div style={{ width: 100, height: 133, flexShrink: 0 }}>
            <div style={{ transform: "scale(0.6667)", transformOrigin: "top left", width: 150 }}>
              <ShopTile W={150} cover={d.cover} logo={d.logo} name={shopName} pos={d.coverPos} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700 }}>{shopName}</div>
            <div style={{ fontSize: 13, color: p.soft, marginTop: 2 }}>{d.shopType === "beauty_cosmetics" ? "Beauty & Cosmetics" : "Clothing & Fashion"}{d.days.length ? ` · ${formatBusinessDays(d.days)}` : ""}</div>
            <div style={{ fontSize: 13, color: p.soft }}>{d.name} · {d.phone}</div>
            <button type="button" onClick={() => setStep(2)} style={{ border: "none", background: "transparent", padding: 0, marginTop: 8, color: p.ink, font: `600 14px ${F}`, textDecoration: "underline", cursor: "pointer" }}>Edit</button>
          </div>
        </div>
        <Field p={p} id="bs-card" label="Ghana Card number" value={d.card} onChange={(v) => set("card", formatGhanaCardInput(v))} placeholder="GHA-XXXXXXXXX-X" maxLength={GHANA_CARD_MAX_LENGTH} error={errors.card} />
        <div style={{ display: "flex", gap: 12 }}>
          {(["front", "back"] as const).map((side) => (
            <button key={side} type="button" onClick={() => pick(side)}
              style={{ flex: 1, height: 116, borderRadius: 14, border: d[side] ? `1px solid ${p.line}` : `1.5px dashed ${errors[side] ? "#D93025" : p.border}`, background: d[side] ? `center / cover no-repeat url("${d[side]}")` : p.field, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: d[side] ? "flex-end" : "center", gap: 6, color: p.soft, font: `13px ${F}`, cursor: "pointer", padding: 8, position: "relative" }}>
              {d[side] ? (
                <span style={{ alignSelf: "stretch", display: "flex", justifyContent: "space-between", alignItems: "center", background: "rgba(255,255,255,.92)", borderRadius: 8, padding: "4px 8px", color: "#1A1A1A", fontWeight: 600 }}>{side === "front" ? "Front" : "Back"}<Check s={18} /></span>
              ) : (
                <>
                  <CamIcon c={p.soft} s={24} />
                  <span style={{ fontWeight: 600, color: p.ink }}>{uploading === side ? "Uploading…" : side === "front" ? "Front" : "Back"}</span>
                  <span>Take a photo</span>
                </>
              )}
            </button>
          ))}
        </div>
        <Err text={errors.front || errors.back} />
        <Note p={p}>Only KiyuMart's review team sees your Ghana Card. It is never shown to buyers.</Note>
        <Note p={p}>By submitting, you agree to the <a href="/page/terms" style={{ color: p.ink, fontWeight: 600, textDecoration: "underline" }}>Terms &amp; Conditions</a>, including selling only through KiyuMart.</Note>
      </>
    );
  })();

  return (
    <div style={page} ref={topRef}>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      {header("Become a seller", back)}
      <div style={{ padding: "4px 24px 0" }}>
        <div style={{ display: "flex", gap: 6 }} aria-hidden="true">
          {STEPS.map((_, i) => <span key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i < step ? TEAL : p.track }} />)}
        </div>
        <div style={{ fontSize: 13, color: p.soft, marginTop: 8 }}>Step {step} of 5 · {STEPS[step - 1]}</div>
      </div>
      <div style={{ padding: "18px 24px 0", display: "flex", flexDirection: "column", gap: 16 }}>{ready ? body : null}</div>
      <div style={{ padding: "28px 24px 0" }}>
        <button type="button" onClick={next} disabled={submitting || !!uploading}
          style={{ width: "100%", height: 52, border: "none", borderRadius: 26, background: TEAL, color: "#fff", font: `700 16px ${F}`, cursor: "pointer", opacity: submitting || uploading ? 0.7 : 1 }}>
          {submitting ? "Sending…" : CTA[step - 1]}
        </button>
        {step === 5 && <div style={{ textAlign: "center", fontSize: 13, color: p.soft, marginTop: 14 }}>We'll reply within 72 hours by email.</div>}
      </div>
      {adjusting && (
        <AdjustSheet p={p} cover={d.cover} logo={d.logo} name={shopName} tagline={tagline} pos={d.coverPos}
          onDone={(pos) => { set("coverPos", pos); setAdjusting(false); }} onCancel={() => setAdjusting(false)} />
      )}
    </div>
  );
}

function Spec({ p, title, rows, tip }: { p: P; title: string; rows: [string, string][]; tip: string }) {
  return (
    <div>
      <div style={{ fontSize: 13, fontWeight: 600, color: p.faint, marginBottom: 4 }}>{title}</div>
      {rows.map(([k, v], i) => (
        <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 0", fontSize: 13, borderBottom: i === rows.length - 1 ? "none" : `1px solid ${p.line}` }}>
          <span style={{ color: p.soft }}>{k}</span><span style={{ fontWeight: 600, textAlign: "right" }}>{v}</span>
        </div>
      ))}
      <div style={{ marginTop: 8 }}><Note p={p}>{tip}</Note></div>
    </div>
  );
}

function ViewRow({ p, title, sub, children }: { p: P; title: string; sub: ReactNode; children: ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 13, fontWeight: 600, color: p.faint, marginBottom: 8 }}>{title}</div>
      <div style={{ display: "flex", gap: 14, alignItems: "flex-end" }}>
        {children}
        <div style={{ fontSize: 12, color: p.soft, lineHeight: 1.5 }}>{sub}</div>
      </div>
    </div>
  );
}

/** Full-screen sheet: drag the cover inside the real phone frame to set object-position. */
function AdjustSheet({ p, cover, logo, name, tagline, pos, onDone, onCancel }: {
  p: P; cover: string; logo: string; name: string; tagline: string; pos: string | null;
  onDone: (pos: string | null) => void; onCancel: () => void;
}) {
  const parse = (v: string | null) => {
    const m = (v || "").match(/(\d+)%\s+(\d+)%/);
    return m ? { x: Number(m[1]), y: Number(m[2]) } : { x: 50, y: 50 };
  };
  const [xy, setXy] = useState(parse(pos));
  const [touched, setTouched] = useState(!!pos);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; sx: number; sy: number } | null>(null);
  const W = Math.min(300, (typeof window !== "undefined" ? window.innerWidth : 390) - 64);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const down = (e: PointerEvent) => { drag.current = { x: e.clientX, y: e.clientY, sx: xy.x, sy: xy.y }; el.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      const s = drag.current; if (!s) return;
      const r = el.getBoundingClientRect();
      // Moving the finger right reveals more of the left side → lower x%.
      const nx = Math.max(0, Math.min(100, s.sx - ((e.clientX - s.x) / r.width) * 100));
      const ny = Math.max(0, Math.min(100, s.sy - ((e.clientY - s.y) / r.height) * 100));
      setXy({ x: Math.round(nx), y: Math.round(ny) });
      setTouched(true);
    };
    const up = () => { drag.current = null; };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, [xy.x, xy.y]);

  const current = touched ? `${xy.x}% ${xy.y}%` : null;
  return (
    <div role="dialog" aria-modal="true" aria-label="Adjust cover position"
      style={{ position: "fixed", inset: 0, zIndex: 60, background: p.bg, color: p.ink, fontFamily: F, display: "flex", flexDirection: "column", overflowY: "auto" }}>
      <header style={{ display: "flex", alignItems: "center", height: 56, padding: "max(8px, env(safe-area-inset-top, 0px)) 16px 0", gap: 8 }}>
        <button type="button" onClick={onCancel} style={{ border: "none", background: "transparent", color: p.ink, font: `600 15px ${F}`, cursor: "pointer" }}>Cancel</button>
        <div style={{ flex: 1, textAlign: "center", fontSize: 17, fontWeight: 700 }}>Adjust position</div>
        <button type="button" onClick={() => { setXy({ x: 50, y: 50 }); setTouched(false); }} style={{ border: "none", background: "transparent", color: p.ink, font: `600 15px ${F}`, cursor: "pointer" }}>Reset</button>
      </header>
      <div style={{ padding: "8px 24px 0", fontSize: 13, color: p.soft, textAlign: "center" }}>Drag the photo to choose what stays in view.</div>
      <div style={{ display: "flex", justifyContent: "center", padding: "14px 0 0" }}>
        <PhoneShopPreview W={W} cover={cover} logo={logo} name={name} tagline={tagline} pos={current} guides dragRef={frame} />
      </div>
      <div style={{ display: "flex", gap: 14, justifyContent: "center", alignItems: "flex-end", padding: "16px 24px 0" }}>
        <ShopTile W={124} cover={cover} logo={logo} name={name} pos={current} />
        <div style={{ fontSize: 12, color: p.soft, lineHeight: 1.5, maxWidth: 160 }}>Shops list tile updates as you drag.</div>
      </div>
      <div style={{ padding: "20px 24px calc(24px + env(safe-area-inset-bottom, 0px))" }}>
        <button type="button" onClick={() => onDone(current)} style={{ width: "100%", height: 52, border: "none", borderRadius: 26, background: TEAL, color: "#fff", font: `700 16px ${F}`, cursor: "pointer" }}>Done</button>
      </div>
    </div>
  );
}
