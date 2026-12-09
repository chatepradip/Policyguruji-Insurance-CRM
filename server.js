import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import * as webpushModule from 'web-push';

const webpush = webpushModule.default ?? webpushModule;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const distDir = path.resolve(__dirname, 'dist');
const dataDir = path.resolve(__dirname, '.data');
const storeFile = path.resolve(dataDir, 'push-store.json');

app.disable('x-powered-by');
app.use(express.json({ limit: '150kb' }));

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Load Firebase web API key from firebase-applet-config.json for server-side ID token verification
let firebaseApiKey = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    firebaseApiKey = String(parsed.apiKey ?? '').trim();
  }
} catch {
  firebaseApiKey = '';
}

// Persistent push store (stored strictly outside dist/ and public/ so it is never served over HTTP)
function loadPushStore() {
  try {
    if (fs.existsSync(storeFile)) {
      const parsed = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
      return {
        vapid: parsed.vapid || null,
        subscriptionsByUid: parsed.subscriptionsByUid || {},
        alarmsByUid: parsed.alarmsByUid || {},
        sentAlertKeys: parsed.sentAlertKeys || {},
      };
    }
  } catch {
    // start clean on corrupted JSON
  }
  return {
    vapid: null,
    subscriptionsByUid: {},
    alarmsByUid: {},
    sentAlertKeys: {},
  };
}

const pushStore = loadPushStore();
let persistTimer = null;

