import { createPortal } from "react-dom";
import * as React from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { applyAvailableServiceWorkerUpdate } from "@/serviceWorkerRegistration";

/**
 * The waiting service worker contains the latest release, so applying it once
 * replaces any number of releases missed while this device was offline.
 */
export default function PWAUpdateNotifier() {
  const [visible, setVisible] = React.useState(false);
  const [updating, setUpdating] = React.useState(false);
  const [updateError, setUpdateError] = React.useState("");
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

  const onUpdate = async () => {
    if (updating) return;
    setUpdating(true);
    setUpdateError("");
    try {
      await applyAvailableServiceWorkerUpdate();
    } catch (error) {
      console.error("Failed to apply the app update:", error);
      setUpdateError("Update failed. Check your connection and try again.");
      setUpdating(false);
    }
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
            <p className="mt-0.5 text-sm text-muted-foreground">Install the latest version, including updates released since your last visit.</p>
          </div>
        </div>
        {updateError && <p role="alert" className="mt-2 text-sm text-destructive">{updateError}</p>}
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
