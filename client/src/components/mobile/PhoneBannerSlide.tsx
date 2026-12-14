/**
 * One home banner, drawn exactly as buyers see it on the phone home page.
 * The admin banner editor uses the same component for its live preview, so
 * what the admin designs is what buyers get (same practice as Haraka).
 */
import type { CSSProperties } from "react";

export interface PhoneSlide {
  id: string;
  image: string | null;
  title: string;
  subtitle: string | null;
  ctaText: string | null;
  ctaLink: string | null;
  bannerConfig: any;
  /** True when `image` is only the promoted shop/product picture (no artwork uploaded). */
  autoImage?: boolean;
}

const TEAL = "#00796B";

/** Hero banner rows (image/title/subtitle/ctaLink). */
export function bannerToSlide(b: any, id: string = String(b?.id ?? "")): PhoneSlide {
  return {
    id, image: b?.image || null, title: b?.title || "", subtitle: b?.subtitle || null,
    ctaText: b?.ctaText || null, ctaLink: b?.ctaLink || null, bannerConfig: b?.bannerConfig || null,
  };
}

/**
 * Promotion rows use different field names (imageUrl, description, ctaUrl) and
 * come with the promoted shop or product: fill gaps from those so a promotion
 * never shows as an empty coloured box.
 */
export function promoToSlide(p: any): PhoneSlide {
  const store = p?.store || null;
  const product = p?.product || null;
  const uploaded = p?.imageUrl || p?.image || null;
  const targetImage = (Array.isArray(product?.images) ? product.images[0] : null) || store?.banner || store?.coverImage || store?.logo || null;
  const image = uploaded || targetImage;
  const title = p?.title || store?.name || product?.name || "";
  const link = p?.ctaUrl || p?.ctaLink || (p?.type === "store" && p?.targetId ? `/sellers/${store?.sellerId || store?.primarySellerId || p.targetId}` : p?.type === "product" && p?.targetId ? `/product/${p.targetId}` : null);
  return {
    id: `promo-${p?.id}`, image, title, subtitle: p?.description || p?.subtitle || null,
    ctaText: p?.ctaText || "Shop now", ctaLink: link, bannerConfig: p?.bannerConfig || null,
    autoImage: Boolean(image && (!uploaded || uploaded === targetImage)),
  };
}

export function BannerImageArtwork({
  src,
  fit = "cover",
  fillBackground = false,
}: {
  src: string;
  fit?: "cover" | "contain";
  fillBackground?: boolean;
}) {
  return (
    <>
      {fillBackground && (
        <img
          src={src}
          alt=""
          aria-hidden="true"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "center", display: "block", filter: "blur(18px) brightness(0.65)", transform: "scale(1.08)", zIndex: 1 }}
        />
      )}
      <img
        src={src}
        alt=""
        aria-hidden="true"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: fit, objectPosition: "center", display: "block", zIndex: fillBackground ? 2 : 1 }}
      />
    </>
  );
}

