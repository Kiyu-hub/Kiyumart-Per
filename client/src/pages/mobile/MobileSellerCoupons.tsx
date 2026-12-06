/**
 * Phone Coupons page (approved design, 6 Dec 2026). Same API and fields as the desktop
 * coupons section in SellerDashboardConnected: code, percent or amount, minimum order,
 * number of uses, end date, active on/off, edit and delete.
 */
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";
import { Copy, Plus, Tag, X } from "lucide-react";
import {
  MobileSellerShell, Pills, StatusBadge, PrimaryButton, EmptyState, Spinner, Ico, MTEAL, MF, sellerPalette,
} from "@/components/mobile/MobileSellerShell";

type Coupon = {
  id: string;
  code: string;
  discountType: "percentage" | "fixed";
  discountValue: string;
  minimumPurchase?: string | null;
  usageLimit?: number | null;
  usedCount?: number | null;
  expiryDate?: string | null;
  isActive: boolean;
};

type Draft = { code: string; discountType: "percentage" | "fixed"; discountValue: string; minimumPurchase: string; usageLimit: string; expiryDate: string; isActive: boolean };
const EMPTY: Draft = { code: "", discountType: "percentage", discountValue: "", minimumPurchase: "", usageLimit: "", expiryDate: "", isActive: true };

const isEnded = (c: Coupon) =>
  !c.isActive ||
  (c.expiryDate ? new Date(c.expiryDate).getTime() < Date.now() : false) ||
  (c.usageLimit ? Number(c.usedCount || 0) >= c.usageLimit : false);

