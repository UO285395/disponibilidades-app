// Service Worker — Disponibilidades
const CACHE_VERSION = "v7";
const CACHE_NAME = `disponibilidades-${CACHE_VERSION}`;

// Recursos del app shell que se precargan al instalar
const SHELL_ASSETS = ["/", "/manifest.json?v=2", "/icon-192.png?v=2", "/icon-512.png?v=2"];

// ── Instalación ────────────────────────────────────────────────────────────
self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS.map((u) => new Request(u, { cache: "reload" }))).catch(() => {}))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then(async (keys) => {
      const antiguas = keys.filter((k) => k !== CACHE_NAME);
      await Promise.all(antiguas.map((k) => caches.delete(k)));
      await self.clients.claim();
      if (!antiguas.length) return; // primera instalación
      // Al actualizar, recargar las ventanas abiertas para que no sigan en la versión vieja.
      // Sin await: la navegación espera a que termine la activación.
      const ventanas = await self.clients.matchAll({ type: "window" });
      ventanas.forEach((v) => v.navigate(v.url).catch(() => {}));
    })
  );
});

// ── Estrategia de caché ────────────────────────────────────────────────────
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Nunca interceptar llamadas a la API ni a otros orígenes
  if (url.origin !== self.location.origin) return;
  if (request.method !== "GET") return;

  // Para el HTML de la SPA: network-first, fallback a caché
  if (request.mode === "navigate") {
    event.respondWith(
      // no-cache: sin esto el navegador puede servir durante días un index.html antiguo
      fetch(request, { cache: "no-cache" })
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, clone));
          }
          return res;
        })
        .catch(() => caches.match("/"))
    );
    return;
  }

  // Para assets estáticos (JS, CSS, imágenes, fuentes): cache-first
  if (
    url.pathname.startsWith("/assets/") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".svg") ||
    url.pathname.endsWith(".ico") ||
    url.pathname.endsWith(".woff2")
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((res) => {
            // El hosting responde index.html (200) a los assets que ya no existen
            const isHtml = res.headers.get("content-type")?.includes("text/html");
            if (res.ok && !isHtml) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(request, clone));
            }
            return res;
          })
      )
    );
    return;
  }
});

// ── Push notifications ─────────────────────────────────────────────────────
self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "Disponibilidades", body: event.data ? event.data.text() : "" };
  }

  const title = payload.title || "Disponibilidades";
  const options = {
    body: payload.body || "",
    icon: "/icon-192.png?v=2",
    badge: "/icon-192.png?v=2",
    data: { url: payload.url || "/" },
    vibrate: [200, 100, 200],
    requireInteraction: false,
    tag: "disponibilidades-push",
    renotify: true,
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// ── Clic en la notificación ────────────────────────────────────────────────
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "/";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            client.focus();
            if (client.navigate) client.navigate(targetUrl);
            return;
          }
        }
        if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
      })
  );
});
