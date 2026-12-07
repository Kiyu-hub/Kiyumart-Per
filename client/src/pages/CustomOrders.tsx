import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocation, useRoute } from "wouter";
import { Camera, Loader2, Scissors } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { useMobileDevice } from "@/hooks/useMobileDevice";
import { SubpageShell, useSubpageDark } from "@/components/mobile/MobileSubpage";
import { goBack } from "@/lib/navigation";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { type CustomOrder, TONE_CLASS, buyerStatus, ghs, niceDate } from "@/lib/customOrders";

/** Buyer: my custom orders list (/custom-orders) and one request (/custom-orders/:id). */
const errText = (e: any) => String(e?.message || "Something went wrong").replace(/^\d{3}:\s*/, "").replace(/^\{"error":"(.*)"\}$/, "$1");

function Frame({ title, back, children }: { title: string; back: () => void; children: ReactNode }) {
  const { isMobile } = useMobileDevice();
  const isDark = useSubpageDark();
  if (isMobile) return <SubpageShell title={title} isDark={isDark} onBack={back} testId="page-custom-orders">{children}</SubpageShell>;
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="container mx-auto max-w-2xl flex-1 py-8"><h1 className="mb-4 px-6 text-2xl font-bold">{title}</h1><div className="rounded-2xl border border-border py-4">{children}</div></main>
      <Footer />
    </div>
  );
}
const Row = ({ k, v, last }: { k: string; v?: ReactNode; last?: boolean }) => v ? <div className={`flex justify-between gap-4 py-3 text-[15px] ${last ? "" : "border-b border-border"}`}><span className="text-muted-foreground">{k}</span><span className="text-right font-medium">{v}</span></div> : null;
const Label = ({ children }: { children: ReactNode }) => <p className="px-6 pb-1 pt-6 text-[13px] font-semibold text-muted-foreground">{children}</p>;

function Progress({ o }: { o: CustomOrder }) {
  const steps: Array<[string, string]> = [
    ["Request sent", niceDate(o.createdAt)],
    ["Price from the shop", o.quotedAt ? niceDate(o.quotedAt) : "They reply with a price and ready date"],
    ["You pay on KiyuMart", o.status === "paid" ? "Paid" : o.status === "quoted" ? "Waiting for you" : "Only if you accept the price"],
    ["The shop makes it", o.quoteReadyBy ? `Ready by ${niceDate(o.quoteReadyBy)}` : ""],
    ["Delivered to you", "Same delivery as any order"],
  ];
  const now = o.status === "paid" ? 3 : o.status === "quoted" ? 2 : 1;
  return (
    <div className="px-6">
      {steps.map(([t, sub], i) => (
        <div key={t} className="flex gap-3.5 py-2">
          <span className={`mt-0.5 h-5 w-5 shrink-0 rounded-full ${i < now ? "bg-primary" : i === now ? "border-2 border-primary" : "border-2 border-border"}`} />
          <span><span className={`block text-[15px] ${i > now ? "text-muted-foreground" : i === now ? "font-bold" : "font-medium"}`}>{t}</span>{sub && <span className="block text-[13px] text-muted-foreground">{sub}</span>}</span>
        </div>
      ))}
    </div>
  );
}