function schedulePersistStore() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
      }
      const tmpFile = `${storeFile}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(pushStore), { mode: 0o600 });
      fs.renameSync(tmpFile, storeFile);
    } catch {
      // Ignore read-only FS environments; in-memory store still works for active session
    }
  }, 500);
}

// Initialize VAPID credentials (prefer process.env; auto-generate & persist once if unset)
function initVapid() {
  const envPublic = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || 'mailto:info@policyguruji.com').trim();

  let publicKey = envPublic;
  let privateKey = envPrivate;

  if (!publicKey || !privateKey) {
    if (pushStore.vapid?.publicKey && pushStore.vapid?.privateKey) {
      publicKey = pushStore.vapid.publicKey;
      privateKey = pushStore.vapid.privateKey;
    } else {
      const generated = webpush.generateVAPIDKeys();
      publicKey = generated.publicKey;
      privateKey = generated.privateKey;
      pushStore.vapid = { publicKey, privateKey };
      schedulePersistStore();
    }
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);
  return { publicKey };
}

const vapidInfo = initVapid();

// Short in-memory cache for verified Firebase ID tokens (60 seconds max)
const tokenCache = new Map();
const rateLimitMap = new Map();

function checkRateLimit(uid, maxRequests = 30, windowMs = 60_000) {
  const now = Date.now();
  const timestamps = (rateLimitMap.get(uid) || []).filter((ts) => now - ts < windowMs);
  if (timestamps.length >= maxRequests) {
    rateLimitMap.set(uid, timestamps);
    return false;
  }
  timestamps.push(now);
  rateLimitMap.set(uid, timestamps);
  return true;
}

async function verifyFirebaseIdToken(idToken) {
  if (!firebaseApiKey || !idToken) return null;

  const cacheKey = crypto.createHash('sha256').update(idToken).digest('hex');
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.user;
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        firebaseApiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const user = data.users?.[0];
    if (!user?.localId) return null;

    const verified = {
      uid: String(user.localId),
      email: String(user.email || ''),
    };
    tokenCache.set(cacheKey, { user: verified, expiresAt: Date.now() + 60_000 });
    return verified;
  } catch {
    return null;
  }
}

async function requireAuthenticatedUser(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      ok: false,
      error: 'Please sign in with Google to enable background mobile alarms.',
    });
    return;
  }
  const idToken = authHeader.slice(7).trim();
  const verified = await verifyFirebaseIdToken(idToken);
  if (!verified) {
    res.status(401).json({
      ok: false,
      error: 'Invalid or expired sign-in session. Please sign in again.',
    });
    return;
  }
  req.verifiedUser = verified;
  next();
}

// Strict allowlist for trusted browser Web Push service endpoints (blocks SSRF)
const ALLOWED_PUSH_HOST_SUFFIXES = [
  'fcm.googleapis.com',
  'fcm.google.com',
  'android.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com',
  'web.push.apple.com',
  '.push.apple.com',
  '.notify.windows.com',
  'notify.windows.com',
];

function isValidPushSubscription(sub) {
  if (!sub || typeof sub !== 'object') return false;
  if (typeof sub.endpoint !== 'string' || sub.endpoint.length < 20 || sub.endpoint.length > 2048) {
    return false;
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(sub.endpoint);
  } catch {
    return false;
  }
  if (parsedUrl.protocol !== 'https:') return false;
  const host = parsedUrl.hostname.toLowerCase();
  const allowed = ALLOWED_PUSH_HOST_SUFFIXES.some((suffix) =>
    suffix.startsWith('.') ? host.endsWith(suffix) : host === suffix
  );
  if (!allowed) return false;

  const p256dh = sub.keys?.p256dh;
  const auth = sub.keys?.auth;
  if (typeof p256dh !== 'string' || p256dh.length < 16 || p256dh.length > 512) return false;
  if (typeof auth !== 'string' || auth.length < 8 || auth.length > 256) return false;

  return true;
}

function formatTime12h(timeStr) {
  const raw = String(timeStr || '').trim();
  if (!raw) return '';
  if (/am|pm/i.test(raw)) return raw.toUpperCase();
  const m = raw.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return raw;
  let h = Number(m[1]);
  const mins = m[2];
  const mer = h >= 12 ? 'PM' : 'AM';
  if (h === 0) h = 12;
  else if (h > 12) h -= 12;
  return `${String(h).padStart(2, '0')}:${mins} ${mer}`;
}

async function sendPushToUid(uid, payloadObj) {
  const subs = pushStore.subscriptionsByUid[uid] || [];
  if (subs.length === 0) {
    return { sent: 0, failed: 0 };
  }

  const payloadString = JSON.stringify(payloadObj);
  let sent = 0;
  let failed = 0;
  const survivingSubs = [];

  for (const sub of subs) {
    try {
      await webpush.sendNotification(sub, payloadString, {
        TTL: 600,
        urgency: 'high',
      });
      sent += 1;
      survivingSubs.push(sub);
    } catch (err) {
      failed += 1;
      const statusCode = Number(err?.statusCode || 0);
      // Drop permanently invalid / expired browser subscriptions
      if (statusCode !== 404 && statusCode !== 410) {
        survivingSubs.push(sub);
      }
    }
  }

  if (survivingSubs.length !== subs.length) {
    pushStore.subscriptionsByUid[uid] = survivingSubs;
    schedulePersistStore();
  }

  return { sent, failed };
}

// Public endpoint returning ONLY the VAPID public key
app.get('/api/push/vapid-public-key', (_req, res) => {
  res.json({
    ok: true,
    publicKey: vapidInfo.publicKey,
  });
});

// Authenticated status endpoint for current user's registered devices & alarms
app.get('/api/push/status', requireAuthenticatedUser, (req, res) => {
  const uid = req.verifiedUser.uid;
  const subs = pushStore.subscriptionsByUid[uid] || [];
  const alarms = pushStore.alarmsByUid[uid] || [];
  const now = Date.now();
  const upcomingCount = alarms.filter((a) => a.callbackTimestamp >= now - 30 * 60 * 1000).length;

  res.json({
    ok: true,
    subscribedDevices: subs.length,
    scheduledAlarms: upcomingCount,
  });
});

// Save or update a browser/PWA push subscription for the signed-in user
app.post('/api/push/subscribe', requireAuthenticatedUser, (req, res) => {
  const uid = req.verifiedUser.uid;
  if (!checkRateLimit(uid, 20, 60_000)) {
    res.status(429).json({ ok: false, error: 'Too many requests. Please wait a minute.' });
    return;
  }

  const subscription = req.body?.subscription;
  if (!isValidPushSubscription(subscription)) {
    res.status(400).json({ ok: false, error: 'Invalid push subscription payload.' });
    return;
  }

  const cleanSub = {
    endpoint: subscription.endpoint,
    expirationTime: typeof subscription.expirationTime === 'number' ? subscription.expirationTime : null,
    keys: {
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
    },
  };

  const existing = pushStore.subscriptionsByUid[uid] || [];
  const filtered = existing.filter((s) => s.endpoint !== cleanSub.endpoint);
  // Keep up to 10 active devices per user
  filtered.push(cleanSub);
  pushStore.subscriptionsByUid[uid] = filtered.slice(-10);
  schedulePersistStore();

  res.json({
    ok: true,
    subscribedDevices: pushStore.subscriptionsByUid[uid].length,
  });
});

// Sync upcoming scheduled Lead callbacks for background 5-minute alarms
app.post('/api/push/sync-alarms', requireAuthenticatedUser, (req, res) => {
  const uid = req.verifiedUser.uid;
  if (!checkRateLimit(uid, 60, 60_000)) {
    res.status(429).json({ ok: false, error: 'Rate limit exceeded.' });
    return;
  }

  const rawAlarms = Array.isArray(req.body?.alarms) ? req.body.alarms : [];
  const now = Date.now();
  const cleanAlarms = [];

  for (const item of rawAlarms.slice(0, 200)) {
    if (!item || typeof item !== 'object') continue;
    const ts = Number(item.callbackTimestamp);
    if (!Number.isFinite(ts) || ts < now - 30 * 60 * 1000) continue;

    cleanAlarms.push({
      id: String(item.id || '').trim().slice(0, 80),
      leadId: String(item.leadId || '').trim().slice(0, 40),
      customerName: String(item.customerName || 'Customer').trim().slice(0, 100),
      mobileNumber: String(item.mobileNumber || '').trim().slice(0, 30),
      productCategory: String(item.productCategory || 'Insurance').trim().slice(0, 60),
      callbackTime: String(item.callbackTime || '').trim().slice(0, 30),
      callbackTimestamp: ts,
      shortNotes: String(item.shortNotes || '').trim().slice(0, 180),
    });
  }

  pushStore.alarmsByUid[uid] = cleanAlarms;
  schedulePersistStore();

  res.json({
    ok: true,
    syncedCount: cleanAlarms.length,
    subscribedDevices: (pushStore.subscriptionsByUid[uid] || []).length,
  });
});

// Send a real test push alarm (supports delaySeconds up to 20s so user can lock phone & verify)
app.post('/api/push/test', requireAuthenticatedUser, async (req, res) => {
  const uid = req.verifiedUser.uid;
  if (!checkRateLimit(uid, 6, 60_000)) {
    res.status(429).json({ ok: false, error: 'Too many test alarms. Please wait a minute.' });
    return;
  }

  const subs = pushStore.subscriptionsByUid[uid] || [];
  if (subs.length === 0) {
    res.status(400).json({
      ok: false,
      error: 'आधी "Enable 5-Min Background Alarm" बटनावर टॅप करून नोटिफिकेशन परवानगी द्या.',
    });
    return;
  }

  const delayRaw = Number(req.body?.delaySeconds ?? 0);
  const delaySeconds = Number.isFinite(delayRaw) ? Math.min(20, Math.max(0, Math.round(delayRaw))) : 0;

  const testPayload = {
    title: '⏰ 5 मिनिटांत कॉल अलार्म · PolicyGuruji Test',
    body: 'ॲप बंद असतानाही मोबाईल अलार्म यशस्वीरित्या काम करत आहे! टास्क पाहण्यासाठी टॅप करा.',
    leadId: 'TEST',
    customerName: 'Test Alarm',
    mobileNumber: '',
    productCategory: 'Lead Reminder',
    tag: `pg_test_${Date.now()}`,
    url: '/?section=leads',
  };

  if (delaySeconds > 0) {
    setTimeout(() => {
      sendPushToUid(uid, testPayload).catch(() => {});
    }, delaySeconds * 1000);
    res.json({ ok: true, scheduledInSeconds: delaySeconds });
    return;
  }

  const result = await sendPushToUid(uid, testPayload);
  res.json({ ok: result.sent > 0, sent: result.sent, failed: result.failed });
});

// Background 15-second scheduler: triggers real closed-app Web Push alarms 5 mins before callback
async function runScheduledAlarmCheck() {
  const now = Date.now();
  let storeChanged = false;

  // Prune old sent keys (> 48h old)
  for (const [k, sentAt] of Object.entries(pushStore.sentAlertKeys)) {
    if (now - Number(sentAt) > 48 * 60 * 60 * 1000) {
      delete pushStore.sentAlertKeys[k];
      storeChanged = true;
    }
  }

  for (const [uid, alarms] of Object.entries(pushStore.alarmsByUid)) {
    const subs = pushStore.subscriptionsByUid[uid] || [];
    if (subs.length === 0 || !Array.isArray(alarms) || alarms.length === 0) continue;

    for (const alarm of alarms) {
      const diffMs = alarm.callbackTimestamp - now;
      const diffMins = diffMs / 60_000;

      // 1) Primary 5-minute before alarm (triggers between 5.2 mins before and 30 mins after)
      const primaryKey = `${uid}_${alarm.id}_${alarm.callbackTimestamp}_5m`;
      if (diffMins <= 5.2 && diffMins >= -30 && !pushStore.sentAlertKeys[primaryKey]) {
        pushStore.sentAlertKeys[primaryKey] = now;
        storeChanged = true;

        const minsDisplay = Math.max(0, Math.ceil(diffMins));
        const timeText = formatTime12h(alarm.callbackTime);
        const title =
          minsDisplay > 0
            ? `⏰ ${minsDisplay} मिनिटांत कॉल: ${alarm.customerName}`
            : `⏰ कॉल करण्याची वेळ झाली: ${alarm.customerName}`;
        const bodyParts = [
          `${alarm.productCategory}${timeText ? ` · ${timeText}` : ''}`,
          alarm.mobileNumber ? `मोबाईल: ${alarm.mobileNumber}` : '',
          alarm.shortNotes ? `नोट: ${alarm.shortNotes.slice(0, 90)}` : '',
        ].filter(Boolean);

        await sendPushToUid(uid, {
          title,
          body: bodyParts.join('\n'),
          leadId: alarm.id || alarm.leadId,
          customerName: alarm.customerName,
          mobileNumber: alarm.mobileNumber,
          productCategory: alarm.productCategory,
          tag: `pg_lead_${alarm.id}_${alarm.callbackTimestamp}`,
          url: `/?section=leads&alarmLead=${encodeURIComponent(alarm.id || alarm.leadId)}`,
        });
      }

      // 2) Second persistent alarm ring 2 minutes before callback (so it acts like a repeating alarm)
      const secondKey = `${uid}_${alarm.id}_${alarm.callbackTimestamp}_2m`;
      if (diffMins <= 2.1 && diffMins >= -2 && !pushStore.sentAlertKeys[secondKey]) {
        pushStore.sentAlertKeys[secondKey] = now;
        storeChanged = true;

        const timeText = formatTime12h(alarm.callbackTime);
        await sendPushToUid(uid, {
          title: `🔔 कॉल अलार्म (2 मिनिटे बाकी): ${alarm.customerName}`,
          body: `${alarm.productCategory}${timeText ? ` · ${timeText}` : ''}${
            alarm.mobileNumber ? ` · ${alarm.mobileNumber}` : ''
          }\nॲप उघडून कॉल करा!`,
          leadId: alarm.id || alarm.leadId,
          customerName: alarm.customerName,
          mobileNumber: alarm.mobileNumber,
          productCategory: alarm.productCategory,
          tag: `pg_lead_ring2_${alarm.id}_${alarm.callbackTimestamp}`,
          url: `/?section=leads&alarmLead=${encodeURIComponent(alarm.id || alarm.leadId)}`,
        });
      }
    }
  }

  if (storeChanged) {
    schedulePersistStore();
  }
}

setInterval(() => {
  runScheduledAlarmCheck().catch(() => {});
}, 15_000);

// Unknown /api/* routes return JSON 404 rather than index.html
app.use('/api', (_req, res) => {
  res.status(404).json({ ok: false, error: 'API route not found.' });
});

app.use(
  express.static(distDir, {
    setHeaders(res, filePath) {
      const fileName = path.basename(filePath);
      if (
        fileName === 'index.html' ||
        fileName === 'sw.js' ||
        fileName === 'sw-push.js' ||
        fileName === 'registerSW.js' ||
        fileName === 'manifest.webmanifest'
      ) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  })
);

// SPA fallback for client-side routes
app.use((_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.sendFile(path.join(distDir, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`PolicyGuruji CRM running on http://0.0.0.0:${PORT}`);
});
