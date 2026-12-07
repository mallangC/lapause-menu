// Flo.Aide 서비스 워커 — 사장님 '이 기기로 알림 받기' 알림 표시만 (화면 캐시는 하지 않는다)
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: "Flo.Aide", body: event.data ? event.data.text() : "" }; }
  const title = data.title || "Flo.Aide";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/pwa/icon-192.png",
      badge: "/pwa/icon-192.png",
      tag: data.tag,
      data: { url: data.url || "/" },
    }),
  );
});

// 알림을 누르면 — 이미 열린 Flo.Aide 창이 있으면 그 창에서, 없으면 새로 연다
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if (new URL(c.url).origin === self.location.origin && "focus" in c) {
        await c.focus();
        if ("navigate" in c) { try { await c.navigate(url); } catch { /* 다른 화면이면 무시 */ } }
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
