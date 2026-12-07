/* KiyuMart phone notifications (Web Push). Loaded by the app's service worker. */
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { title: "KiyuMart", body: event.data ? event.data.text() : "" }; }
  const isCall = data.kind === "call";
  const options = {
    body: data.body || "",
    icon: data.icon || "/icons/pwa-192x192.png",
    badge: "/icons/pwa-192x192.png",
    tag: data.tag || undefined,
    renotify: Boolean(data.tag),
    requireInteraction: isCall,
    vibrate: isCall ? [400, 200, 400, 200, 400, 200, 400] : [120, 60, 120],
    data: { url: data.url || "/" },
  };
  if (isCall) options.actions = [{ action: "answer", title: "Answer" }, { action: "dismiss", title: "Dismiss" }];
  event.waitUntil((async () => {
    // KiyuMart is open on screen: the app already rings / shows the message.
    if (data.kind === "call" || data.kind === "message") {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (all.some((c) => c.visibilityState === "visible")) return;
    }
    await self.registration.showNotification(data.title || "KiyuMart", options);
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  if (event.action === "dismiss") return;
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of all) {
      if (new URL(client.url).origin === self.location.origin) {
        try { await client.focus(); } catch (e) { /* ignore */ }
        try { client.postMessage({ type: "kiyumart:open", url }); } catch (e) { /* ignore */ }
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