export default function MobileSellerCoupons() {
  const p = sellerPalette();
  const { toast } = useToast();
  const { formatPrice } = useLanguage();
  const [tab, setTab] = useState<"active" | "ended">("active");
  const [sheet, setSheet] = useState<null | { id?: string; draft: Draft }>(null);
  const [error, setError] = useState("");

  const { data: coupons = [], isLoading } = useQuery<Coupon[]>({ queryKey: ["/api/coupons"] });

  const save = useMutation({
    mutationFn: async ({ id, d }: { id?: string; d: Draft }) => {
      const body = {
        code: d.code.trim().toUpperCase(),
        discountType: d.discountType,
        discountValue: d.discountValue,
        minimumPurchase: d.minimumPurchase || "0",
        usageLimit: d.usageLimit ? parseInt(d.usageLimit, 10) : null,
        expiryDate: d.expiryDate || null,
        isActive: d.isActive,
      };
      return id ? apiRequest("PATCH", `/api/coupons/${id}`, body) : apiRequest("POST", "/api/coupons", body);
    },
    onSuccess: (_r, v) => {
      queryClient.invalidateQueries({ queryKey: ["/api/coupons"] });
      toast({ title: v.id ? "Coupon updated" : "Coupon created" });
      setSheet(null);
    },
    onError: (e: any) => setError(e?.userMessage || e?.message || "Couldn't save the coupon. Try again."),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => apiRequest("DELETE", `/api/coupons/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/coupons"] }); toast({ title: "Coupon deleted" }); setSheet(null); },
    onError: (e: any) => toast({ title: "Couldn't delete the coupon", description: e?.message, variant: "destructive" }),
  });
  const toggle = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => apiRequest("PATCH", `/api/coupons/${id}`, { isActive }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/coupons"] }),
  });

  const active = coupons.filter((c) => !isEnded(c));
  const ended = coupons.filter(isEnded);
  const list = tab === "active" ? active : ended;

  const describe = (c: Coupon) => {
    const off = c.discountType === "percentage" ? `${Number(c.discountValue)}% off` : `${formatPrice(Number(c.discountValue) || 0)} off`;
    const min = Number(c.minimumPurchase || 0) > 0 ? `orders over ${formatPrice(Number(c.minimumPurchase))}` : "no minimum";
    return `${off} · ${min}`;
  };
  const meta = (c: Coupon) => {
    const used = c.usageLimit ? `Used ${c.usedCount || 0} of ${c.usageLimit}` : `Used ${c.usedCount || 0}`;
    const end = c.expiryDate ? `ends ${new Date(c.expiryDate).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : "no end date";
    return `${used} · ${end}`;
  };
  const copy = async (code: string) => {
    try { await navigator.clipboard.writeText(code); toast({ title: `${code} copied` }); } catch { /* clipboard blocked */ }
  };

  const d = sheet?.draft;
  const setD = (patch: Partial<Draft>) => setSheet((s) => (s ? { ...s, draft: { ...s.draft, ...patch } } : s));
  const valueNum = Number(d?.discountValue || 0);
  const draftProblem = !d ? "" :
    d.code.trim().length < 3 ? "Code needs at least 3 characters" :
    !(valueNum > 0) ? "Enter the discount" :
    d.discountType === "percentage" && valueNum > 100 ? "Percent must be 100 or less" : "";
  const field = (label: string, el: React.ReactNode) => (
    <label style={{ display: "block", minWidth: 0 }}>
      <span style={{ display: "block", fontSize: 13, color: p.soft }}>{label}</span>
      {el}
    </label>
  );
  const input = (props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <input {...props} style={{ display: "block", width: "100%", boxSizing: "border-box", height: 46, marginTop: 4, border: `1px solid ${p.border}`, borderRadius: 12, padding: "0 12px", fontSize: 16, color: p.ink, background: p.bg, fontFamily: MF }} />
  );

  return (
    <MobileSellerShell title="Coupons" testId="m-seller-coupons"
      right={<button type="button" aria-label="New coupon" data-testid="m-coupon-new" onClick={() => { setError(""); setSheet({ draft: { ...EMPTY } }); }}
        style={{ width: 44, height: 44, border: "none", background: "transparent", color: p.ink, display: "grid", placeItems: "center", cursor: "pointer" }}><Ico d={Plus} size={24} w={2} /></button>}>
      <div style={{ padding: "4px 24px 0", fontSize: 14, color: p.soft, lineHeight: 1.5 }}>Share a code with your customers. It works on your shop only.</div>
      <Pills items={[{ value: "active", label: "Active", count: active.length }, { value: "ended", label: "Ended", count: ended.length }]} value={tab} onChange={setTab} />
      {isLoading ? <Spinner /> : list.length === 0 ? (
        <EmptyState icon={Tag} title={tab === "active" ? "No active coupons" : "No ended coupons"} text={tab === "active" ? "Tap + to create your first coupon." : undefined} />
      ) : (
        <div style={{ padding: "4px 24px 0" }}>
          {list.map((c, i) => (
            <div key={c.id} style={{ display: "flex", gap: 14, alignItems: "center", padding: "14px 0", borderBottom: i === list.length - 1 ? "none" : `1px solid ${p.line}` }}>
              <button type="button" onClick={() => { setError(""); setSheet({ id: c.id, draft: { code: c.code, discountType: c.discountType, discountValue: String(c.discountValue), minimumPurchase: Number(c.minimumPurchase || 0) > 0 ? String(c.minimumPurchase) : "", usageLimit: c.usageLimit ? String(c.usageLimit) : "", expiryDate: c.expiryDate ? new Date(c.expiryDate).toISOString().slice(0, 10) : "", isActive: c.isActive } }); }}
                data-testid={`m-coupon-${c.id}`}
                style={{ flex: 1, minWidth: 0, display: "flex", gap: 14, alignItems: "center", border: "none", background: "transparent", padding: 0, textAlign: "left", color: p.ink, fontFamily: MF, cursor: "pointer" }}>
                <Ico d={Tag} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 15, fontWeight: 700, letterSpacing: "0.04em" }}>{c.code}</span>
                    <StatusBadge tone={isEnded(c) ? "wait" : "ok"}>{isEnded(c) ? (c.isActive ? "Ended" : "Off") : "Active"}</StatusBadge>
                  </span>
                  <span style={{ display: "block", fontSize: 13, color: p.soft, marginTop: 3 }}>{describe(c)}</span>
                  <span style={{ display: "block", fontSize: 12, color: p.faint, marginTop: 2 }}>{meta(c)}</span>
                </span>
              </button>
              <button type="button" aria-label={`Copy ${c.code}`} onClick={() => copy(c.code)} style={{ width: 40, height: 40, border: "none", background: "transparent", display: "grid", placeItems: "center", cursor: "pointer" }}>
                <Ico d={Copy} size={18} color={p.faint} />
              </button>
            </div>
          ))}
        </div>
      )}

      {sheet && d && (
        <div role="dialog" aria-modal="true" aria-label={sheet.id ? "Edit coupon" : "New coupon"} data-fullscreen=""
          style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,.4)", display: "flex", alignItems: "flex-end" }} onClick={() => setSheet(null)}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxHeight: "92dvh", overflowY: "auto", background: p.bg, color: p.ink, borderRadius: "22px 22px 0 0", padding: "12px 20px calc(20px + env(safe-area-inset-bottom, 0px))", fontFamily: MF, boxSizing: "border-box" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ fontSize: 19, fontWeight: 800 }}>{sheet.id ? "Edit coupon" : "New coupon"}</div>
              <button type="button" aria-label="Close" onClick={() => setSheet(null)} style={{ width: 40, height: 40, border: "none", background: "transparent", display: "grid", placeItems: "center", color: p.ink }}><Ico d={X} /></button>
            </div>
            <div style={{ marginTop: 8 }}>{field("Code", input({ value: d.code, onChange: (e: React.ChangeEvent<HTMLInputElement>) => setD({ code: e.target.value.toUpperCase().replace(/\s/g, "") }), placeholder: "CHRISTMAS15", autoCapitalize: "characters", "data-testid": "m-coupon-code" } as any))}</div>
            <div style={{ fontSize: 13, color: p.soft, marginTop: 14 }}>Discount</div>
            <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
              {(["percentage", "fixed"] as const).map((t) => {
                const on = d.discountType === t;
                return (
                  <button key={t} type="button" onClick={() => setD({ discountType: t })}
                    style={{ flex: 1, height: 44, borderRadius: 12, border: `1px solid ${on ? MTEAL : p.border}`, background: on ? MTEAL : p.bg, color: on ? "#fff" : p.ink, font: `${on ? 700 : 600} 14px ${MF}`, cursor: "pointer" }}>
                    {t === "percentage" ? "Percent" : "Amount (GH₵)"}
                  </button>
                );
              })}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 12 }}>
              {field(d.discountType === "percentage" ? "Value (%)" : "Value (GH₵)", input({ value: d.discountValue, onChange: (e: React.ChangeEvent<HTMLInputElement>) => setD({ discountValue: e.target.value.replace(/[^\d.]/g, "") }), inputMode: "decimal", placeholder: d.discountType === "percentage" ? "15" : "10", "data-testid": "m-coupon-value" } as any))}
              {field("Minimum order (GH₵)", input({ value: d.minimumPurchase, onChange: (e) => setD({ minimumPurchase: e.target.value.replace(/[^\d.]/g, "") }), inputMode: "decimal", placeholder: "None" }))}
              {field("Uses (optional)", input({ value: d.usageLimit, onChange: (e) => setD({ usageLimit: e.target.value.replace(/\D/g, "") }), inputMode: "numeric", placeholder: "No limit" }))}
              {field("Ends (optional)", input({ type: "date", value: d.expiryDate, onChange: (e) => setD({ expiryDate: e.target.value }) }))}
            </div>
            <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 16, fontSize: 15 }}>
              Active
              <input type="checkbox" checked={d.isActive} onChange={(e) => setD({ isActive: e.target.checked })} style={{ width: 22, height: 22, accentColor: MTEAL }} />
            </label>
            {(error || draftProblem) && <div style={{ marginTop: 10, fontSize: 13, color: error ? "#B3261E" : p.soft }}>{error || draftProblem}</div>}
            <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 10 }}>
              <PrimaryButton testId="m-coupon-save" disabled={Boolean(draftProblem) || save.isPending} onClick={() => { setError(""); save.mutate({ id: sheet.id, d }); }}>
                {save.isPending ? "Saving…" : sheet.id ? "Save changes" : "Create coupon"}
              </PrimaryButton>
              {sheet.id && (
                <>
                  <PrimaryButton outline onClick={() => toggle.mutate({ id: sheet.id!, isActive: !d.isActive }, { onSuccess: () => setD({ isActive: !d.isActive }) })}>{d.isActive ? "Turn off" : "Turn on"}</PrimaryButton>
                  <button type="button" disabled={remove.isPending} onClick={() => { if (window.confirm("Delete this coupon?")) remove.mutate(sheet.id!); }}
                    style={{ height: 44, border: "none", background: "transparent", color: "#B3261E", font: `600 15px ${MF}`, cursor: "pointer" }}>Delete coupon</button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </MobileSellerShell>
  );
}
