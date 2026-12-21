importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyDCavpnnr-_J2Hc8il0rfQWKKUtUFX5fUU",
  authDomain: "adeen-92ed5.firebaseapp.com",
  databaseURL: "https://adeen-92ed5-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "adeen-92ed5",
  storageBucket: "adeen-92ed5.firebasestorage.app",
  messagingSenderId: "788030816199",
  appId: "1:788030816199:web:d4fa9381fa902fc70623e2"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || "خدمات مخيم العائدين";
  const options = {
    body: payload.notification?.body || "يوجد تحديث جديد.",
    icon: "./icon-192.png",
    dir: "rtl",
    lang: "ar"
  };
  self.registration.showNotification(title, options);
});
const CACHE_NAME = "mukhaim-pwa-v2";
const PAGE_ENTRY = "./index.html"; // غيّرها إلى ./index.php إذا كان ملفك PHP
const CORE_ASSETS = [
  "./",
  PAGE_ENTRY,
  "./manifest.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME && !key.toLowerCase().includes("onesignal"))
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.includes("OneSignalSDK")) {
    return;
  }

  event.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match(PAGE_ENTRY)))
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification && event.notification.data && event.notification.data.url) || PAGE_ENTRY;
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
