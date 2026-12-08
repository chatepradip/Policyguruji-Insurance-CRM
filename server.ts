import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Load Firebase web API key from firebase-applet-config.json for server-side ID token verification
let firebaseApiKey = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: string };
    firebaseApiKey = String(parsed.apiKey ?? '').trim();
  }
} catch {
  firebaseApiKey = '';
}

interface VerifiedUser {
  uid: string;
  email: string;
}

interface AuthenticatedRequest extends Request {
  verifiedUser?: VerifiedUser;
}

// Short in-memory cache for verified Firebase ID tokens (60 seconds max)
const tokenCache = new Map<string, { user: VerifiedUser; expiresAt: number }>();

// Simple per-user sliding-window rate limiter (max 20 WhatsApp sends per 60 seconds)
const rateLimitMap = new Map<string, number[]>();

function checkRateLimit(uid: string, maxRequests = 20, windowMs = 60_000): boolean {
  const now = Date.now();
  const timestamps = (rateLimitMap.get(uid) ?? []).filter((ts) => now - ts < windowMs);
  if (timestamps.length >= maxRequests) {
    rateLimitMap.set(uid, timestamps);
    return false;
  }
  timestamps.push(now);
  rateLimitMap.set(uid, timestamps);
  return true;
}

function getWhatsAppConfig() {
  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const rawVersion = (process.env.WHATSAPP_API_VERSION || 'v21.0').trim();
  const apiVersion = /^v\d{2}\.\d$/.test(rawVersion) ? rawVersion : 'v21.0';
  const ownerPhoneRaw = (process.env.WHATSAPP_OWNER_PHONE || '917588191875').trim();
  const callbackTemplateName = (process.env.WHATSAPP_CALLBACK_TEMPLATE_NAME || '').trim();
  const rawLang = (process.env.WHATSAPP_CALLBACK_TEMPLATE_LANG || 'en_US').trim();
  const callbackTemplateLang = /^[a-z]{2}(_[A-Z]{2})?$/.test(rawLang) ? rawLang : 'en_US';

  const validPhoneId = /^\d{8,25}$/.test(phoneNumberId);
  const configured = Boolean(accessToken && validPhoneId);

  return {
    accessToken,
    phoneNumberId,
    apiVersion,
    ownerPhoneRaw,
    callbackTemplateName,
    callbackTemplateLang,
    configured,
    validPhoneId,
  };
}

function normalizeWhatsAppDigits(raw?: unknown): { ok: boolean; digits: string; error?: string } {
  const input = String(raw ?? '').trim();
  if (!input) {
    return { ok: false, digits: '', error: 'Recipient mobile number is required.' };
  }
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith('0091') && digits.length === 14) {
    digits = digits.slice(2);
  }
  while (digits.length > 10 && digits.startsWith('91')) {
    digits = digits.slice(2);
  }
  while (digits.length > 10 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return { ok: true, digits: `91${digits}` };
  }
  // Allow valid international E.164 numbers (11–15 digits) if already prefixed
  const rawDigits = input.replace(/\D/g, '');
  if (rawDigits.length >= 11 && rawDigits.length <= 15) {
    return { ok: true, digits: rawDigits };
  }
  return {
    ok: false,
    digits: '',
    error: 'Invalid mobile number. Enter a valid 10-digit Indian mobile number.',
  };
}

function maskPhone(raw: string): string {
  const d = raw.replace(/\D/g, '');
  if (d.length < 4) return 'Not set';
  return `${'*'.repeat(Math.max(4, d.length - 4))}${d.slice(-4)}`;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedUser | null> {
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
    const data = (await res.json()) as {
      users?: Array<{ localId?: string; email?: string }>;
    };
    const user = data.users?.[0];
    if (!user?.localId) return null;

    const verified: VerifiedUser = {
      uid: user.localId,
      email: user.email || '',
    };
    tokenCache.set(cacheKey, { user: verified, expiresAt: Date.now() + 60_000 });
    return verified;
  } catch {
    return null;
  }
}

