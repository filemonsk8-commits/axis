/* AXIS service worker — cache leve para abrir a aplicação sem conexão */
"use strict";

const CACHE = "axis-shell-v37";
const CORE = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./axis-icon.svg",
  "./core/axis-engine.js",
  "./core/card-reader.js",
  "./axis-cloud-config.js",
  "./axis-cloud.js"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(CORE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith("axis-") && key !== CACHE)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request).then(response => {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      if (request.mode === "navigate") {
        return caches.match("./index.html");
      }
      return Response.error();
    })
  );
});
