import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocation, useRoute } from "wouter";
import { Loader2, Plus, Scissors, Settings, ShieldCheck, X } from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { type CustomOrder, TONE_CLASS, ghs, niceDate, sellerStatus } from "@/lib/customOrders";

/**
 * Seller: custom orders (approved design, 6 Dec 2026).
 *  /seller/custom-orders            requests list
 *  /seller/custom-orders/settings   turn on + the shop's own pieces and measurements
 *  /seller/custom-orders/:id        one request: send a price, ask for details, can't make it
 */
type Settings = { enabled: boolean; pieces: string[]; measurements: string[]; minDays?: number | null; maxDays?: number | null; startingPrice?: number | null; note?: string | null };
const errText = (e: any) => String(e?.message || "Something went wrong").replace(/^\d{3}:\s*/, "").replace(/^\{"error":"(.*)"\}$/, "$1");
const Row = ({ k, v, last }: { k: string; v?: ReactNode; last?: boolean }) => v ? <div className={`flex justify-between gap-4 py-3 text-[15px] ${last ? "" : "border-b border-border"}`}><span className="text-muted-foreground">{k}</span><span className="text-right font-medium">{v}</span></div> : null;
const Label = ({ children }: { children: ReactNode }) => <p className="pb-1 pt-6 text-[13px] font-semibold text-muted-foreground">{children}</p>;
const inputCls = "h-12 w-full rounded-xl border border-input bg-background px-3.5 text-base outline-none focus:border-primary";

function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/40 md:items-center" onClick={onClose} role="presentation">
      <div role="dialog" data-fullscreen="" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-background pb-[max(20px,env(safe-area-inset-bottom))] md:rounded-3xl">
        <div className="mx-auto mt-2.5 h-1 w-10 rounded bg-muted md:hidden" />
        <div className="flex items-center justify-between px-6 pt-4"><h2 className="text-lg font-bold">{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full hover:bg-muted"><X className="h-5 w-5" /></button></div>
        <div className="space-y-4 px-6 pt-3">{children}</div>
      </div>
    </div>
  );
}

