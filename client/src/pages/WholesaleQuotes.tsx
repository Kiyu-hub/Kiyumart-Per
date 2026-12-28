import { useMemo, useState } from "react";
import { useLocation, useRoute } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Loader2, PackageCheck, ShieldCheck } from "lucide-react";
import DashboardLayout from "@/components/DashboardLayout";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

type Quote = {
  id: string;
  referenceCode: string;
  status: "sent" | "quoted" | "paid" | "declined" | "cancelled" | "expired";
  quantity: number;
  selectedColor?: string | null;
  selectedSize?: string | null;
  buyerNote?: string | null;
  quotePrice?: string | null;
  quoteDeliveryFee?: string | null;
  quoteNote?: string | null;
  quoteExpiresAt?: string | null;
  declineReason?: string | null;
  orderId?: string | null;
  createdAt: string;
  buyerName?: string | null;
  storeName?: string | null;
  store?: { id: string; name: string; logo?: string | null } | null;
  product: { id: string; name: string; images: string[]; price: string; stock: number } | null;
  processingFee?: number;
  payTotal?: number;
};

const money = (value: number | string | null | undefined) => `GH₵${Number(value || 0).toFixed(2)}`;
const date = (value?: string | null) => value ? new Date(value).toLocaleDateString() : "";
const statusLabel: Record<Quote["status"], string> = {
  sent: "Awaiting seller",
  quoted: "Quote received",
  paid: "Paid",
  declined: "Declined",
  cancelled: "Closed",
  expired: "Expired",
};
const inputClass = "h-12 w-full rounded-xl border border-input bg-background px-3.5 text-base outline-none focus:border-primary";
const textError = (error: any) => String(error?.message || "Something went wrong").replace(/^\d{3}:\s*/, "");