export function PhoneBannerSlide({ slide, onOpen, style }: { slide: PhoneSlide | null; onOpen?: (link: string | null) => void; style?: CSSProperties }) {
  if (!slide) return null;
  const cfg = slide.bannerConfig as any;
  const cfgBg = cfg?.background?.type === "image" ? null : cfg?.background?.value || null;
  const useAutomaticArtwork = Boolean(slide.autoImage && slide.image);
  const configuredBackgroundImage = cfg?.background?.type === "image" ? cfg.background.value : null;
  const bgImage: string | null = useAutomaticArtwork
    ? configuredBackgroundImage
    : configuredBackgroundImage || slide.image;
  const solidBg: string = cfgBg || `linear-gradient(135deg, ${TEAL} 0%, #00897B 100%)`;
  const titleText = cfg?.title?.text || slide.title || "";
  const titleColor = cfg?.title?.color || "#ffffff";
  const titleSize = cfg?.title?.size === "4xl" ? 22 : cfg?.title?.size === "3xl" ? 20 : cfg?.title?.size === "2xl" ? 18 : 17;
  const subText = cfg?.subtitle?.text || slide.subtitle || "";
  const subColor = cfg?.subtitle?.color || "rgba(255,255,255,0.88)";
  const ctaBg = cfg?.cta?.bgColor || "#ffffff";
  const ctaColor = cfg?.cta?.textColor || "#111111";
  const ctaLabel = cfg?.cta?.text || slide.ctaText || "";
  const extraTexts: any[] = cfg?.extraTexts || [];
  const showSponsored: boolean = cfg?.showSponsored || false;
  const overlayUrl = cfg?.overlay?.imageUrl || null;
  const overlayOpacity = cfg?.overlay?.opacity != null ? cfg.overlay.opacity : 1;
  const overlayRotation = cfg?.overlay?.rotation || 0;
  const layout = cfg?.layout || "left";
  const textOnRight = layout === "right";
  const textCentered = layout === "center";
  const hasText = !!(titleText || subText || extraTexts.length > 0);
  const hasImageBackdrop = Boolean(bgImage || useAutomaticArtwork);
  const align = textCentered ? "center" : textOnRight ? "right" : "left";

  return (
    <div style={{ width: "100%", height: "100%", position: "relative", cursor: slide.ctaLink ? "pointer" : "default", overflow: "hidden", background: bgImage ? undefined : solidBg, ...style }}
      onClick={() => onOpen?.(slide.ctaLink)}>
      {bgImage && <img src={bgImage} alt={titleText || "Banner"} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
      {useAutomaticArtwork && slide.image && <BannerImageArtwork src={slide.image} />}
      {overlayUrl && (
        <div style={{ position: "absolute", [textOnRight ? "left" : "right"]: 0, top: 0, bottom: 0, width: textCentered ? "100%" : "46%", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2 }}>
          <img src={overlayUrl} alt="" style={{ maxHeight: "86%", maxWidth: "88%", objectFit: "contain", opacity: overlayOpacity, transform: overlayRotation ? `rotate(${overlayRotation}deg)` : undefined, filter: "drop-shadow(0 4px 14px rgba(0,0,0,0.3))" }} />
        </div>
      )}
      {hasText && (
        <div style={{
          position: "absolute", inset: 0, zIndex: 3,
          background: hasImageBackdrop ? (textCentered ? "rgba(0,0,0,0.35)" : "linear-gradient(180deg, rgba(0,0,0,0) 28%, rgba(0,0,0,0.72) 100%)") : "transparent",
          display: "flex", flexDirection: "column", justifyContent: textCentered ? "center" : hasImageBackdrop ? "flex-end" : "center",
          alignItems: textCentered ? "center" : textOnRight ? "flex-end" : "flex-start",
          padding: "16px 18px 18px",
        }}>
          {showSponsored && <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: 0.8, color: "rgba(255,255,255,0.8)", marginBottom: 4, textTransform: "uppercase" }}>Sponsored</div>}
          {titleText && <div style={{ fontSize: titleSize, fontWeight: 700, color: titleColor, lineHeight: 1.2, letterSpacing: -0.3, textShadow: hasImageBackdrop ? "0 1px 6px rgba(0,0,0,0.35)" : undefined, maxWidth: overlayUrl && !textCentered ? "54%" : "100%", textAlign: align }}>{titleText}</div>}
          {subText && <div style={{ fontSize: 12, color: subColor, marginTop: 3, lineHeight: 1.4, maxWidth: overlayUrl && !textCentered ? "54%" : "100%", textAlign: align }}>{subText}</div>}
          {extraTexts.map((et: any) => (
            <div key={et.id} style={{ fontSize: Math.min(et.fontSize ?? 13, 13), color: et.color || "#ffffff", fontWeight: et.fontWeight === "bold" ? 700 : 400, marginTop: 2, lineHeight: 1.3 }}>{et.text}</div>
          ))}
          {ctaLabel && (slide.ctaLink || onOpen === undefined) && (
            <button type="button" onClick={(e) => { e.stopPropagation(); onOpen?.(slide.ctaLink); }}
              style={{ marginTop: 10, background: ctaBg, color: ctaColor, border: "none", borderRadius: 12, padding: "8px 16px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", WebkitTapHighlightColor: "transparent", boxShadow: "0 2px 8px rgba(0,0,0,0.25)" }}>
              {ctaLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