async function requireAuthenticatedUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      ok: false,
      error: 'Please sign in with Google before sending WhatsApp Cloud API messages.',
    });
    return;
  }
  const idToken = authHeader.slice(7).trim();
  const verified = await verifyFirebaseIdToken(idToken);
  if (!verified) {
    res.status(401).json({
      ok: false,
      error: 'Invalid or expired sign-in session. Please sign in with Google again.',
    });
    return;
  }
  req.verifiedUser = verified;
  next();
}

async function callMetaWhatsAppApi(params: {
  toDigits: string;
  mode: 'text' | 'template';
  message?: string;
  templateName?: string;
  templateLang?: string;
  templateParams?: string[];
}): Promise<{ ok: true; messageId: string; modeUsed: 'text' | 'template' } | { ok: false; status: number; error: string }> {
  const cfg = getWhatsAppConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      status: 503,
      error:
        'WhatsApp Cloud API is not configured yet. Add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in AI Studio Secrets.',
    };
  }

  let payload: Record<string, unknown>;
  if (params.mode === 'template') {
    const tplName = (params.templateName || cfg.callbackTemplateName || 'hello_world').trim();
    if (!/^[a-z0-9_]{1,100}$/i.test(tplName)) {
      return { ok: false, status: 400, error: 'Invalid WhatsApp template name format.' };
    }
    const tplLang =
      params.templateLang && /^[a-z]{2}(_[A-Z]{2})?$/.test(params.templateLang)
        ? params.templateLang
        : cfg.callbackTemplateLang;

    const cleanParams = (params.templateParams ?? [])
      .slice(0, 8)
      .map((p) => String(p ?? '').trim().slice(0, 300))
      .filter((p) => p.length > 0);

    const templateObj: Record<string, unknown> = {
      name: tplName,
      language: { code: tplLang },
    };
    if (cleanParams.length > 0 && tplName !== 'hello_world') {
      templateObj.components = [
        {
          type: 'body',
          parameters: cleanParams.map((text) => ({ type: 'text', text })),
        },
      ];
    }

    payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: params.toDigits,
      type: 'template',
      template: templateObj,
    };
  } else {
    const cleanMsg = String(params.message ?? '').trim();
    if (!cleanMsg) {
      return { ok: false, status: 400, error: 'Message text cannot be empty.' };
    }
    payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: params.toDigits,
      type: 'text',
      text: {
        preview_url: false,
        body: cleanMsg.slice(0, 2000),
      },
    };
  }

  // Strictly hardcoded Meta Graph API origin (zero SSRF surface)
  const metaUrl = `https://graph.facebook.com/${cfg.apiVersion}/${cfg.phoneNumberId}/messages`;

  try {
    const metaRes = await fetch(metaUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const metaJson = (await metaRes.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string; code?: number; error_subcode?: number };
    };

    if (!metaRes.ok) {
      const code = metaJson.error?.code;
      const metaMsg = metaJson.error?.message || `Meta WhatsApp API error (${metaRes.status})`;
      let friendly = metaMsg;
      if (code === 131047) {
        friendly =
          '24-hour customer care window closed for free-form text. Send an approved WhatsApp Template message instead.';
      } else if (code === 190) {
        friendly =
          'WhatsApp Cloud API Access Token expired or invalid. Update WHATSAPP_ACCESS_TOKEN in Secrets.';
      }
      return { ok: false, status: metaRes.status >= 400 && metaRes.status < 500 ? 400 : 502, error: friendly };
    }

    return {
      ok: true,
      messageId: metaJson.messages?.[0]?.id || 'sent',
      modeUsed: params.mode,
    };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'Unable to reach Meta WhatsApp Cloud API. Please try again.',
    };
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Safe configuration status endpoint (never exposes secrets)
  app.get('/api/whatsapp/status', (_req, res) => {
    const cfg = getWhatsAppConfig();
    res.json({
      configured: cfg.configured,
      apiVersion: cfg.apiVersion,
      ownerPhoneConfigured: Boolean(cfg.ownerPhoneRaw),
      ownerPhoneMasked: maskPhone(cfg.ownerPhoneRaw),
      callbackTemplateName: cfg.callbackTemplateName || '',
      callbackTemplateLang: cfg.callbackTemplateLang,
    });
  });

  // Authenticated Meta WhatsApp Cloud API send route
  app.post('/api/whatsapp/send', requireAuthenticatedUser, async (req: AuthenticatedRequest, res) => {
    const uid = req.verifiedUser?.uid || 'anon';
    if (!checkRateLimit(uid)) {
      res.status(429).json({
        ok: false,
        error: 'Rate limit exceeded. Please wait a minute before sending more messages.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      to?: string;
      toOwner?: boolean;
      mode?: 'text' | 'template' | 'auto';
      message?: string;
      templateName?: string;
      templateLang?: string;
      templateParams?: string[];
    };

    const cfg = getWhatsAppConfig();
    const targetRaw = body.toOwner ? cfg.ownerPhoneRaw : body.to;
    const norm = normalizeWhatsAppDigits(targetRaw);
    if (!norm.ok) {
      res.status(400).json({ ok: false, error: norm.error });
      return;
    }

    const requestedMode = body.mode || 'text';
    const resolvedMode: 'text' | 'template' =
      requestedMode === 'template'
        ? 'template'
        : requestedMode === 'auto'
        ? cfg.callbackTemplateName
          ? 'template'
          : 'text'
        : 'text';

    const result = await callMetaWhatsAppApi({
      toDigits: norm.digits,
      mode: resolvedMode,
      message: body.message,
      templateName: body.templateName || (resolvedMode === 'template' ? cfg.callbackTemplateName : undefined),
      templateLang: body.templateLang || cfg.callbackTemplateLang,
      templateParams: Array.isArray(body.templateParams) ? body.templateParams : [],
    });

    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }

    res.json({
      ok: true,
      messageId: result.messageId,
      to: maskPhone(norm.digits),
      modeUsed: result.modeUsed,
    });
  });

  // Authenticated test send endpoint (sends to owner WhatsApp number using approved template or text)
  app.post('/api/whatsapp/test', requireAuthenticatedUser, async (req: AuthenticatedRequest, res) => {
    const uid = req.verifiedUser?.uid || 'anon';
    if (!checkRateLimit(uid, 5, 60_000)) {
      res.status(429).json({ ok: false, error: 'Too many test requests. Please wait 1 minute.' });
      return;
    }

    const cfg = getWhatsAppConfig();
    const body = (req.body ?? {}) as { to?: string; mode?: 'text' | 'template' };
    const norm = normalizeWhatsAppDigits(body.to || cfg.ownerPhoneRaw);
    if (!norm.ok) {
      res.status(400).json({ ok: false, error: norm.error });
      return;
    }

    const mode: 'text' | 'template' = body.mode === 'text' ? 'text' : 'template';
    const result = await callMetaWhatsAppApi({
      toDigits: norm.digits,
      mode,
      templateName: cfg.callbackTemplateName || 'hello_world',
      templateLang: cfg.callbackTemplateName ? cfg.callbackTemplateLang : 'en_US',
      message:
        'PolicyGuruji CRM — WhatsApp Cloud API कनेक्शन यशस्वी! आता 5 मिनिटे अगोदर लीड कॉल रिमाइंडर ऑटोमॅटिक येतील.',
      templateParams: cfg.callbackTemplateName
        ? ['PolicyGuruji Test', 'Lead Alert', 'Today', '5 Mins']
        : [],
    });

    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }

    res.json({
      ok: true,
      messageId: result.messageId,
      to: maskPhone(norm.digits),
      modeUsed: result.modeUsed,
    });
  });

  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';

    if (hmrDisabled) {
      const noHmrClientShim = `
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
class ErrorOverlay extends HTMLElement {}
export { ErrorOverlay, createHotContext, injectQuery, removeStyle, updateStyle };
`;
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(noHmrClientShim);
      });
    }

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: hmrDisabled ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PolicyGuruji CRM server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PolicyGuruji CRM server:', err);
  process.exit(1);
});