function QuoteList({ seller }: { seller: boolean }) {
  const [, navigate] = useLocation();
  const [tab, setTab] = useState<"open" | "done" | "closed">("open");
  const queryKey = seller ? ["/api/seller/wholesale-quotes"] : ["/api/wholesale-quotes/mine"];
  const { data = [], isLoading, isError, error } = useQuery<Quote[]>({ queryKey });
  const groups = useMemo(() => ({
    open: data.filter((quote) => ["sent", "quoted"].includes(quote.status)),
    done: data.filter((quote) => quote.status === "paid"),
    closed: data.filter((quote) => ["declined", "cancelled", "expired"].includes(quote.status)),
  }), [data]);
  const shown = groups[tab];
  return (
    <div className="mx-auto max-w-3xl pb-10">
      <div className="mb-4 flex gap-2 overflow-x-auto">
        {([["open", "Open"], ["done", "Paid"], ["closed", "Closed"]] as const).map(([key, label]) => (
          <button key={key} type="button" onClick={() => setTab(key)}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${tab === key ? "bg-foreground text-background" : "border border-border"}`}>
            {label}{groups[key].length ? ` ${groups[key].length}` : ""}
          </button>
        ))}
      </div>
      {isLoading ? <div className="grid place-items-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        : isError ? <p role="alert" className="py-12 text-center text-destructive">{textError(error)}</p>
        : shown.length === 0 ? (
          <div className="rounded-2xl border border-border py-14 text-center text-muted-foreground">
            <PackageCheck className="mx-auto mb-3 h-7 w-7" />
            {seller ? "No wholesale requests here yet." : "You haven't requested a wholesale quote yet."}
          </div>
        ) : shown.map((quote, index) => (
          <button key={quote.id} type="button" onClick={() => navigate(`${seller ? "/seller" : ""}/wholesale-quotes/${quote.id}`)}
            className={`flex w-full items-center gap-3.5 py-3.5 text-left ${index < shown.length - 1 ? "border-b border-border" : ""}`}>
            {quote.product?.images?.[0]
              ? <img src={quote.product.images[0]} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
              : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-muted"><PackageCheck className="h-5 w-5" /></span>}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold">{quote.quantity} × {quote.product?.name || "Product"} · {quote.referenceCode}</span>
              <span className="block truncate text-[13px] text-muted-foreground">{seller ? quote.buyerName : quote.store?.name || quote.storeName}{quote.quotePrice ? ` · ${money(quote.quotePrice)}` : ""}</span>
            </span>
            <span className={`shrink-0 text-[13px] font-semibold ${quote.status === "paid" ? "text-green-600" : quote.status === "declined" || quote.status === "expired" ? "text-muted-foreground" : "text-primary"}`}>
              {statusLabel[quote.status]}
            </span>
          </button>
        ))}
    </div>
  );
}

function QuoteDetail({ id, seller }: { id: string; seller: boolean }) {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const { data: quote, isLoading, isError, error, refetch } = useQuery<Quote>({ queryKey: [`/api/wholesale-quotes/${id}`] });
  const [quotePrice, setQuotePrice] = useState("");
  const [deliveryFee, setDeliveryFee] = useState("0");
  const [quoteNote, setQuoteNote] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryCity, setDeliveryCity] = useState("");
  const [deliveryPhone, setDeliveryPhone] = useState("");
  const listKey = seller ? ["/api/seller/wholesale-quotes"] : ["/api/wholesale-quotes/mine"];
  const refresh = (message: string) => {
    toast({ title: message });
    void refetch();
    void queryClient.invalidateQueries({ queryKey: listKey });
  };
  const quoteMutation = useMutation({
    mutationFn: () => apiRequest("POST", `/api/wholesale-quotes/${id}/quote`, { quotePrice, deliveryFee, quoteNote }),
    onSuccess: () => refresh("Quote sent to buyer"),
    onError: (error) => toast({ title: textError(error), variant: "destructive" }),
  });
  const declineMutation = useMutation({
    mutationFn: () => apiRequest("POST", `/api/wholesale-quotes/${id}/decline`, {}),
    onSuccess: () => refresh("Request declined"),
    onError: (error) => toast({ title: textError(error), variant: "destructive" }),
  });
  const cancelMutation = useMutation({
    mutationFn: () => apiRequest("POST", `/api/wholesale-quotes/${id}/cancel`, {}),
    onSuccess: () => refresh("Request closed"),
    onError: (error) => toast({ title: textError(error), variant: "destructive" }),
  });
  const acceptMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", `/api/wholesale-quotes/${id}/accept`, { deliveryAddress, deliveryCity, deliveryPhone });
      return response.json();
    },
    onSuccess: (result) => navigate(`/payment/${result.orderId}`),
    onError: (error) => toast({ title: textError(error), variant: "destructive" }),
  });

  if (isLoading) return <div className="grid place-items-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  if (isError) return <p role="alert" className="py-14 text-center text-destructive">{textError(error)}</p>;
  if (!quote) return <p className="py-14 text-center text-muted-foreground">We couldn't find this quote request.</p>;
  const status = statusLabel[quote.status];
  const canReply = seller && ["sent", "expired"].includes(quote.status) && !quote.orderId;
  const canAccept = !seller && quote.status === "quoted";

  return (
    <div className="mx-auto max-w-2xl pb-10">
      <button type="button" onClick={() => navigate(seller ? "/seller/wholesale-quotes" : "/wholesale-quotes")}
        className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> All wholesale quotes
      </button>
      <div className="flex items-start gap-3">
        {quote.product?.images?.[0] && <img src={quote.product.images[0]} alt="" className="h-16 w-16 rounded-xl object-cover" />}
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold">{quote.product?.name || "Wholesale product"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{quote.referenceCode} · {quote.quantity} items · {date(quote.createdAt)}</p>
          {(quote.selectedColor || quote.selectedSize) && <p className="mt-1 text-sm text-muted-foreground">Options: {[quote.selectedColor, quote.selectedSize].filter(Boolean).join(" / ")}</p>}
          <p className="mt-1 text-sm font-semibold text-primary">{seller ? `From ${quote.buyerName || "buyer"}` : quote.store?.name || quote.storeName} · {status}</p>
        </div>
      </div>
      {quote.buyerNote && <div className="mt-4 rounded-xl bg-muted p-3.5 text-sm whitespace-pre-wrap">{quote.buyerNote}</div>}

      {quote.status === "quoted" && (
        <div className="mt-5 rounded-2xl border border-primary/30 p-4">
          <p className="text-sm font-semibold text-muted-foreground">Seller's total price for {quote.quantity} items</p>
          <p className="mt-1 text-3xl font-extrabold">{money(quote.quotePrice)}</p>
          {quote.quoteNote && <p className="mt-2 text-sm text-muted-foreground whitespace-pre-wrap">{quote.quoteNote}</p>}
          {quote.quoteExpiresAt && <p className="mt-2 text-xs text-muted-foreground">Quote valid until {date(quote.quoteExpiresAt)}.</p>}
        </div>
      )}
      {seller && quote.status === "quoted" && <div className="mt-4 rounded-xl bg-muted p-3.5 text-sm">You quoted {money(quote.quotePrice)} for {quote.quantity} items{Number(quote.quoteDeliveryFee) > 0 ? `, plus ${money(quote.quoteDeliveryFee)} delivery` : ""}. Waiting for the buyer.</div>}
      {quote.status === "paid" && quote.orderId && (
        <button type="button" onClick={() => navigate(seller ? `/seller/orders/${quote.orderId}` : `/orders/${quote.orderId}`)}
          className="mt-5 h-12 w-full rounded-full bg-primary font-bold text-primary-foreground">{seller ? "Open the order" : "Track this order"}</button>
      )}
      {!seller && quote.status === "declined" && <p className="mt-4 rounded-xl bg-muted p-3.5 text-sm">The seller declined this request{quote.declineReason ? `: ${quote.declineReason}` : "."}</p>}

      {canReply && (
        <div className="mt-6 space-y-3 rounded-2xl border border-border p-4">
          <h3 className="font-bold">Send a total quote</h3>
          <p className="text-sm text-muted-foreground">Quote one total for all {quote.quantity} items. Delivery is entered separately.</p>
          <label className="block space-y-1.5"><span className="text-sm font-semibold">Product total</span>
            <span className="flex h-12 items-center rounded-xl border border-input px-3.5"><span className="mr-2 text-muted-foreground">GH₵</span><input inputMode="decimal" value={quotePrice} onChange={(event) => setQuotePrice(event.target.value.replace(/[^\d.]/g, ""))} className="w-full bg-transparent text-lg font-bold outline-none" data-testid="input-wholesale-quote-price" /></span>
          </label>
          <label className="block space-y-1.5"><span className="text-sm font-semibold">Delivery fee</span>
            <span className="flex h-12 items-center rounded-xl border border-input px-3.5"><span className="mr-2 text-muted-foreground">GH₵</span><input inputMode="decimal" value={deliveryFee} onChange={(event) => setDeliveryFee(event.target.value.replace(/[^\d.]/g, ""))} className="w-full bg-transparent outline-none" data-testid="input-wholesale-delivery-fee" /></span>
          </label>
          <label className="block space-y-1.5"><span className="text-sm font-semibold">Note <span className="font-normal text-muted-foreground">(optional)</span></span>
            <textarea value={quoteNote} maxLength={500} onChange={(event) => setQuoteNote(event.target.value)} className="min-h-20 w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm outline-none focus:border-primary" />
          </label>
          <button type="button" onClick={() => quoteMutation.mutate()} disabled={quoteMutation.isPending || !quotePrice}
            className="h-12 w-full rounded-full bg-primary font-bold text-primary-foreground disabled:opacity-60">{quoteMutation.isPending ? "Sending…" : "Send quote"}</button>
          <button type="button" onClick={() => declineMutation.mutate()} disabled={declineMutation.isPending}
            className="h-11 w-full rounded-full border border-border font-semibold text-destructive disabled:opacity-60">{declineMutation.isPending ? "Declining…" : "Decline request"}</button>
        </div>
      )}

      {canAccept && (
        <div className="mt-6 space-y-3 rounded-2xl border border-border p-4">
          <div className="space-y-2 border-b border-border pb-3 text-sm">
            <div className="flex justify-between gap-3"><span>Product total</span><span>{money(quote.quotePrice)}</span></div>
            <div className="flex justify-between gap-3"><span>Delivery</span><span>{money(quote.quoteDeliveryFee)}</span></div>
            <div className="flex justify-between gap-3"><span>Payment processing</span><span>{money(quote.processingFee)}</span></div>
            <div className="flex justify-between gap-3 font-bold"><span>Total</span><span>{money(quote.payTotal)}</span></div>
          </div>
          <label className="block space-y-1.5"><span className="text-sm font-semibold">Delivery address</span><input value={deliveryAddress} onChange={(event) => setDeliveryAddress(event.target.value)} maxLength={500} className={inputClass} /></label>
          <label className="block space-y-1.5"><span className="text-sm font-semibold">City / area</span><input value={deliveryCity} onChange={(event) => setDeliveryCity(event.target.value)} maxLength={100} className={inputClass} /></label>
          <label className="block space-y-1.5"><span className="text-sm font-semibold">Phone number</span><input inputMode="tel" value={deliveryPhone} onChange={(event) => setDeliveryPhone(event.target.value)} maxLength={20} className={inputClass} /></label>
          <p className="flex gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0" />Your delivery details are shared with the seller only after payment.</p>
          <button type="button" onClick={() => acceptMutation.mutate()} disabled={acceptMutation.isPending}
            className="h-12 w-full rounded-full bg-primary font-bold text-primary-foreground disabled:opacity-60">{acceptMutation.isPending ? "Preparing checkout…" : `Accept and pay ${money(quote.payTotal)}`}</button>
        </div>
      )}
      {!seller && ["sent", "quoted", "expired"].includes(quote.status) && !quote.orderId && (
        <button type="button" onClick={() => cancelMutation.mutate()} disabled={cancelMutation.isPending}
          className="mt-4 h-11 w-full rounded-full border border-border font-semibold text-muted-foreground disabled:opacity-60">{cancelMutation.isPending ? "Closing…" : "Close request"}</button>
      )}
      <p className="flex gap-2 pt-5 text-[13px] text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0" />Quotes and payment stay on KiyuMart.</p>
    </div>
  );
}

export default function WholesaleQuotes() {
  const [location] = useLocation();
  const seller = location.startsWith("/seller/");
  const [buyerDetail, buyerParams] = useRoute("/wholesale-quotes/:id");
  const [sellerDetail, sellerParams] = useRoute("/seller/wholesale-quotes/:id");
  const detail = seller ? sellerDetail : buyerDetail;
  const id = seller ? sellerParams?.id : buyerParams?.id;
  const title = seller ? "Wholesale quote requests" : "My wholesale quotes";
  return (
    <DashboardLayout role={seller ? "seller" : "buyer"}>
      <div data-phone-native="">
        <h1 className="mb-4 hidden text-2xl font-bold md:block">{detail ? "Wholesale quote" : title}</h1>
        {detail && id ? <QuoteDetail id={id} seller={seller} /> : <QuoteList seller={seller} />}
      </div>
    </DashboardLayout>
  );
}