function List() {
  const [, navigate] = useLocation();
  const [tab, setTab] = useState<"active" | "done" | "closed">("active");
  const { data = [], isLoading } = useQuery<CustomOrder[]>({ queryKey: ["/api/custom-orders/mine"] });
  const groups = {
    active: data.filter((o) => ["sent", "needs_details", "quoted"].includes(o.status)),
    done: data.filter((o) => o.status === "paid"),
    closed: data.filter((o) => ["declined", "cancelled", "expired"].includes(o.status)),
  };
  const shown = groups[tab];
  return (
    <Frame title="My custom orders" back={() => goBack("/profile")}>
      <div className="flex gap-2 px-6 pb-2">
        {([["active", "Active"], ["done", "Paid"], ["closed", "Closed"]] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === k ? "bg-foreground text-background" : "border border-border"}`}>
            {l}{groups[k].length ? ` ${groups[k].length}` : ""}
          </button>
        ))}
      </div>
      {isLoading ? <div className="grid place-items-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        : shown.length === 0 ? (
          <div className="px-6 py-14 text-center text-muted-foreground">
            <Scissors className="mx-auto mb-3 h-7 w-7" />
            {tab === "active" ? "No custom orders yet. Shops that make pieces to measure show a \"Place a custom order\" button on their page." : "Nothing here."}
          </div>
        ) : shown.map((o, i) => {
          const [label, tone] = buyerStatus(o.status);
          return (
            <button key={o.id} type="button" onClick={() => navigate(`/custom-orders/${o.id}`)} data-testid={`custom-order-${o.id}`}
              className={`flex w-full items-center gap-3.5 px-6 py-3.5 text-left ${i < shown.length - 1 ? "border-b border-border" : ""}`}>
              {o.photos?.[0] ? <img src={o.photos[0]} alt="" className="h-[52px] w-[52px] shrink-0 rounded-xl object-cover" /> : <span className="h-[52px] w-[52px] shrink-0 rounded-xl bg-muted" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{o.piece} · {o.referenceCode}</span>
                <span className="block truncate text-[13px] text-muted-foreground">{o.store?.name}{o.neededBy ? ` · needed by ${niceDate(o.neededBy)}` : ""}</span>
              </span>
              <span className={`shrink-0 text-[13px] font-semibold ${TONE_CLASS[tone]}`}>{label}</span>
            </button>
          );
        })}
    </Frame>
  );
}

function AddDetails({ o, onDone }: { o: CustomOrder; onDone: () => void }) {
  const { toast } = useToast();
  const [measurements, setMeasurements] = useState<Record<string, string>>(o.measurements || {});
  const [extra, setExtra] = useState("");
  const [photos, setPhotos] = useState<string[]>(o.photos || []);
  const [uploading, setUploading] = useState(false);
  const save = useMutation({
    mutationFn: async () => {
      const description = extra.trim() ? `${o.description}\n\nAdded: ${extra.trim()}` : o.description;
      await apiRequest("PATCH", `/api/custom-orders/${o.id}/details`, { measurements, description, photos, unit: o.unit, usualSize: o.usualSize, helpMeasuring: o.helpMeasuring, deliveryAddress: o.deliveryAddress, deliveryCity: o.deliveryCity, deliveryPhone: o.deliveryPhone, neededBy: o.neededBy, fitNotes: o.fitNotes, forWhom: o.forWhom, occasion: o.occasion, fabric: o.fabric, colour: o.colour });
    },
    onSuccess: () => { toast({ title: "Details sent to the shop" }); onDone(); },
    onError: (e) => toast({ title: errText(e), variant: "destructive" }),
  });
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const f of Array.from(files).slice(0, 5 - photos.length)) {
        const fd = new FormData(); fd.append("file", f);
        const r = await fetch("/api/upload/image", { method: "POST", body: fd, credentials: "include" });
        const j = await r.json(); if (j?.url) setPhotos((p) => [...p, j.url].slice(0, 5));
      }
    } finally { setUploading(false); }
  };
  return (
    <div className="mx-6 mt-4 space-y-4 rounded-2xl border-[1.5px] border-primary p-4">
      <div>
        <p className="font-bold">The shop needs a few more details</p>
        {o.detailsItems?.length ? <p className="mt-1 text-sm">{o.detailsItems.join(" · ")}</p> : null}
        {o.detailsMessage ? <p className="mt-1 text-sm text-muted-foreground">"{o.detailsMessage}"</p> : null}
      </div>
      {(o.measurementNames || []).length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          {o.measurementNames!.map((m) => (
            <label key={m} className="space-y-1"><span className="block text-[13px] font-semibold">{m} ({o.unit === "cm" ? "cm" : "in"})</span>
              <input inputMode="decimal" value={measurements[m] || ""} onChange={(e) => setMeasurements({ ...measurements, [m]: e.target.value.replace(/[^\d.,]/g, "") })} className="h-11 w-full rounded-xl border border-input bg-background px-3 outline-none focus:border-primary" />
            </label>
          ))}
        </div>
      )}
      <label className="block space-y-1"><span className="text-[13px] font-semibold">Anything to add?</span>
        <textarea value={extra} onChange={(e) => setExtra(e.target.value)} className="min-h-[80px] w-full rounded-xl border border-input bg-background px-3 py-2.5 outline-none focus:border-primary" placeholder="Answer the shop here" />
      </label>
      {photos.length < 5 && (
        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-primary">{uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}Add a clearer photo
          <input type="file" accept="image/*" hidden multiple onChange={(e) => void upload(e.target.files)} />
        </label>
      )}
      <button type="button" onClick={() => save.mutate()} disabled={save.isPending || uploading} className="h-12 w-full rounded-full bg-primary font-bold text-primary-foreground disabled:opacity-60">{save.isPending ? "Sending…" : "Send details"}</button>
    </div>
  );
}

function Detail({ id }: { id: string }) {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { data: o, isLoading, refetch } = useQuery<CustomOrder & { processingFee?: number; payTotal?: number }>({ queryKey: [`/api/custom-orders/${id}`] });
  const refresh = () => { void refetch(); void queryClient.invalidateQueries({ queryKey: ["/api/custom-orders/mine"] }); };
  const accept = useMutation({
    mutationFn: async () => (await apiRequest("POST", `/api/custom-orders/${id}/accept`)).json(),
    onSuccess: (j: any) => navigate(j?.paid ? `/orders/${j.orderId}` : `/payment/${j.orderId}`),
    onError: (e) => toast({ title: errText(e), variant: "destructive" }),
  });
  const cancel = useMutation({
    mutationFn: async () => apiRequest("POST", `/api/custom-orders/${id}/cancel`),
    onSuccess: () => { toast({ title: "Closed" }); refresh(); },
    onError: (e) => toast({ title: errText(e), variant: "destructive" }),
  });
  useEffect(() => { if (o?.status === "paid" && o.orderId) void queryClient.invalidateQueries({ queryKey: ["/api/orders"] }); }, [o?.status, o?.orderId]);

  if (isLoading) return <Frame title="Custom order" back={() => goBack("/custom-orders")}><div className="grid place-items-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div></Frame>;
  if (!o) return <Frame title="Custom order" back={() => goBack("/custom-orders")}><p className="px-6 py-14 text-center text-muted-foreground">We couldn't find this custom order.</p></Frame>;
  const [label, tone] = buyerStatus(o.status);
  const sizeLine = [o.usualSize && `Size ${o.usualSize}`, ...Object.entries(o.measurements || {}).map(([k, v]) => `${k} ${v}`)].filter(Boolean).join(" · ");

  return (
    <Frame title="Custom order" back={() => goBack("/custom-orders")}>
      <div className="px-6 pt-1">
        <h2 className="text-xl font-bold">{o.piece} · {o.referenceCode}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{o.store?.name} · <span className={`font-semibold ${TONE_CLASS[tone]}`}>{label}</span></p>
      </div>

      {o.status === "quoted" && (
        <>
          <div className="mx-6 mt-4 rounded-2xl border-[1.5px] border-primary p-4" data-testid="custom-order-price">
            <p className="text-[13px] font-semibold text-muted-foreground">The shop's price</p>
            <p className="mt-1 text-3xl font-extrabold">{ghs(o.quotePrice)}</p>
            {o.quoteReadyBy && <p className="mt-1.5 text-sm">Ready by <b>{niceDate(o.quoteReadyBy)}</b> · then delivery</p>}
            {o.quoteNote && <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">"{o.quoteNote}"</p>}
          </div>
          <div className="px-6 pt-2">
            <Row k="Piece price" v={ghs(o.quotePrice)} />
            <Row k="Delivery" v={Number(o.quoteDeliveryFee || 0) > 0 ? ghs(o.quoteDeliveryFee) : "Included"} />
            <Row k="Paystack (charges)" v={ghs(o.processingFee)} />
            <Row k="Total" v={<b>{ghs(o.payTotal)}</b>} last />
          </div>
          <div className="flex gap-2.5 px-6 pt-3">
            <button type="button" onClick={() => cancel.mutate()} disabled={cancel.isPending} className="h-12 flex-1 rounded-full border-[1.5px] border-border font-semibold">No thanks</button>
            <button type="button" onClick={() => accept.mutate()} disabled={accept.isPending} data-testid="button-pay-custom" className="h-12 flex-[2] rounded-full bg-primary font-bold text-primary-foreground disabled:opacity-60">{accept.isPending ? "Opening payment…" : `Pay ${ghs(o.payTotal)}`}</button>
          </div>
          {o.quoteExpiresAt && <p className="px-6 pt-3 text-[13px] text-muted-foreground">The price is held until {niceDate(o.quoteExpiresAt)}. Paying turns this into a normal order you can track.</p>}
        </>
      )}

      {o.status === "needs_details" && <AddDetails o={o} onDone={refresh} />}

      {o.status === "paid" && o.orderId && (
        <div className="px-6 pt-4"><button type="button" onClick={() => navigate(`/orders/${o.orderId}`)} className="h-12 w-full rounded-full bg-primary font-bold text-primary-foreground">Track this order</button></div>
      )}
      {o.status === "declined" && <p className="mx-6 mt-4 rounded-2xl bg-muted p-3.5 text-sm">The shop can't make this one{o.declineReason ? `: "${o.declineReason}"` : "."} Try another shop that makes it.</p>}
      {o.status === "expired" && <p className="mx-6 mt-4 rounded-2xl bg-muted p-3.5 text-sm">This request closed because {o.quotePrice ? "the price wasn't accepted in time" : "the shop didn't reply in time"}. You can send a new one from the shop's page.</p>}

      {!["declined", "cancelled", "expired"].includes(o.status) && <><Label>Progress</Label><Progress o={o} /></>}

      <Label>What you asked for</Label>
      <div className="flex gap-2.5 overflow-x-auto px-6">{o.photos.map((src) => <img key={src} src={src} alt="" className="h-24 w-[78px] shrink-0 rounded-xl object-cover" />)}</div>
      <p className="px-6 pt-2.5 text-[15px] leading-relaxed whitespace-pre-line">{o.description}</p>
      <div className="px-6">
        <Row k="Piece" v={[o.piece, o.forWhom, o.occasion].filter(Boolean).join(" · ")} />
        <Row k="Fabric" v={[o.fabric === "buyer" ? "I'll bring it" : "Shop provides", o.colour].filter(Boolean).join(" · ")} />
        <Row k={`Size${Object.keys(o.measurements || {}).length ? ` (${o.unit === "cm" ? "cm" : "in"})` : ""}`} v={sizeLine || (o.helpMeasuring ? "Shop will help me measure" : "Not given")} />
        <Row k="Needed by" v={niceDate(o.neededBy)} />
        <Row k="Deliver to" v={[o.deliveryAddress, o.deliveryCity].filter(Boolean).join(", ")} last />
      </div>
      {["sent", "needs_details"].includes(o.status) && (
        <div className="px-6 pt-4"><button type="button" onClick={() => cancel.mutate()} disabled={cancel.isPending} className="h-12 w-full rounded-full border-[1.5px] border-border font-semibold text-destructive">Withdraw this request</button></div>
      )}
    </Frame>
  );
}

export default function CustomOrders() {
  const [isDetail, params] = useRoute("/custom-orders/:id");
  return isDetail && params?.id ? <Detail id={params.id} /> : <List />;
}
