// Guarda o app no aparelho para abrir sem internet (os dados ficam no armazenamento do app).
const VERSAO = "agenda-web-2.6.1";
const ARQUIVOS = ["./", "index.html", "app.css", "app.js", "config.js", "manifest.webmanifest",
  "icones/apple-touch-icon.png", "icones/icone-192.png", "icones/icone-512.png",
  "fontes/Manrope-Regular.ttf", "fontes/Manrope-SemiBold.ttf", "fontes/Manrope-Bold.ttf", "fontes/Newsreader-Medium.ttf"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Só arquivos do próprio app; o Google (entrada e Drive) nunca passa pelo cache.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      const copia = r.clone();
      caches.open(VERSAO).then((c) => c.put(e.request, copia));
      return r;
    }).catch(() => caches.match(e.request, {ignoreSearch: true}).then((r) => r || caches.match("index.html")))
  );
});
