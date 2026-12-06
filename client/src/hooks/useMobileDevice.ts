import { useEffect, useState, useCallback } from "react";

export type Orientation = "portrait" | "landscape";

interface MobileDeviceState {
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  orientation: Orientation;
  isTouch: boolean;
  isPWA: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  safeAreaBottom: number;
}

/**
 * A phone is a phone in both directions: narrow screens, and touch screens
 * whose short side is phone-sized (a phone turned sideways is ~850px wide but
 * only ~390px tall). Tablets and laptops keep the desktop pages.
 */
export function isPhoneScreen(width = window.innerWidth, height = window.innerHeight): boolean {
  if (width < 768) return true;
  const coarse = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  const touch = coarse || navigator.maxTouchPoints > 0;
  return touch && Math.min(width, height) < 600 && /Mobi|Android|iPhone|iPod/i.test(navigator.userAgent);
}

export function useMobileDevice(): MobileDeviceState {
  const getState = useCallback((): MobileDeviceState => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const ua = navigator.userAgent;
    const phone = isPhoneScreen(width, height);
    return {
      isMobile: phone,
      isTablet: !phone && width >= 768 && width < 1024,
      isDesktop: !phone && width >= 1024,
      orientation: height > width ? "portrait" : "landscape",
      isTouch: "ontouchstart" in window || navigator.maxTouchPoints > 0,
      isPWA:
        window.matchMedia("(display-mode: standalone)").matches ||
        (window.navigator as any).standalone === true,
      isIOS: /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream,
      isAndroid: /Android/.test(ua),
      safeAreaBottom: parseInt(
        getComputedStyle(document.documentElement)
          .getPropertyValue("--safe-bottom")
          .trim() || "0",
        10,
      ),
    };
  }, []);

  const [state, setState] = useState<MobileDeviceState>(getState);

  useEffect(() => {
    const handler = () => setState(getState());
    window.addEventListener("resize", handler, { passive: true });
    window.addEventListener("orientationchange", handler, { passive: true });
    return () => {
      window.removeEventListener("resize", handler);
      window.removeEventListener("orientationchange", handler);
    };
  }, [getState]);

  return state;
}
