import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Scissors } from "lucide-react";
import { type CustomOrderInfo, ghs, makingTime } from "@/lib/customOrders";

/** "Made just for you" card on the shop page. Shows only when the shop turned custom orders on. */
export default function CustomOrderCard({ storeId, className = "" }: { storeId?: string | null; className?: string }) {
  const [, navigate] = useLocation();
  const { data } = useQuery<CustomOrderInfo>({
    queryKey: [`/api/stores/${storeId}/custom-order-info`],
    enabled: Boolean(storeId),
    staleTime: 60_000,
  });
  if (!storeId || !data?.enabled || !data.pieces?.length) return null;

  const pieces = data.pieces.slice(0, 4).join(" · ") + (data.pieces.length > 4 ? " and more" : "");
  const extras = [makingTime(data), data.startingPrice ? `From ${ghs(data.startingPrice)}` : ""].filter(Boolean).join(" · ");

  return (
    <section className={`rounded-2xl border border-border p-4 ${className}`} data-testid="custom-order-card">
      <div className="flex gap-3">
        <Scissors className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0">
          <h2 className="text-base font-bold">Made just for you</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Send a photo of the style you want and your size. The shop replies with a price and when it will be ready.
          </p>
          <p className="mt-2 text-[13px] text-muted-foreground">{pieces}{extras ? ` · ${extras}` : ""}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => navigate(`/custom-order/${storeId}`)}
        className="mt-3.5 h-12 w-full rounded-full bg-primary text-[15px] font-bold text-primary-foreground"
        data-testid="button-place-custom-order"
      >
        Place a custom order
      </button>
    </section>
  );
}
