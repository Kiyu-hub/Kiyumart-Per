/**
 * Turns on phone/browser notifications (Web Push) so messages and calls show
 * up even when KiyuMart is closed. Needs the app's service worker (live site).
 * iPhone: works once KiyuMart is added to the Home Screen (iOS 16.4 or later).
 */
export type PushState = "unsupported" | "needs-install" | "default" | "granted" | "denied";

function base64ToUint8(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isInstalled() {
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone === true;
}

export function pushState(): PushState {
  if (typeof window === "undefined") return "unsupported";
  if (isIos() && !isInstalled() && !("PushManager" in window)) return "needs-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  return Notification.permission as PushState;
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
  ]);
}

/** Subscribes this device and tells the server. Call from a tap (browsers require it for the first ask). */
export async function enablePush(): Promise<{ ok: boolean; reason?: string }> {
  const state = pushState();
  if (state === "needs-install") return { ok: false, reason: "On iPhone, add KiyuMart to your Home Screen first (Share → Add to Home Screen), then turn notifications on from the app." };
  if (state === "unsupported") return { ok: false, reason: "This browser can't show notifications." };
  if (state === "denied") return { ok: false, reason: "Notifications are blocked. Allow them for kiyumart.com in your browser or phone settings." };
  const permission = state === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") return { ok: false, reason: "Notifications were not allowed." };
  const reg = await registration();
  if (!reg) return { ok: false, reason: "Please refresh the page and try again." };
  const keyRes = await fetch("/api/push/public-key", { credentials: "include" });
  if (!keyRes.ok) return { ok: false, reason: "Notifications are not available right now." };
  const { publicKey } = await keyRes.json();
  let sub = await reg.pushManager.getSubscription();
  const wanted = base64ToUint8(publicKey);
  if (sub) {
    const current = sub.options?.applicationServerKey ? new Uint8Array(sub.options.applicationServerKey as ArrayBuffer) : null;
    if (current && (current.length !== wanted.length || current.some((b, i) => b !== wanted[i]))) {
      await sub.unsubscribe().catch(() => undefined);
      sub = null;
    }
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: wanted });
  const save = await fetch("/api/push/subscribe", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subscription: sub.toJSON() }),
  });
  return save.ok ? { ok: true } : { ok: false, reason: "Couldn't save. Please try again." };
}

/** Sends a test push so setup confirms server registration, not just browser permission. */
export async function testPushDelivery(): Promise<{ ok: boolean; reason?: string }> {
  try {
    const response = await fetch("/api/push/test", { method: "POST", credentials: "include" });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return { ok: false, reason: result?.error || "Couldn't verify notifications right now." };
    if (Number(result?.sent || 0) < 1) {
      return { ok: false, reason: "No notification reached this device. Check browser notification permission and your connection, then try again." };
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: "Couldn't verify notifications right now. Check your connection and try again." };
  }
}

/** When permission was already given, quietly make sure this device is registered. */
export async function refreshPushIfAllowed() {
  try {
    if (pushState() === "granted") await enablePush();
  } catch { /* ignore */ }
}

/** Stops notifications on this device only. */
export async function disablePush() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await fetch("/api/push/unsubscribe", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => undefined);
    await sub.unsubscribe().catch(() => undefined);
  } catch { /* ignore */ }
}

/** True when this device is registered for notifications. */
export async function isPushOn(): Promise<boolean> {
  try {
    if (pushState() !== "granted") return false;
    const reg = await navigator.serviceWorker?.getRegistration();
    return Boolean(await reg?.pushManager.getSubscription());
  } catch {
    return false;
  }
}
