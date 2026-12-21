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
