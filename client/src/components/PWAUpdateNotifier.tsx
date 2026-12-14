import { createPortal } from "react-dom";
import * as React from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { applyAvailableServiceWorkerUpdate } from "@/serviceWorkerRegistration";
import { useAuth } from "@/lib/auth";

/**
 * Visitors receive available releases automatically; authenticated users can
 * choose when to apply one.
 */
export default function PWAUpdateNotifier() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [visible, setVisible] = React.useState(false);
  const [updating, setUpdating] = React.useState(false);
  const [updateError, setUpdateError] = React.useState("");
  const registrationRef = React.useRef<ServiceWorkerRegistration | null>(null);
  const waitingWorkerRef = React.useRef<ServiceWorker | null>(null);
  const promptedWorkerRef = React.useRef<ServiceWorker | null>(null);
  const dismissedWorkerRef = React.useRef<ServiceWorker | null>(null);
  const applyingWorkerRef = React.useRef<ServiceWorker | null>(null);
  const authRef = React.useRef({ isAuthenticated, authLoading });

  React.useEffect(() => {
    authRef.current = { isAuthenticated, authLoading };
    if (authLoading) return;
    if (!isAuthenticated) setVisible(false);
    const waitingWorker = waitingWorkerRef.current;
    if (!waitingWorker) return;
    if (isAuthenticated) {
      if (dismissedWorkerRef.current === waitingWorker || promptedWorkerRef.current === waitingWorker) return;
      promptedWorkerRef.current = waitingWorker;
      setVisible(true);
      return;
    }

    if (applyingWorkerRef.current === waitingWorker) return;
    applyingWorkerRef.current = waitingWorker;
    void applyAvailableServiceWorkerUpdate().catch((error) => {
      applyingWorkerRef.current = null;
      console.error("Failed to apply the app update automatically:", error);
    });
  }, [isAuthenticated, authLoading]);

  React.useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    const handleUpdateAvailable = async () => {
      const registration = registrationRef.current || await navigator.serviceWorker.getRegistration() || null;
      const waitingWorker = registration?.waiting;
      if (!waitingWorker) return;
      registrationRef.current = registration;
      waitingWorkerRef.current = waitingWorker;

      const auth = authRef.current;
      if (auth.authLoading) return;
      if (auth.isAuthenticated) {
        if (dismissedWorkerRef.current === waitingWorker || promptedWorkerRef.current === waitingWorker) return;
        promptedWorkerRef.current = waitingWorker;
        setVisible(true);
        return;
      }
      setVisible(false);
      if (applyingWorkerRef.current === waitingWorker) return;
      applyingWorkerRef.current = waitingWorker;
      void applyAvailableServiceWorkerUpdate().catch((error) => {
        applyingWorkerRef.current = null;
        console.error("Failed to apply the app update automatically:", error);
      });
    };

    const checkRegistration = async () => {
      try {
        const registration = await navigator.serviceWorker.ready;
        registrationRef.current = registration;
        await registration.update();
        if (registration.waiting && navigator.serviceWorker.controller) handleUpdateAvailable();
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) handleUpdateAvailable();
          });
        });
      } catch (error) {
        console.debug("PWA update check failed", error);
      }
    };

    window.addEventListener("focus", checkRegistration);
    window.addEventListener("kiyumart:sw-update-found", handleUpdateAvailable);
    void checkRegistration();
    return () => {
      window.removeEventListener("focus", checkRegistration);
      window.removeEventListener("kiyumart:sw-update-found", handleUpdateAvailable);
    };
  }, []);

  if (!visible || authLoading || !isAuthenticated) return null;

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
            onClick={() => {
              dismissedWorkerRef.current = waitingWorkerRef.current;
              setVisible(false);
            }}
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
