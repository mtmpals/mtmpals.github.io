const CACHE_NAME = "mukhaim-cache-v1";
const ASSETS_TO_CACHE = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png"
];

let messagingInitialized = false;

try {
  importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
  importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");

  if (typeof firebase !== "undefined" && firebase.messaging && firebase.messaging.isSupported()) {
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
    messagingInitialized = true;

    messaging.onBackgroundMessage((payload) => {
      const data = (payload && payload.data) || {};
      const notif = (payload && payload.notification) || {};
      const title = data.title || notif.title || "خدمات مخيم العائدين";
      const body = data.body || notif.body || "يوجد تحديث جديد.";
      const tag = data.tag || "camp_update";
      const url = data.url || "./index.html";

      self.registration.showNotification(title, {
        body,
        icon: "./icon-192.png",
        badge: "./icon-192.png",
        dir: "rtl",
        lang: "ar",
        tag,
        renotify: true,
        data: { url }
      });
    });
  }
} catch (err) {
  console.warn("FCM compat SW init skipped:", err);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("push", (event) => {
  if (messagingInitialized || !event.data) return;
  try {
    const raw = event.data.json();
    const data = raw.data || {};
    const notif = raw.notification || {};
    const title = data.title || notif.title || "خدمات مخيم العائدين";
    const body = data.body || notif.body || "يوجد تحديث جديد.";
    const tag = data.tag || "camp_update";
    const url = data.url || "./index.html";

    event.waitUntil(
      self.registration.showNotification(title, {
        body,
        icon: "./icon-192.png",
        badge: "./icon-192.png",
        dir: "rtl",
        lang: "ar",
        tag,
        renotify: true,
        data: { url }
      })
    );
  } catch (e) {}
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification && event.notification.data && event.notification.data.url) || "./index.html";

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          client.focus();
          if ("navigate" in client) {
            return client.navigate(targetUrl).catch(() => {});
          }
          return;
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
