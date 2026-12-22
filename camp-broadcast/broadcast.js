const admin = require("firebase-admin");
const fs = require("fs");
const path = require("path");

const SERVICE_ACCOUNT_PATH = path.join(__dirname, "serviceAccountKey.json");
const DB_URL =
  "https://adeen-92ed5-default-rtdb.asia-southeast1.firebasedatabase.app";

if (!fs.existsSync(SERVICE_ACCOUNT_PATH)) {
  console.error("Missing serviceAccountKey.json next to broadcast.js");
  process.exit(1);
}

const serviceAccount = require(SERVICE_ACCOUNT_PATH);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: DB_URL,
});

const CATEGORY_LABELS = {
  gasAgents: "معتمدو الغاز",
  pharmacies: "الصيدليات",
  clinics: "عيادات الأطباء",
};

function summarizeProviders(list) {
  if (!Array.isArray(list)) return {};
  const map = {};
  for (const item of list) {
    if (!item || item.id == null) continue;
    map[String(item.id)] = {
      name: item.name || "",
      gasAvailable: Boolean(item.gasAvailable),
      shopOpen: Boolean(item.shopOpen),
      openMode: item.openMode || "auto",
      openTime: item.openTime || "",
      closeTime: item.closeTime || "",
      workDays: Array.isArray(item.workDays) ? [...item.workDays] : [],
      dutySchedule: item.dutySchedule || null,
      hours: item.hours || "",
      note: item.note || "",
    };
  }
  return map;
}

function diffProviderCategory(categoryKey, beforeList, afterList) {
  const beforeMap = summarizeProviders(beforeList);
  const afterMap = summarizeProviders(afterList);
  const label = CATEGORY_LABELS[categoryKey] || categoryKey;
  const changes = [];

  for (const [id, next] of Object.entries(afterMap)) {
    const prev = beforeMap[id];
    if (!prev) {
      changes.push(`إضافة ${next.name || "حساب"} في ${label}`);
      continue;
    }
    const diffs = [];
    if (prev.name !== next.name) diffs.push("الاسم");
    if (prev.gasAvailable !== next.gasAvailable) {
      diffs.push(next.gasAvailable ? "متوفر" : "غير متوفر");
    }
    if (prev.shopOpen !== next.shopOpen) {
      diffs.push(next.shopOpen ? "مفتوح" : "مغلق");
    }
    if (
      prev.openMode !== next.openMode ||
      prev.openTime !== next.openTime ||
      prev.closeTime !== next.closeTime ||
      JSON.stringify(prev.workDays) !== JSON.stringify(next.workDays) ||
      JSON.stringify(prev.dutySchedule) !== JSON.stringify(next.dutySchedule) ||
      prev.hours !== next.hours
    ) {
      diffs.push("أوقات الدوام/المناوبة");
    }
    if (prev.note !== next.note) diffs.push("الملاحظات");
    if (diffs.length) changes.push(`${next.name || label}: ${diffs.join("، ")}`);
  }

  for (const [id, prev] of Object.entries(beforeMap)) {
    if (!afterMap[id]) changes.push(`حذف ${prev.name || "حساب"} من ${label}`);
  }
  return changes;
}

