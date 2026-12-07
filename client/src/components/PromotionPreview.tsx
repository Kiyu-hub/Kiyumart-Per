import { PhoneBannerSlide, promoToSlide } from "@/components/mobile/PhoneBannerSlide";

/**
 * "How it will look": the seller's promotion drawn with the same pieces buyers
 * see on the home page (owner, 7 Dec 2026). Spotlight banner = the home banner;
 * Featured section = the product-sized card in the Sponsored row.
 */
export default function PromotionPreview({ type, displaySection, store, product }: {
  type: "store" | "product";
  displaySection: "homepage" | "banner";
  store?: any;
  product?: any;
}) {
  const target = type === "store" ? store : product;
  if (!target) return null;
  const promo = { id: "preview", type, targetId: target.id, store: type === "store" ? store : null, product: type === "product" ? product : null, title: type === "store" ? store?.name : product?.name, description: type === "store" ? (store?.brandingConfig?.tagline || store?.description || "Visit the shop") : null };

  if (displaySection === "banner") {
    return (
      <div data-testid="promotion-preview">
        <p className="mb-2 text-[13px] font-semibold text-muted-foreground">How it will look</p>
        <div className="max-w-md" style={{ height: 200, borderRadius: 18, overflow: "hidden" }}><PhoneBannerSlide slide={promoToSlide(promo)} /></div>
        <p className="mt-2 text-xs text-muted-foreground">Shown in the banner at the top of the home page, on phones and computers.</p>
      </div>
    );
  }

  const image = type === "store" ? (store?.banner || store?.logo) : product?.images?.[0];
  return (
    <div data-testid="promotion-preview">
      <p className="mb-2 text-[13px] font-semibold text-muted-foreground">How it will look</p>
      <div style={{ width: 152 }}>
        <div style={{ position: "relative", aspectRatio: "3 / 4", borderRadius: 14, overflow: "hidden", background: "#E8E8ED" }}>
          {image && <img src={image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
          {type === "store" && store?.logo && image !== store.logo && <img src={store.logo} alt="" style={{ position: "absolute", left: 8, bottom: 8, width: 34, height: 34, borderRadius: 17, border: "2px solid #fff", objectFit: "cover" }} />}
        </div>
        <div style={{ fontSize: 11, letterSpacing: 0.4, textTransform: "uppercase", opacity: 0.55, marginTop: 8 }}>Sponsored</div>
        <div style={{ fontSize: 14, fontWeight: 600, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{promo.title}</div>
        <div style={{ fontSize: 12.5, opacity: 0.6, marginTop: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {type === "product" ? `GH₵${Number(product?.price || 0).toFixed(2)}` : promo.description}
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Shown in the Sponsored row on the home page, the same size as other products.</p>
    </div>
  );
}
