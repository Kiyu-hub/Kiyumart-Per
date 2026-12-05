import { createPortal } from "react-dom";
import * as React from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { hardRefresh } from "@/lib/staleChunkReload";

/**
 * "Update available" pop-up. Update now does a real hard refresh (new service
 * worker takes over, old caches cleared, page reloaded), so the app is always
 * current after tapping it. Sized for phones (above the bottom tab bar, safe
 * area aware) and centred on larger screens.
 */
export default function PWAUpdateNotifier() {
  const [visible, setVisible] = React.useState(false);
  const [updating, setUpdating] = React.useState(false);
  const shownRef = React.useRef(false);

  React.useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    const show = () => {
      if (shownRef.current) return;
      shownRef.current = true;
      setVisible(true);
    };

    const checkRegistration = async () => {
      try {
        const registration = await navigator.serviceWorker.ready;
        await registration.update();
        if (registration.waiting && navigator.serviceWorker.controller) show();
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) show();
          });
        });
      } catch (error) {
        console.debug("PWA update check failed", error);
      }
    };

    window.addEventListener("focus", checkRegistration);
    window.addEventListener("kiyumart:sw-update-found", show);
    void checkRegistration();
    return () => {
      window.removeEventListener("focus", checkRegistration);
      window.removeEventListener("kiyumart:sw-update-found", show);
    };
  }, []);

  if (!visible) return null;

  const onUpdate = () => {
    if (updating) return;
    setUpdating(true);
    hardRefresh();
  };

  return createPortal(
    <div
      role="dialog"
        data-fullscreen=""
      aria-live="polite"
      aria-labelledby="app-update-title"
      data-testid="app-update-popup"
      className="fixed inset-x-0 z-[10500] flex justify-center px-3 md:px-4"
      style={{ left: 0, right: 0, bottom: "calc(env(safe-area-inset-bottom, 0px) + 84px)" }}
    >
      <div className="w-full max-w-[420px] rounded-2xl border border-border bg-background p-4 shadow-xl">
        <div className="flex items-start gap-3">
          <RefreshCw className="mt-0.5 h-5 w-5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />
          <div className="min-w-0 flex-1">
            <p id="app-update-title" className="text-[15px] font-semibold text-foreground">Update available</p>
            <p className="mt-0.5 text-sm text-muted-foreground">A new version of KiyuMart is ready.</p>
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => setVisible(false)}
            disabled={updating}
            className="h-11 flex-1 rounded-full border border-border text-sm font-semibold text-foreground disabled:opacity-50"
          >
            Later
          </button>
          <button
            type="button"
            onClick={onUpdate}
            data-testid="app-update-now"
            className="flex h-11 flex-[1.4] items-center justify-center gap-2 rounded-full bg-[#00796B] text-sm font-semibold text-white"
          >
            {updating && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {updating ? "Updating…" : "Update now"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