async function sendToAllTokens({ title, body, url = "./index.html", tag = "camp_update" }) {
  const db = admin.database();
  const snap = await db.ref("fcm_tokens").once("value");
  const raw = snap.val();

  if (!raw || typeof raw !== "object") {
    console.log("لا توجد توكنات في fcm_tokens.");
    return;
  }

  const entries = [];
  for (const [key, val] of Object.entries(raw)) {
    const token = typeof val === "string" ? val : val && val.token;
    if (token && typeof token === "string") entries.push({ key, token });
  }

  if (!entries.length) {
    console.log("قائمة التوكنات فارغة.");
    return;
  }

  const messaging = admin.messaging();
  const CHUNK_SIZE = 500;
  let successTotal = 0;
  let removedTotal = 0;

  for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
    const chunk = entries.slice(i, i + CHUNK_SIZE);
    const res = await messaging.sendEachForMulticast({
      tokens: chunk.map((e) => e.token),
      data: {
        title: String(title),
        body: String(body),
        url: String(url),
        tag: String(tag),
      },
      webpush: {
        headers: { Urgency: "high" },
        fcmOptions: { link: url },
      },
    });

    const invalidUpdates = {};
    res.responses.forEach((r, idx) => {
      if (r.success) {
        successTotal++;
      } else if (r.error) {
        const code = r.error.code || "";
        if (
          code === "messaging/registration-token-not-registered" ||
          code === "messaging/invalid-registration-token"
        ) {
          invalidUpdates[`fcm_tokens/${chunk[idx].key}`] = null;
        } else {
          console.warn("فشل إرسال لتوكن:", code);
        }
      }
    });

    if (Object.keys(invalidUpdates).length > 0) {
      await db.ref().update(invalidUpdates);
      removedTotal += Object.keys(invalidUpdates).length;
    }
  }

  console.log(`تم الإرسال لـ ${successTotal} جهاز، وحُذف ${removedTotal} توكن غير صالح.`);
}

async function run() {
  const args = process.argv.slice(2);
  const mode = args[0] || "state";

  if (mode === "custom") {
    const title = args[1] || "خدمات مخيم العائدين";
    const body = args[2] || "يوجد تحديث جديد.";
    await sendToAllTokens({ title, body, tag: "custom_broadcast" });
    return;
  }

  const db = admin.database();
  const stateSnap = await db.ref("camp_state").once("value");
  const state = stateSnap.val() || {};

  const lastSnap = await db.ref("_last_broadcast_snapshot").once("value");
  const prev = lastSnap.val() || {};

  const messages = [];

  const prevAnnIds = new Set(
    Array.isArray(prev.announcements) ? prev.announcements.map((a) => String(a.id)) : []
  );
  const latestAnn = Array.isArray(state.announcements) ? state.announcements[0] : null;
  if (latestAnn && !prevAnnIds.has(String(latestAnn.id))) {
    messages.push({
      title: latestAnn.title || "خبر جديد في المخيم",
      body: latestAnn.body || "تم نشر خبر جديد.",
      tag: `ann_${latestAnn.id}`,
    });
  }

  const providerChanges = [
    ...diffProviderCategory("gasAgents", prev.gasAgents, state.gasAgents),
    ...diffProviderCategory("pharmacies", prev.pharmacies, state.pharmacies),
    ...diffProviderCategory("clinics", prev.clinics, state.clinics),
  ];
  if (providerChanges.length > 0) {
    const preview = providerChanges.slice(0, 3).join(" | ");
    const extra = providerChanges.length > 3 ? ` (+${providerChanges.length - 3})` : "";
    messages.push({
      title: "تحديث خدمات مخيم العائدين",
      body: preview + extra,
      tag: "providers_update",
    });
  }

  const srvChanges = [];
  if ((prev.fuel || "") !== (state.fuel || "")) srvChanges.push("المازوت");
  if ((prev.elec || "") !== (state.elec || "")) srvChanges.push("الكهرباء");
  if ((prev.water || "") !== (state.water || "")) srvChanges.push("المياه");
  if (srvChanges.length > 0) {
    messages.push({
      title: "تحديث مواعيد الخدمات اليومية",
      body: `تم تحديث: ${srvChanges.join("، ")}`,
      tag: "daily_services_update",
    });
  }

  if (!messages.length) {
    console.log("لا توجد تغييرات جديدة مقارنة بآخر إرسال.");
  } else {
    for (const msg of messages) {
      await sendToAllTokens(msg);
    }
  }

  await db.ref("_last_broadcast_snapshot").set({
    announcements: state.announcements || [],
    gasAgents: state.gasAgents || [],
    pharmacies: state.pharmacies || [],
    clinics: state.clinics || [],
    fuel: state.fuel || "",
    elec: state.elec || "",
    water: state.water || "",
    updatedAt: Date.now(),
  });
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Broadcast error:", err);
    process.exit(1);
  });
