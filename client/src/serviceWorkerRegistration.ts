import { registerSW } from "virtual:pwa-register";

let updateServiceWorker: ((reloadPage?: boolean) => Promise<void>) | null = null;

export function applyAvailableServiceWorkerUpdate(): Promise<void> {
  if (!updateServiceWorker) {
    return Promise.reject(new Error("Service worker update is not ready"));
  }
  return updateServiceWorker(true);
}

export default function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return;
  }

  updateServiceWorker = registerSW({
    immediate: true,
    onNeedRefresh() {
      window.dispatchEvent(new Event("kiyumart:sw-update-found"));
    },
    onOfflineReady() {
      window.dispatchEvent(new Event("kiyumart:sw-offline-ready"));
    },
  });
}
