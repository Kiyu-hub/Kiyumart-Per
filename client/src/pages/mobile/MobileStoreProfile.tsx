/**
 * Phone Store profile (approved design, 6 Dec 2026). The same fields as the desktop
 * Profile page for sellers, showing what buyers see: the shop's own banner, name,
 * description and type (from the store record), plus the seller's photo and contact
 * details. Saving uses the same PATCH /api/profile, which keeps the store record in sync.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Camera, Pencil, Settings, Store as StoreIcon } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import { STORE_TYPE_CONFIG, getSelectableStoreTypes } from "@shared/storeTypes";
import { MobileSellerShell, SectionLabel, NavRow, PrimaryButton, Spinner, Ico, MTEAL, MF, sellerPalette } from "@/components/mobile/MobileSellerShell";
import { isValidEmail, isValidPersonName } from "@/lib/signupChecks";

type Me = { id: string; name: string; email: string; phone?: string; businessAddress?: string; profileImage?: string; storeName?: string; storeDescription?: string; storeBanner?: string; storeType?: string };
type MyStore = { id: string; name?: string; description?: string; banner?: string; logo?: string; storeType?: string; brandingConfig?: { coverImage?: string; logoOverride?: string; coverPosition?: string; tagline?: string; primaryColor?: string } | null };

type Field = "storeName" | "storeType" | "storeDescription" | "businessAddress" | "name" | "email" | "phone";

export default function MobileStoreProfile() {
  const p = sellerPalette();
  const { toast } = useToast();
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const { data: me, isLoading: meLoading } = useQuery<Me>({ queryKey: ["/api/auth/me"], enabled: !!user });
  const { data: store, isLoading: storeLoading } = useQuery<MyStore | null>({ queryKey: ["/api/stores/my-store"], enabled: !!user });

  // What buyers see comes first (store record), then the seller's saved profile.
  const current = {
    storeName: store?.name || me?.storeName || "",
    storeType: store?.storeType || me?.storeType || "",
    storeDescription: store?.description ?? me?.storeDescription ?? "",
    storeBanner: store?.banner || me?.storeBanner || "",
    businessAddress: me?.businessAddress || "",
    name: me?.name || "",
    email: me?.email || "",
    phone: me?.phone || "",
  };
  const [draft, setDraft] = useState(current);
  const [editing, setEditing] = useState<Field | null>(null);
  const [uploading, setUploading] = useState<"" | "banner" | "photo">("");
  const loaded = Boolean(me);
  useEffect(() => { if (loaded) setDraft(current); /* refresh when data arrives */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, store?.id, store?.banner, store?.name, me?.profileImage]);
  const bannerRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);

  const dirty = (Object.keys(current) as (keyof typeof current)[]).some((k) => String(draft[k] ?? "") !== String(current[k] ?? ""));
  const problem =
    !draft.storeName.trim() ? "Add your store name." :
    !isValidPersonName(draft.name) ? "Enter your full name using letters." :
    !isValidEmail(draft.email) ? "Enter a valid email address." : "";

  const save = useMutation({
    mutationFn: async () => {
      const payload: Record<string, string> = {
        name: draft.name.trim(), email: draft.email.trim(), phone: draft.phone.trim(), businessAddress: draft.businessAddress.trim(),
        storeName: draft.storeName.trim(), storeDescription: draft.storeDescription.trim(), storeBanner: draft.storeBanner.trim(),
      };
      if (draft.storeType.trim()) payload.storeType = draft.storeType.trim();
      const res = await apiRequest("PATCH", "/api/profile", payload);
      return res.json().catch(() => null);
    },
    onSuccess: (updated: any) => {
      if (updated && typeof updated === "object") queryClient.setQueryData(["/api/auth/me"], (old: any) => (old ? { ...old, ...updated } : updated));
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stores/my-store"] });
      setEditing(null);
      toast({ title: "Store profile saved" });
    },
    onError: (e: any) => toast({ title: "Couldn't save", description: e?.userMessage || e?.message || "Please try again.", variant: "destructive" }),
  });

  const uploadBanner = async (file: File) => {
    if (!file.type.startsWith("image/")) return toast({ title: "Choose an image", variant: "destructive" });
    setUploading("banner");
    try {
      const fd = new FormData(); fd.append("file", file);
      const r = await fetch("/api/upload/image", { method: "POST", body: fd, credentials: "include" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d?.url) throw new Error(d?.error || "Upload failed");
      setDraft((x) => ({ ...x, storeBanner: d.url }));
      toast({ title: "Banner ready", description: "Tap Save to show it on your shop." });
    } catch (e: any) {
      toast({ title: "Upload failed", description: e?.message, variant: "destructive" });
    } finally { setUploading(""); }
  };
  const uploadPhoto = async (file: File) => {
    if (!file.type.startsWith("image/")) return toast({ title: "Choose an image", variant: "destructive" });
    setUploading("photo");
    try {
      const fd = new FormData(); fd.append("profileImage", file);
      const r = await fetch("/api/profile/upload-image", { method: "POST", body: fd, credentials: "include" });
      if (!r.ok) throw new Error("Upload failed");
      const d = await r.json().catch(() => ({}));
      const next = d?.user ?? (d?.profileImage ? { profileImage: d.profileImage } : null);
      if (next) queryClient.setQueryData(["/api/auth/me"], (old: any) => (old ? { ...old, ...next } : next));
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
      toast({ title: "Photo updated" });
    } catch {
      toast({ title: "Upload failed", description: "Please try again.", variant: "destructive" });
    } finally { setUploading(""); }
  };

  const types = getSelectableStoreTypes(current.storeType || null);
  const typeLabel = (t: string) => (STORE_TYPE_CONFIG as any)[t]?.label || t || "Not set";
  // Same order the buyer phone shop page uses (SellerStorePage → MobileStoreAtelier).
  const photo = store?.brandingConfig?.logoOverride || store?.logo || me?.profileImage || "";
  const coverPosition = store?.brandingConfig?.coverPosition || "center";
  const tagline = store?.brandingConfig?.tagline || "";
  const input = (field: Field, opts: { type?: string; multiline?: boolean } = {}) => {
    const common = { autoFocus: true, value: draft[field], onChange: (e: any) => setDraft((x) => ({ ...x, [field]: e.target.value })),
      style: { display: "block", width: "100%", boxSizing: "border-box" as const, marginTop: 6, border: `1px solid ${MTEAL}`, borderRadius: 12, padding: "10px 12px", fontSize: 16, color: p.ink, background: p.bg, fontFamily: MF } };
    return opts.multiline ? <textarea rows={3} {...common} /> : <input type={opts.type || "text"} {...common} style={{ ...common.style, height: 46 }} />;
  };
  const row = (field: Field, label: string, opts: { type?: string; multiline?: boolean; hint?: string; last?: boolean } = {}) => (
    <div style={{ padding: "12px 0", borderBottom: opts.last ? "none" : `1px solid ${p.line}` }}>
      {editing === field ? (
        <>
          <div style={{ fontSize: 13, color: p.soft }}>{label}</div>
          {field === "storeType" ? (
            <select autoFocus value={draft.storeType} onChange={(e) => setDraft((x) => ({ ...x, storeType: e.target.value }))}
              style={{ display: "block", width: "100%", height: 46, marginTop: 6, border: `1px solid ${MTEAL}`, borderRadius: 12, padding: "0 10px", fontSize: 16, color: p.ink, background: p.bg, fontFamily: MF }}>
              {types.map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}
            </select>
          ) : input(field, opts)}
        </>
      ) : (
        <button type="button" onClick={() => setEditing(field)} data-testid={`m-store-profile-${field}`}
          style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, border: "none", background: "transparent", padding: 0, textAlign: "left", color: p.ink, fontFamily: MF, cursor: "pointer" }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 13, color: p.soft }}>{label}</span>
            <span style={{ display: "block", fontSize: 16, marginTop: 3, color: draft[field] ? p.ink : p.faint, wordBreak: "break-word" }}>{field === "storeType" ? typeLabel(draft.storeType) : draft[field] || "Add"}</span>
            {opts.hint && <span style={{ display: "block", fontSize: 12, color: p.faint, marginTop: 3 }}>{opts.hint}</span>}
          </span>
          <Ico d={Pencil} size={17} color={p.faint} />
        </button>
      )}
    </div>
  );

  return (
    <MobileSellerShell title="Store profile" back="/seller/settings" testId="m-store-profile"
      right={<button type="button" disabled={!dirty || Boolean(problem) || save.isPending} onClick={() => save.mutate()} data-testid="m-store-profile-save"
        style={{ border: "none", background: "transparent", padding: "0 12px", color: MTEAL, font: `700 15px ${MF}`, cursor: "pointer", opacity: !dirty || problem || save.isPending ? 0.4 : 1 }}>{save.isPending ? "Saving…" : "Save"}</button>}>
      {meLoading || storeLoading ? <Spinner /> : (
        <>
          <input ref={bannerRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void uploadBanner(f); }} />
          <input ref={photoRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void uploadPhoto(f); }} />
          {/* Same picture, crop and layout as the buyer phone shop page (MobileStoreAtelier hero). */}
          <div data-testid="m-store-profile-hero" style={{ margin: "4px 20px 0", position: "relative", height: "min(74dvh, 620px)", minHeight: 480, borderRadius: 16, overflow: "hidden",
            background: draft.storeBanner ? "#222" : `linear-gradient(150deg, ${store?.brandingConfig?.primaryColor || MTEAL}, #00332e)` }}>
            {draft.storeBanner && <img src={draft.storeBanner} alt="Store banner" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: coverPosition }} />}
            <div aria-hidden="true" style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg,rgba(0,0,0,.3),rgba(0,0,0,.05) 25%,rgba(0,0,0,.1) 45%,rgba(0,0,0,.78))" }} />
            <button type="button" onClick={() => bannerRef.current?.click()} disabled={uploading === "banner"} data-testid="m-store-profile-banner"
              style={{ position: "absolute", right: 12, top: 12, height: 34, padding: "0 12px", borderRadius: 17, border: "none", background: "rgba(255,255,255,.95)", color: "#1A1A1A", display: "flex", alignItems: "center", gap: 6, font: `600 13px ${MF}`, cursor: "pointer" }}>
              <Ico d={Camera} size={15} color="#1A1A1A" /> {uploading === "banner" ? "Uploading…" : draft.storeBanner ? "Change banner" : "Add banner"}
            </button>
            <div style={{ position: "absolute", left: 20, right: 20, bottom: 28, color: "#fff", textAlign: "center" }}>
              <div style={{ position: "relative", width: 84, height: 84, margin: "0 auto" }}>
                {photo
                  ? <img src={photo} alt="" style={{ width: 84, height: 84, borderRadius: 42, border: "2.5px solid #fff", objectFit: "cover", display: "block", boxShadow: "0 4px 14px rgba(0,0,0,.25)", background: "#fff", boxSizing: "border-box" }} />
                  : <span style={{ width: 84, height: 84, borderRadius: 42, border: "2.5px solid #fff", boxSizing: "border-box", background: store?.brandingConfig?.primaryColor || MTEAL, display: "grid", placeItems: "center", fontFamily: "Georgia,'Times New Roman',serif", fontSize: 34 }}>{(current.storeName || current.name || "S").trim().charAt(0).toUpperCase()}</span>}
                <button type="button" aria-label="Change photo" onClick={() => photoRef.current?.click()} disabled={uploading === "photo"}
                  style={{ position: "absolute", right: -4, bottom: -4, width: 32, height: 32, borderRadius: 16, background: "#fff", border: "none", display: "grid", placeItems: "center", cursor: "pointer", boxShadow: "0 1px 4px rgba(0,0,0,.25)" }}>
                  <Ico d={Camera} size={15} color="#1A1A1A" />
                </button>
              </div>
              <div style={{ fontFamily: "Georgia,'Times New Roman',serif", fontSize: 30, lineHeight: 1.1, marginTop: 14, textTransform: "capitalize", textWrap: "balance" } as CSSProperties}>{current.storeName || "Your shop"}</div>
              {tagline && <div style={{ fontSize: 13.5, opacity: 0.88, marginTop: 8 }}>{tagline}</div>}
            </div>
          </div>
          <div style={{ padding: "8px 20px 0", fontSize: 12, color: p.faint, lineHeight: 1.45 }}>This is exactly how your shop opens for buyers on phones. Computers show a wider, shorter strip of the same banner.</div>

          <SectionLabel>Store</SectionLabel>
          <div style={{ padding: "0 24px" }}>
            {row("storeName", "Store name")}
            {row("storeType", "Store type")}
            {row("storeDescription", "Store description", { multiline: true })}
            {row("businessAddress", "Address / location", { last: true })}
          </div>
          <SectionLabel>Personal information</SectionLabel>
          <div style={{ padding: "0 24px" }}>
            {row("name", "Full name")}
            {row("email", "Email", { type: "email", hint: "Your sign-in email" })}
            {row("phone", "Phone", { type: "tel", last: true })}
          </div>
          {dirty && problem && <div style={{ padding: "8px 24px 0", fontSize: 13, color: "#B3261E" }}>{problem}</div>}
          {dirty && (
            <div style={{ padding: "16px 24px 0" }}>
              <PrimaryButton disabled={Boolean(problem) || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving…" : "Save changes"}</PrimaryButton>
            </div>
          )}
          <div style={{ padding: "10px 24px 0" }}>
            {store?.id && <NavRow icon={StoreIcon} title="See my shop as buyers do" onClick={() => navigate(`/sellers/${store.id}`)} />}
            <NavRow icon={Settings} title="Change password" onClick={() => navigate("/change-password")} last />
          </div>
        </>
      )}
    </MobileSellerShell>
  );
}