/** Type a name, press Add. Only what the shop adds is shown to buyers. */
function OwnList({ label, hint, placeholder, items, onChange, testId }: { label: string; hint: string; placeholder: string; items: string[]; onChange: (v: string[]) => void; testId: string }) {
  const [text, setText] = useState("");
  const add = () => {
    const parts = text.split(",").map((t) => t.replace(/\s+/g, " ").trim().slice(0, 40)).filter(Boolean);
    const next = [...items];
    for (const p of parts) if (!next.some((x) => x.toLowerCase() === p.toLowerCase())) next.push(p);
    onChange(next.slice(0, 30)); setText("");
  };
  return (
    <div className="space-y-2" data-testid={testId}>
      <div className="text-sm font-semibold">{label}</div>
      <div className="flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} placeholder={placeholder} className={inputCls} data-testid={`${testId}-input`} />
        <button type="button" onClick={add} disabled={!text.trim()} className="flex h-12 shrink-0 items-center gap-1 rounded-xl border-[1.5px] border-primary px-4 font-semibold text-primary disabled:opacity-40" data-testid={`${testId}-add`}><Plus className="h-4 w-4" />Add</button>
      </div>
      {items.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {items.map((p) => (
            <span key={p} className="inline-flex items-center gap-1.5 rounded-full border border-primary bg-primary/10 py-1.5 pl-3.5 pr-1.5 text-sm font-semibold text-primary">
              {p}<button type="button" aria-label={`Remove ${p}`} onClick={() => onChange(items.filter((x) => x !== p))} className="grid h-6 w-6 place-items-center rounded-full hover:bg-primary/15"><X className="h-3.5 w-3.5" /></button>
            </span>
          ))}
        </div>
      ) : <p className="text-[12.5px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function SettingsPage() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { data, isLoading } = useQuery<Settings>({ queryKey: ["/api/seller/custom-order-settings"] });
  const [s, setS] = useState<Settings>({ enabled: false, pieces: [], measurements: [] });
  useEffect(() => { if (data) setS({ ...data, pieces: data.pieces || [], measurements: data.measurements || [] }); }, [data]);
  const save = useMutation({
    mutationFn: async () => (await apiRequest("PUT", "/api/seller/custom-order-settings", s)).json(),
    onSuccess: (saved: Settings) => {
      queryClient.setQueryData(["/api/seller/custom-order-settings"], saved);
      toast({ title: saved.enabled ? "Custom orders are on" : "Saved", description: saved.enabled ? "Buyers now see \"Place a custom order\" on your shop page." : undefined });
      navigate("/seller/custom-orders");
    },
    onError: (e) => toast({ title: errText(e), variant: "destructive" }),
  });
  const num = (v: any) => (v === null || v === undefined ? "" : String(v));
  if (isLoading) return <div className="grid place-items-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  return (
    <div className="mx-auto max-w-xl space-y-5 px-1 pb-10" data-testid="custom-order-settings">
      <label className="flex items-center gap-3.5 border-b border-border py-3">
        <Scissors className="h-5 w-5 text-foreground" />
        <span className="flex-1"><span className="block text-[15px] font-semibold">Take custom orders</span><span className="block text-[13px] text-muted-foreground">Shows "Place a custom order" on your shop page</span></span>
        <button type="button" role="switch" aria-checked={s.enabled} onClick={() => setS({ ...s, enabled: !s.enabled })} data-testid="switch-custom-orders"
          className={`relative h-7 w-12 rounded-full transition ${s.enabled ? "bg-primary" : "bg-muted"}`}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${s.enabled ? "left-6" : "left-1"}`} /></button>
      </label>
      <OwnList label="Pieces you make" placeholder="Type a piece, e.g. Kaba and slit" hint="Add each piece you make. Buyers can only choose from what you add here." items={s.pieces} onChange={(pieces) => setS({ ...s, pieces })} testId="own-pieces" />
      <OwnList label="Measurements you need" placeholder="Type a measurement, e.g. Bust" hint="Add the measurements you need from buyers. Leave empty if you'll measure them yourself." items={s.measurements} onChange={(measurements) => setS({ ...s, measurements })} testId="own-measurements" />
      <div className="space-y-2">
        <div className="text-sm font-semibold">Usual making time <span className="font-normal text-muted-foreground">(optional)</span></div>
        <div className="flex gap-2.5">
          <label className="flex h-12 flex-1 items-center rounded-xl border border-input px-3.5 focus-within:border-primary"><input inputMode="numeric" value={num(s.minDays)} onChange={(e) => setS({ ...s, minDays: e.target.value ? Number(e.target.value.replace(/\D/g, "")) : null })} className="w-full bg-transparent text-base outline-none" placeholder="7" /><span className="whitespace-nowrap text-sm text-muted-foreground">days min</span></label>
          <label className="flex h-12 flex-1 items-center rounded-xl border border-input px-3.5 focus-within:border-primary"><input inputMode="numeric" value={num(s.maxDays)} onChange={(e) => setS({ ...s, maxDays: e.target.value ? Number(e.target.value.replace(/\D/g, "")) : null })} className="w-full bg-transparent text-base outline-none" placeholder="14" /><span className="whitespace-nowrap text-sm text-muted-foreground">days max</span></label>
        </div>
      </div>
      <div className="space-y-2">
        <div className="text-sm font-semibold">Prices start from <span className="font-normal text-muted-foreground">(optional)</span></div>
        <label className="flex h-12 items-center rounded-xl border border-input px-3.5 focus-within:border-primary"><span className="mr-1.5 text-muted-foreground">GH₵</span><input inputMode="decimal" value={num(s.startingPrice)} onChange={(e) => setS({ ...s, startingPrice: e.target.value ? Number(e.target.value.replace(/[^\d.]/g, "")) : null })} className="w-full bg-transparent text-base outline-none" placeholder="0" /></label>
        <p className="text-[12.5px] text-muted-foreground">Shown on your shop so buyers know what to expect.</p>
      </div>
      <div className="space-y-2">
        <div className="text-sm font-semibold">Note to buyers <span className="font-normal text-muted-foreground">(optional)</span></div>
        <textarea value={s.note || ""} onChange={(e) => setS({ ...s, note: e.target.value })} className="min-h-[88px] w-full rounded-xl border border-input bg-background px-3.5 py-3 text-base outline-none focus:border-primary" placeholder="For example: send clear photos" />
      </div>
      <button type="button" onClick={() => save.mutate()} disabled={save.isPending} className="h-12 w-full rounded-full bg-primary font-bold text-primary-foreground disabled:opacity-60" data-testid="button-save-custom-settings">{save.isPending ? "Saving…" : "Save"}</button>
      <p className="flex gap-2 text-[13px] text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0" />Buyers never see your phone number. Questions and prices stay inside the request on KiyuMart.</p>
    </div>
  );
}

function ListPage() {
  const [, navigate] = useLocation();
  const [tab, setTab] = useState<"new" | "sent" | "making" | "closed">("new");
  const { data = [], isLoading } = useQuery<CustomOrder[]>({ queryKey: ["/api/seller/custom-orders"] });
  const { data: settings } = useQuery<Settings>({ queryKey: ["/api/seller/custom-order-settings"] });
  const groups = useMemo(() => ({
    new: data.filter((o) => o.status === "sent"),
    sent: data.filter((o) => o.status === "quoted" || o.status === "needs_details"),
    making: data.filter((o) => o.status === "paid"),
    closed: data.filter((o) => ["declined", "cancelled", "expired"].includes(o.status)),
  }), [data]);
  const shown = groups[tab];
  return (
    <div className="mx-auto max-w-3xl pb-10">
      <div className="flex items-center justify-between gap-3 pb-3">
        <p className="text-sm">{settings?.enabled ? <span className="font-semibold text-green-600 dark:text-green-400">On · buyers can send requests</span> : <span className="text-muted-foreground">Off · buyers can't send requests</span>}</p>
        <button type="button" onClick={() => navigate("/seller/custom-orders/settings")} className="flex h-10 items-center gap-1.5 rounded-full border border-border px-4 text-sm font-semibold" data-testid="button-custom-settings"><Settings className="h-4 w-4" />Settings</button>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-2">
        {([["new", "New"], ["sent", "Price sent"], ["making", "Paid"], ["closed", "Closed"]] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${tab === k ? "bg-foreground text-background" : "border border-border"}`}>{l}{groups[k].length ? ` ${groups[k].length}` : ""}</button>
        ))}
      </div>
      {isLoading ? <div className="grid place-items-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        : shown.length === 0 ? (
          <div className="py-14 text-center text-muted-foreground">
            <Scissors className="mx-auto mb-3 h-7 w-7" />
            {settings?.enabled ? "No requests here yet." : "Turn on custom orders in Settings and add the pieces you make. Buyers will see \"Place a custom order\" on your shop."}
          </div>
        ) : shown.map((o, i) => {
          const [label, tone] = sellerStatus(o.status);
          return (
            <button key={o.id} type="button" onClick={() => navigate(`/seller/custom-orders/${o.id}`)} data-testid={`seller-custom-order-${o.id}`}
              className={`flex w-full items-center gap-3.5 py-3.5 text-left ${i < shown.length - 1 ? "border-b border-border" : ""}`}>
              {o.photos?.[0] ? <img src={o.photos[0]} alt="" className="h-[52px] w-[52px] shrink-0 rounded-xl object-cover" /> : <span className="h-[52px] w-[52px] shrink-0 rounded-xl bg-muted" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{o.piece} · {o.referenceCode}</span>
                <span className="block truncate text-[13px] text-muted-foreground">{o.buyerName}{o.neededBy ? ` · needed by ${niceDate(o.neededBy)}` : ""}</span>
              </span>
              <span className={`shrink-0 text-[13px] font-semibold ${TONE_CLASS[tone]}`}>{label}</span>
            </button>
          );
        })}
      <p className="pt-4 text-[13px] text-muted-foreground">Reply within a day so buyers don't wait. Requests you don't answer in 3 days close by themselves.</p>
    </div>
  );
}

