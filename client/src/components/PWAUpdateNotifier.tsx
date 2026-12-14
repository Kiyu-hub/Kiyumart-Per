import { createPortal } from "react-dom";
import * as React from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { applyAvailableServiceWorkerUpdate } from "@/serviceWorkerRegistration";
import { useAuth } from "@/lib/auth";

const UPDATE_SNOOZE_KEY = "kiyumart:pwa-update-snoozed-until";
const UPDATE_SNOOZE_MS = 24 * 60 * 60 * 1000;
const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000;

function getUpdateSnoozeUntil(): number | null {
  try {
    const snoozedUntil = Number(window.localStorage.getItem(UPDATE_SNOOZE_KEY));
    return Number.isFinite(snoozedUntil) && snoozedUntil > 0 ? snoozedUntil : null;
  } catch (error) {
    console.warn("Could not read the app update snooze state:", error);
  }
  return null;
}

function snoozeUpdate(): void {
  try {
    window.localStorage.setItem(UPDATE_SNOOZE_KEY, String(Date.now() + UPDATE_SNOOZE_MS));
  } catch (error) {
    console.warn("Could not save the app update snooze state:", error);
  }
}

function clearUpdateSnooze(): void {
  try {
    window.localStorage.removeItem(UPDATE_SNOOZE_KEY);
  } catch (error) {
    console.warn("Could not clear the app update snooze state:", error);
  }
}

/**
 * Visitors receive available releases automatically; authenticated users can
 * defer one reminder, but are prompted again after the snooze expires.
 */
export default function PWAUpdateNotifier() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [visible, setVisible] = React.useState(false);
  const [updating, setUpdating] = React.useState(false);
  const [updateError, setUpdateError] = React.useState("");
  const registrationRef = React.useRef<ServiceWorkerRegistration | null>(null);
  const observedRegistrationRef = React.useRef<ServiceWorkerRegistration | null>(null);
  const waitingWorkerRef = React.useRef<ServiceWorker | null>(null);
  const promptedWorkerRef = React.useRef<ServiceWorker | null>(null);
  const applyingWorkerRef = React.useRef<ServiceWorker | null>(null);
  const authRef = React.useRef({ isAuthenticated, authLoading });

  const applyDeferredUpdate = React.useCallback((waitingWorker: ServiceWorker) => {
    if (applyingWorkerRef.current === waitingWorker) return;
    clearUpdateSnooze();
    applyingWorkerRef.current = waitingWorker;
    setVisible(false);
    void applyAvailableServiceWorkerUpdate().catch((error) => {
      applyingWorkerRef.current = null;
      console.error("Failed to apply the deferred app update:", error);
    });
  }, []);

  React.useEffect(() => {
    authRef.current = { isAuthenticated, authLoading };
    if (authLoading) return;
    if (!isAuthenticated) setVisible(false);
    const waitingWorker = waitingWorkerRef.current;
    if (!waitingWorker) return;
    if (isAuthenticated) {
      const snoozedUntil = getUpdateSnoozeUntil();
      if (snoozedUntil && snoozedUntil > Date.now()) {
        setVisible(false);
        return;
      }
      if (snoozedUntil) {
        applyDeferredUpdate(waitingWorker);
        return;
      }
      if (promptedWorkerRef.current === waitingWorker) return;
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
  }, [isAuthenticated, authLoading, applyDeferredUpdate]);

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
        const snoozedUntil = getUpdateSnoozeUntil();
        if (snoozedUntil && snoozedUntil > Date.now()) {
          setVisible(false);
          return;
        }
        if (snoozedUntil) {
          applyDeferredUpdate(waitingWorker);
          return;
        }
        if (promptedWorkerRef.current === waitingWorker) return;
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
        if (observedRegistrationRef.current !== registration) {
          observedRegistrationRef.current = registration;
          registration.addEventListener("updatefound", () => {
            const installing = registration.installing;
            if (!installing) return;
            installing.addEventListener("statechange", () => {
              if (installing.state === "installed" && navigator.serviceWorker.controller) handleUpdateAvailable();
            });
          });
        }
      } catch (error) {
        console.debug("PWA update check failed", error);
      }
    };

    window.addEventListener("focus", checkRegistration);
    document.addEventListener("visibilitychange", checkRegistration);
    window.addEventListener("kiyumart:sw-update-found", handleUpdateAvailable);
    const updateCheckInterval = window.setInterval(checkRegistration, UPDATE_CHECK_INTERVAL_MS);
    void checkRegistration();
    return () => {
      window.removeEventListener("focus", checkRegistration);
      document.removeEventListener("visibilitychange", checkRegistration);
      window.removeEventListener("kiyumart:sw-update-found", handleUpdateAvailable);
      window.clearInterval(updateCheckInterval);
    };
  }, [applyDeferredUpdate]);

  if (!visible || authLoading || !isAuthenticated) return null;

  const onUpdate = async () => {
    if (updating) return;
    setUpdating(true);
    setUpdateError("");
    try {
      clearUpdateSnooze();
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
            <p className="mt-0.5 text-sm text-muted-foreground">The latest version includes all changes since this device was last updated. You can defer once for up to 24 hours; it will then update automatically.</p>
          </div>
        </div>
        {updateError && <p role="alert" className="mt-2 text-sm text-destructive">{updateError}</p>}
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => {
              snoozeUpdate();
              promptedWorkerRef.current = null;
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
