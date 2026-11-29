import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, Loader2, Star } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fetchSameOriginJson, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

/*
 * "Rate your items" (owner decision, 28 Nov 2026): reviews come only from
 * completed KiyuMart orders, one per product. Used on phone and desktop order
 * pages. Contact details in the text are removed by the server.
 */

export interface RateItem {
  productId: string;
  name: string;
  image?: string | null;
}

const TEAL = "#00796B";

export default function RateYourItems({ items, variant = "desktop", isDark = false }: { items: RateItem[]; variant?: "mobile" | "desktop"; isDark?: boolean }) {
  const { toast } = useToast();
  const unique = items.filter((item, i, all) => item.productId && all.findIndex((x) => x.productId === item.productId) === i);
  const ids = unique.map((i) => i.productId).join(",");
  const { data } = useQuery<{ productIds: string[] }>({
    queryKey: ["/api/reviews/mine", ids],
    enabled: unique.length > 0,
    queryFn: () => fetchSameOriginJson<{ productIds: string[] }>(`/api/reviews/mine?productIds=${encodeURIComponent(ids)}`),
  });
  const reviewed = new Set(data?.productIds || []);
  const [active, setActive] = useState<RateItem | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");

  const submit = useMutation({
    mutationFn: (payload: { productId: string; rating: number; comment: string }) =>
      fetchSameOriginJson("/api/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }),
    onSuccess: () => {
      toast({ title: "Thanks for your review", description: "It helps other shoppers and the shop." });
      void queryClient.invalidateQueries({ queryKey: ["/api/reviews/mine"] });
      if (active) void queryClient.invalidateQueries({ queryKey: ["/api/products", active.productId, "reviews"] });
      setActive(null);
    },
    onError: (error: any) => {
      const message = String(error?.message || "").replace(/^\d+:\s*/, "");
      let friendly = message;
      try { friendly = JSON.parse(message).userMessage || JSON.parse(message).error || message; } catch { /* plain text */ }
      toast({ title: "Review not sent", description: friendly || "Please try again.", variant: "destructive" });
    },
  });

  if (!unique.length) return null;
  const ink = isDark ? "#FFFFFF" : "#1A1A1A";
  const soft = isDark ? "rgba(235,235,245,0.6)" : "#6B6B6B";
  const line = isDark ? "rgba(255,255,255,0.08)" : "#EFEFEF";

  const open = (item: RateItem) => {
    setActive(item);
    setRating(0);
    setComment("");
  };

  return (
    <div data-testid="rate-your-items">
      {variant === "mobile" ? (
        <p style={{ margin: 0, padding: "24px 24px 4px", fontSize: 13, fontWeight: 600, color: isDark ? "rgba(235,235,245,0.45)" : "#8A8A8A" }}>Rate your items</p>
      ) : (
        <p className="text-sm font-semibold mb-2">Rate your items</p>
      )}
      <div style={variant === "mobile" ? { margin: "0 24px", borderBottom: `1px solid ${line}` } : undefined} className={variant === "desktop" ? "divide-y rounded-lg border" : undefined}>
        {unique.map((item) => {
          const done = reviewed.has(item.productId);
          return (
            <div key={item.productId} style={{ display: "flex", alignItems: "center", gap: 12, padding: variant === "mobile" ? "10px 0" : "10px 12px" }}>
              {item.image ? (
                <img src={item.image} alt="" style={{ width: 44, height: 54, borderRadius: 8, objectFit: "cover", flexShrink: 0 }} />
              ) : (
                <span style={{ width: 44, height: 54, borderRadius: 8, background: line, flexShrink: 0 }} />
              )}
              <span style={{ flex: 1, minWidth: 0, fontSize: 15, color: variant === "mobile" ? ink : undefined, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</span>
              {done ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13, color: soft }}>
                  <Check size={15} /> Reviewed
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => open(item)}
                  data-testid={`button-rate-${item.productId}`}
                  style={{ border: `1.5px solid ${TEAL}`, background: "transparent", color: TEAL, borderRadius: 18, padding: "6px 14px", fontSize: 14, fontWeight: 700, cursor: "pointer" }}
                >
                  Rate
                </button>
              )}
            </div>
          );
        })}
      </div>

      <Dialog open={!!active} onOpenChange={(v) => !v && setActive(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rate this item</DialogTitle>
            <DialogDescription>{active?.name}</DialogDescription>
          </DialogHeader>
          <div className="flex justify-center gap-2 py-2" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setRating(n)} className="p-1">
                <Star size={34} color={n <= rating ? "#F5A623" : "#C4C4C4"} fill={n <= rating ? "#F5A623" : "transparent"} />
              </button>
            ))}
          </div>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={1000}
            rows={4}
            placeholder="What did you like? How was the fit and quality?"
            className="w-full rounded-xl border border-input bg-background px-3 py-2 text-base outline-none focus:ring-2 focus:ring-primary/30"
            data-testid="input-review-comment"
          />
          <p className="text-xs text-muted-foreground">Reviews are public. Phone numbers, links and social handles are removed.</p>
          <button
            type="button"
            disabled={!rating || submit.isPending}
            onClick={() => active && submit.mutate({ productId: active.productId, rating, comment: comment.trim() })}
            data-testid="button-submit-review"
            style={{ width: "100%", height: 48, border: 0, borderRadius: 24, background: TEAL, color: "#FFFFFF", fontSize: 16, fontWeight: 700, opacity: !rating ? 0.5 : 1, cursor: !rating ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
          >
            {submit.isPending && <Loader2 size={18} className="animate-spin" />}
            Submit review
          </button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