function DetailPage({ id }: { id: string }) {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { data: o, isLoading, refetch } = useQuery<CustomOrder>({ queryKey: [`/api/custom-orders/${id}`] });
  const [sheet, setSheet] = useState<null | "price" | "ask" | "decline">(null);
  const [price, setPrice] = useState(""); const [fee, setFee] = useState(""); const [readyBy, setReadyBy] = useState(""); const [note, setNote] = useState("");
  const [askItems, setAskItems] = useState<string[]>([]); const [askText, setAskText] = useState(""); const [askMsg, setAskMsg] = useState("");
  const [reason, setReason] = useState("");
  const minDate = useMemo(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10), []);
  const done = (title: string) => { toast({ title }); setSheet(null); void refetch(); void queryClient.invalidateQueries({ queryKey: ["/api/seller/custom-orders"] }); };
  const quote = useMutation({ mutationFn: () => apiRequest("POST", `/api/custom-orders/${id}/quote`, { price, deliveryFee: fee || 0, readyBy, note }), onSuccess: () => done("Price sent to the buyer"), onError: (e) => toast({ title: errText(e), variant: "destructive" }) });
  const ask = useMutation({ mutationFn: () => apiRequest("POST", `/api/custom-orders/${id}/ask`, { items: askItems, message: askMsg }), onSuccess: () => done("Sent to the buyer"), onError: (e) => toast({ title: errText(e), variant: "destructive" }) });
  const decline = useMutation({ mutationFn: () => apiRequest("POST", `/api/custom-orders/${id}/decline`, { reason }), onSuccess: () => done("The buyer has been told"), onError: (e) => toast({ title: errText(e), variant: "destructive" }) });

  if (isLoading) return <div className="grid place-items-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (!o) return <p className="py-14 text-center text-muted-foreground">We couldn't find this request.</p>;
  const [label, tone] = sellerStatus(o.status);
  const open = ["sent", "needs_details", "quoted"].includes(o.status);
  const unit = o.unit === "cm" ? "cm" : "inches";
  const missing = (o.measurementNames || []);

  return (
    <div className="mx-auto max-w-2xl pb-10" data-testid="seller-custom-order">
      <h2 className="text-xl font-bold">{o.piece} · {o.referenceCode}</h2>
      <p className="mt-1 text-sm text-muted-foreground">From {o.buyerName} · {niceDate(o.createdAt)} · <span className={`font-semibold ${TONE_CLASS[tone]}`}>{label}</span></p>
      {o.status === "quoted" && <p className="mt-3 rounded-2xl bg-muted p-3.5 text-sm">You sent <b>{ghs(o.quotePrice)}</b>{Number(o.quoteDeliveryFee) > 0 ? ` + ${ghs(o.quoteDeliveryFee)} delivery` : ""}, ready by {niceDate(o.quoteReadyBy)}. Waiting for the buyer to pay.</p>}
      {o.status === "needs_details" && <p className="mt-3 rounded-2xl bg-muted p-3.5 text-sm">You asked for: {[...(o.detailsItems || []), o.detailsMessage].filter(Boolean).join(" · ")}. Waiting for the buyer.</p>}
      {o.status === "paid" && o.orderId && <button type="button" onClick={() => navigate(`/seller/orders/${o.orderId}`)} className="mt-4 h-12 w-full rounded-full bg-primary font-bold text-primary-foreground">Open the order</button>}

      <Label>Style photos</Label>
      <div className="flex gap-2.5 overflow-x-auto">{o.photos.map((src) => <a key={src} href={src} target="_blank" rel="noreferrer"><img src={src} alt="" className="h-28 w-[90px] shrink-0 rounded-xl object-cover" /></a>)}</div>
      <p className="pt-3 text-[15px] leading-relaxed whitespace-pre-line">{o.description}</p>
      <div>
        <Row k="Piece" v={[o.piece, o.forWhom, o.occasion].filter(Boolean).join(" · ")} />
        <Row k="Fabric" v={[o.fabric === "buyer" ? "Buyer brings it" : "You provide", o.colour].filter(Boolean).join(" · ")} />
        <Row k="Needed by" v={niceDate(o.neededBy) || "No date given"} />
        <Row k="Deliver to" v={o.deliveryArea || "Given after payment"} last />
      </div>
      <Label>Measurements ({unit})</Label>
      <div>
        <Row k="Usual size" v={o.usualSize || "Not given"} />
        {Object.entries(o.measurements || {}).map(([k, v]) => <Row key={k} k={k} v={v} />)}
        {o.helpMeasuring && <Row k="Help" v="Buyer needs help measuring" />}
        {o.fitNotes && <Row k="Fit notes" v={o.fitNotes} last />}
      </div>

      {open && (
        <div className="space-y-2.5 pt-6">
          <button type="button" onClick={() => setSheet("price")} className="h-12 w-full rounded-full bg-primary font-bold text-primary-foreground" data-testid="button-send-price">{o.status === "quoted" ? "Change the price" : "Send a price"}</button>
          <div className="flex gap-2.5">
            <button type="button" onClick={() => setSheet("ask")} className="h-12 flex-1 rounded-full border-[1.5px] border-border font-semibold">Ask for details</button>
            <button type="button" onClick={() => setSheet("decline")} className="h-12 flex-1 rounded-full border-[1.5px] border-red-200 font-semibold text-red-700 dark:border-red-900 dark:text-red-400">Can't make it</button>
          </div>
        </div>
      )}
      <p className="flex gap-2 pt-5 text-[13px] text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0" />The buyer's phone and full address show only after they pay, like any order.</p>

      <Sheet open={sheet === "price"} onClose={() => setSheet(null)} title="Send a price">
        <label className="block space-y-1.5"><span className="text-sm font-semibold">Price for this piece</span>
          <span className="flex h-12 items-center rounded-xl border-[1.5px] border-primary px-3.5"><span className="mr-1.5 text-muted-foreground">GH₵</span><input inputMode="decimal" autoFocus value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))} className="w-full bg-transparent text-xl font-bold outline-none" data-testid="input-quote-price" /></span>
          <span className="block text-[12.5px] text-muted-foreground">Include fabric if you're providing it.</span>
        </label>
        <label className="block space-y-1.5"><span className="text-sm font-semibold">Delivery fee <span className="font-normal text-muted-foreground">(optional)</span></span>
          <span className="flex h-12 items-center rounded-xl border border-input px-3.5"><span className="mr-1.5 text-muted-foreground">GH₵</span><input inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value.replace(/[^\d.]/g, ""))} className="w-full bg-transparent text-base outline-none" placeholder="0" /></span>
        </label>
        <label className="block space-y-1.5"><span className="text-sm font-semibold">Ready by</span><input type="date" min={minDate} value={readyBy} onChange={(e) => setReadyBy(e.target.value)} className={inputCls} data-testid="input-ready-by" /></label>
        <label className="block space-y-1.5"><span className="text-sm font-semibold">Note to the buyer <span className="font-normal text-muted-foreground">(optional)</span></span><textarea value={note} onChange={(e) => setNote(e.target.value)} className="min-h-[80px] w-full rounded-xl border border-input bg-background px-3.5 py-2.5 outline-none focus:border-primary" placeholder="What's included, any changes you'll make" /></label>
        <p className="text-[13px] text-muted-foreground">KiyuMart's usual commission applies, the same as your other orders. The buyer pays a small payment fee on top.</p>
        <button type="button" onClick={() => quote.mutate()} disabled={quote.isPending} className="h-12 w-full rounded-full bg-primary font-bold text-primary-foreground disabled:opacity-60" data-testid="button-quote-send">{quote.isPending ? "Sending…" : "Send price"}</button>
      </Sheet>

      <Sheet open={sheet === "ask"} onClose={() => setSheet(null)} title="Ask for details">
        <div className="space-y-2"><span className="text-sm font-semibold">What do you need?</span>
          <div className="flex flex-wrap gap-2">
            {["Clearer photo", ...missing.filter((m) => !(o.measurements || {})[m]), "Something else"].map((t) => (
              <button key={t} type="button" onClick={() => setAskItems(askItems.includes(t) ? askItems.filter((x) => x !== t) : [...askItems, t])} className={`rounded-full border px-3.5 py-2 text-sm font-semibold ${askItems.includes(t) ? "border-primary bg-primary/10 text-primary" : "border-border"}`}>{t}</button>
            ))}
            {askItems.filter((t) => !["Clearer photo", "Something else", ...missing].includes(t)).map((t) => <span key={t} className="rounded-full border border-primary bg-primary/10 px-3.5 py-2 text-sm font-semibold text-primary">{t}</span>)}
          </div>
          <div className="flex gap-2"><input value={askText} onChange={(e) => setAskText(e.target.value)} className={inputCls} placeholder="Add your own, e.g. Arm round" /><button type="button" disabled={!askText.trim()} onClick={() => { setAskItems([...askItems, askText.trim().slice(0, 40)]); setAskText(""); }} className="h-12 shrink-0 rounded-xl border-[1.5px] border-primary px-4 font-semibold text-primary disabled:opacity-40">Add</button></div>
        </div>
        <label className="block space-y-1.5"><span className="text-sm font-semibold">Message <span className="font-normal text-muted-foreground">(optional)</span></span><textarea value={askMsg} onChange={(e) => setAskMsg(e.target.value)} className="min-h-[80px] w-full rounded-xl border border-input bg-background px-3.5 py-2.5 outline-none focus:border-primary" /></label>
        <button type="button" onClick={() => ask.mutate()} disabled={ask.isPending} className="h-12 w-full rounded-full bg-primary font-bold text-primary-foreground disabled:opacity-60">{ask.isPending ? "Sending…" : "Send to buyer"}</button>
        <p className="text-[13px] text-muted-foreground">Phone numbers and links are removed from messages.</p>
      </Sheet>

      <Sheet open={sheet === "decline"} onClose={() => setSheet(null)} title="Can't make it">
        <label className="block space-y-1.5"><span className="text-sm font-semibold">Reason <span className="font-normal text-muted-foreground">(optional)</span></span><textarea value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-[80px] w-full rounded-xl border border-input bg-background px-3.5 py-2.5 outline-none focus:border-primary" placeholder="For example: fully booked until January" /></label>
        <button type="button" onClick={() => decline.mutate()} disabled={decline.isPending} className="h-12 w-full rounded-full bg-red-600 font-bold text-white disabled:opacity-60">{decline.isPending ? "Sending…" : "Tell the buyer"}</button>
      </Sheet>
    </div>
  );
}

export default function SellerCustomOrders() {
  const [isSettings] = useRoute("/seller/custom-orders/settings");
  const [isDetail, params] = useRoute("/seller/custom-orders/:id");
  const desktopTitle = isSettings ? "Custom order settings" : isDetail ? "Custom order" : "Custom orders";
  return (
    <DashboardLayout role="seller">
      <div data-phone-native="">
        <h1 className="mb-4 hidden text-2xl font-bold md:block">{desktopTitle}</h1>
        {isSettings ? <SettingsPage /> : isDetail && params?.id ? <DetailPage id={params.id} /> : <ListPage />}
      </div>
    </DashboardLayout>
  );
}
