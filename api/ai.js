'use strict';

/**
 * PriBudget Zero-Dependency Vercel Serverless AI Proxy (/api/ai)
 * - Uses native Node.js fetch() (zero npm dependencies).
 * - Keeps GEMINI_API_KEY strictly on the server (never logged or returned).
 * - Supports GET health check and POST tasks: "assistant" and "estimate_value".
 */

const MAX_PAYLOAD_BYTES = 16 * 1024;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const PRIMARY_MODEL = 'gemini-2.5-flash';
const FALLBACK_MODEL = 'gemini-2.5-flash-lite';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const GEMINI_TIMEOUT_MS = 15000;

const ALLOWED_EXACT_ORIGINS = new Set([
  'https://pritam710.github.io',
  'https://pribudget.vercel.app'
]);

const ALLOWED_TASKS = new Set(['assistant', 'estimate_value']);
const ALLOWED_ASSET_TYPES = new Set(['real_estate', 'vehicle']);
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const SENSITIVE_KEY_PATTERN = /(password|passwd|secret|apikey|api_key|pin|token|authorization|credential)/i;

// Best-effort in-memory per-IP rate limiter (resets on cold start).
const rateLimitStore = new Map();

function resetRateLimit() {
  rateLimitStore.clear();
}

function getClientIp(req) {
  const fwd = req.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  const realIp = req.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip, now = Date.now()) {
  if (rateLimitStore.size > 1000) {
    for (const [k, entry] of rateLimitStore.entries()) {
      if (now - entry.windowStart >= RATE_LIMIT_WINDOW_MS) {
        rateLimitStore.delete(k);
      }
    }
  }
  let entry = rateLimitStore.get(ip);
  if (!entry || now - entry.windowStart >= RATE_LIMIT_WINDOW_MS) {
    entry = { windowStart: now, count: 0 };
    rateLimitStore.set(ip, entry);
  }
  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    const retryAfterSec = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (now - entry.windowStart)) / 1000));
    return { allowed: false, retryAfterSec };
  }
  entry.count += 1;
  return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS - entry.count };
}

function isAllowedOrigin(origin, hostHeader) {
  if (!origin || typeof origin !== 'string') return false;
  if (ALLOWED_EXACT_ORIGINS.has(origin)) return true;
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
    return true;
  }
  if (parsed.protocol === 'https:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
    return true;
  }
  if (hostHeader && typeof hostHeader === 'string') {
    const cleanHost = hostHeader.split(':')[0].toLowerCase();
    if (parsed.hostname.toLowerCase() === cleanHost) return true;
  }
  return false;
}

function applyCorsHeaders(req, res) {
  const origin = req.headers?.origin;
  const host = req.headers?.host;
  res.setHeader('Vary', 'Origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  if (origin && isAllowedOrigin(origin, host)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
    return true;
  }
  if (!origin) return true;
  return false;
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readRequestBody(req) {
  const contentLength = Number(req.headers?.['content-length'] || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_PAYLOAD_BYTES) {
    const err = new Error('Payload too large.');
    err.statusCode = 413;
    throw err;
  }

  // Vercel often pre-parses JSON req.body.
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > MAX_PAYLOAD_BYTES) {
        const err = new Error('Payload too large.');
        err.statusCode = 413;
        throw err;
      }
      try {
        return JSON.parse(req.body);
      } catch {
        const err = new Error('Invalid JSON payload.');
        err.statusCode = 400;
        throw err;
      }
    }
    if (Buffer.isBuffer(req.body)) {
      if (req.body.length > MAX_PAYLOAD_BYTES) {
        const err = new Error('Payload too large.');
        err.statusCode = 413;
        throw err;
      }
      try {
        return JSON.parse(req.body.toString('utf8'));
      } catch {
        const err = new Error('Invalid JSON payload.');
        err.statusCode = 400;
        throw err;
      }
    }
    if (typeof req.body === 'object') {
      const serialized = JSON.stringify(req.body);
      if (Buffer.byteLength(serialized, 'utf8') > MAX_PAYLOAD_BYTES) {
        const err = new Error('Payload too large.');
        err.statusCode = 413;
        throw err;
      }
      return req.body;
    }
  }

  // Fallback raw stream reader for plain Node HTTP servers / mocks.
  if (typeof req.on !== 'function') {
    return {};
  }
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_PAYLOAD_BYTES) {
      const err = new Error('Payload too large.');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(buf);
  }
  if (!totalBytes) return {};
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('Invalid JSON payload.');
    err.statusCode = 400;
    throw err;
  }
}

function sanitizeContextValue(value, depth = 0) {
  if (depth > 4) return undefined;
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') return value.slice(0, 180);
  if (Array.isArray(value)) {
    return value.slice(0, 40).map(item => sanitizeContextValue(item, depth + 1)).filter(v => v !== undefined);
  }
  if (typeof value === 'object') {
    const clean = {};
    for (const key of Object.keys(value)) {
      if (UNSAFE_KEYS.has(key) || SENSITIVE_KEY_PATTERN.test(key)) continue;
      const sanitized = sanitizeContextValue(value[key], depth + 1);
      if (sanitized !== undefined) clean[key] = sanitized;
    }
    return clean;
  }
  return undefined;
}

const ASSISTANT_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    action: {
      type: 'STRING',
      enum: [
        'add_loan',
        'edit_loan',
        'delete_loan',
        'add_income',
        'add_asset',
        'add_bill',
        'edit_bill',
        'add_insurance',
        'add_expense',
        'log_emi',
        'log_part_payment',
        'answer_question'
      ]
    },
    summary: { type: 'STRING' },
    answer: { type: 'STRING' },
    targetId: { type: 'STRING' },
    matchName: { type: 'STRING' },
    fields: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        name: { type: 'STRING' },
        lender: { type: 'STRING' },
        loanType: { type: 'STRING', enum: ['reducing', 'interest_only', 'flat'] },
        compounding: { type: 'STRING', enum: ['monthly', 'quarterly', 'annually'] },
        originalPrincipal: { type: 'NUMBER' },
        outstandingBalance: { type: 'NUMBER' },
        annualRate: { type: 'NUMBER' },
        tenureMonths: { type: 'NUMBER' },
        monthlyEmi: { type: 'NUMBER' },
        amount: { type: 'NUMBER' },
        monthlyAmount: { type: 'NUMBER' },
        principal: { type: 'NUMBER' },
        baseRent: { type: 'NUMBER' },
        tenantLightBill: { type: 'NUMBER' },
        incomeType: { type: 'STRING', enum: ['direct', 'rental', 'lending'] },
        assetType: { type: 'STRING', enum: ['real_estate', 'vehicle', 'fd_rd', 'equity', 'gold', 'cash_bank', 'other'] },
        value: { type: 'NUMBER' },
        policyName: { type: 'STRING' },
        insurer: { type: 'STRING' },
        policyType: { type: 'STRING', enum: ['health', 'life', 'vehicle', 'other'] },
        sumAssured: { type: 'NUMBER' },
        premiumAmount: { type: 'NUMBER' },
        billingCycle: { type: 'STRING', enum: ['monthly', 'quarterly', 'annual'] },
        renewalDate: { type: 'STRING' },
        note: { type: 'STRING' },
        notes: { type: 'STRING' },
        startDate: { type: 'STRING' },
        icon: { type: 'STRING' }
      }
    }
  },
  required: ['action', 'summary']
};

const ESTIMATE_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    low: { type: 'NUMBER' },
    mid: { type: 'NUMBER' },
    high: { type: 'NUMBER' },
    estimatedValue: { type: 'NUMBER' },
    summary: { type: 'STRING' },
    basis: { type: 'STRING' },
    asOf: { type: 'STRING' }
  },
  required: ['low', 'mid', 'high', 'estimatedValue', 'summary', 'basis', 'asOf']
};

function safeParseJson(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
    if (fenced) {
      try { return JSON.parse(fenced[1].trim()); } catch { return null; }
    }
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try { return JSON.parse(raw.slice(start, end + 1)); } catch { return null; }
    }
    return null;
  }
}

function extractGenerateContentText(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts.map(p => (typeof p?.text === 'string' ? p.text : '')).join('').trim();
}

function createTimeoutSignal(timeoutMs = GEMINI_TIMEOUT_MS) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return { signal: AbortSignal.timeout(timeoutMs), cleanup: () => {} };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => {
    const err = new Error('The operation was aborted due to timeout');
    err.name = 'TimeoutError';
    controller.abort(err);
  }, timeoutMs);
  if (typeof timer.unref === 'function') timer.unref();
  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timer)
  };
}

function isTimeoutError(err) {
  if (!err) return false;
  return err.name === 'TimeoutError'
    || err.name === 'AbortError'
    || err.cause?.name === 'TimeoutError'
    || err.cause?.name === 'AbortError';
}

async function callGeminiWithFallback({ apiKey, systemInstruction, userText, responseSchema }) {
  const models = [PRIMARY_MODEL, FALLBACK_MODEL];
  let lastError = null;

  for (let i = 0; i < models.length; i += 1) {
    const model = models[i];
    const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;
    const body = {
      system_instruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: userText }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema
      }
    };

    const { signal, cleanup } = createTimeoutSignal(GEMINI_TIMEOUT_MS);
    let response;
    let json = null;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify(body),
        signal
      });
      if (response.ok) {
        json = await response.json();
      }
    } catch (err) {
      if (isTimeoutError(err)) {
        const timeoutErr = new Error('AI upstream request timed out. Please try again.');
        timeoutErr.statusCode = 504;
        throw timeoutErr;
      }
      throw err;
    } finally {
      cleanup();
    }

    if (response.ok) {
      const text = extractGenerateContentText(json);
      const parsed = safeParseJson(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        const err = new Error('AI returned malformed JSON.');
        err.statusCode = 502;
        throw err;
      }
      return { model, data: parsed };
    }

    const status = response.status;
    let detail = `AI upstream HTTP ${status}`;
    try {
      const errBody = await response.json();
      if (errBody?.error?.message) {
        detail = String(errBody.error.message).slice(0, 200);
      }
    } catch {
      // Keep generic HTTP detail.
    }

    lastError = new Error(detail);
    lastError.statusCode = status === 429 ? 429 : status >= 500 ? 503 : 502;

    // Fallback to Flash-Lite only on rate-limit or overload.
    if ((status === 429 || status === 503) && i < models.length - 1) {
      continue;
    }
    throw lastError;
  }

  throw lastError || new Error('AI service unavailable.');
}

function normalizeEstimatePayload(raw, fallbackDate) {
  const num = v => {
    const n = Math.round(Number(v) || 0);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  let low = num(raw.low);
  let mid = num(raw.mid ?? raw.estimatedValue);
  let high = num(raw.high);
  if (!mid && (low || high)) mid = Math.round((low + high) / 2);
  if (!low && mid) low = Math.round(mid * 0.9);
  if (!high && mid) high = Math.round(mid * 1.1);
  const ordered = [low, mid, high].sort((a, b) => a - b);
  low = ordered[0];
  mid = ordered[1];
  high = ordered[2];
  return {
    low,
    mid,
    high,
    estimatedValue: mid,
    summary: String(raw.summary || 'Estimated using current Indian market benchmarks.').trim().slice(0, 320),
    basis: String(raw.basis || 'Indian market benchmark estimate').trim().slice(0, 160),
    asOf: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.asOf || '')) ? String(raw.asOf) : fallbackDate
  };
}

async function handleAssistantTask(apiKey, body) {
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt) {
    const err = new Error('Missing prompt.');
    err.statusCode = 400;
    throw err;
  }
  if (prompt.length > 1200) {
    const err = new Error('Prompt must be 1200 characters or fewer.');
    err.statusCode = 400;
    throw err;
  }
  const safeContext = sanitizeContextValue(body.context || {}) || {};
  const today = new Date().toISOString().slice(0, 10);
  const systemInstruction = [
    'You are PriBudget AI, a precise personal-finance ledger assistant for an Indian household finance app (currency: INR ₹).',
    'Always return a single JSON object matching the required schema.',
    'If the user asks a question about balances, net worth, FOIR, EMIs, bills, insurances, savings, or interest, set action to "answer_question" and provide a concise, accurate answer using the supplied ledger JSON.',
    'If the user asks to add, edit, delete, or log an entry (including insurance policies with action "add_insurance"), choose the matching mutation action and populate fields accurately (use existing item IDs/names from the ledger context when editing, deleting, logging EMI, or logging part-payments).',
    'Convert lakhs/crores cleanly to full numbers (e.g. "6 lakh" -> 600000). Never invent missing balances; default startDate to today when adding a loan.',
    `Today: ${today}.`,
    `Current ledger JSON: ${JSON.stringify(safeContext)}`
  ].join('\n');

  const result = await callGeminiWithFallback({
    apiKey,
    systemInstruction,
    userText: prompt,
    responseSchema: ASSISTANT_RESPONSE_SCHEMA
  });

  return {
    ok: true,
    task: 'assistant',
    provider: 'pribudget-built-in',
    model: result.model,
    data: result.data
  };
}

async function handleEstimateValueTask(apiKey, body) {
  const assetType = String(body.assetType || '').trim();
  if (!ALLOWED_ASSET_TYPES.has(assetType)) {
    const err = new Error('Invalid assetType. Must be "real_estate" or "vehicle".');
    err.statusCode = 400;
    throw err;
  }
  const rawDetails = body.details && typeof body.details === 'object' && !Array.isArray(body.details)
    ? body.details
    : {};
  const details = {
    subtype: String(rawDetails.subtype || '').trim().slice(0, 60),
    locality: String(rawDetails.locality || '').trim().slice(0, 120),
    areaSqFt: Math.max(0, Number(rawDetails.areaSqFt) || 0),
    vehicleType: String(rawDetails.vehicleType || '').trim().slice(0, 40),
    model: String(rawDetails.model || '').trim().slice(0, 100),
    purchaseYear: Math.max(1980, Math.min(new Date().getFullYear() + 1, Math.round(Number(rawDetails.purchaseYear) || new Date().getFullYear()))),
    purchasePrice: Math.max(0, Math.round(Number(rawDetails.purchasePrice) || 0)),
    currentEstimatedValue: Math.max(0, Math.round(Number(rawDetails.currentEstimatedValue) || 0))
  };

  const today = new Date().toISOString().slice(0, 10);
  const marketGuidance = assetType === 'real_estate'
    ? 'Calibrate for realistic Indian real estate markets (tier-1, tier-2, tier-3 city locality benchmarks, ₹/sq.ft. norms, plot vs house/flat differences, and historical purchase-to-current appreciation). Keep low, mid, and high in full INR integers with a realistic band (typically ±8% to ±15%).'
    : 'Calibrate for realistic Indian used two-wheeler and car resale markets (OLX / Cars24 / Spinny / CarWale style demand, brand retention, age depreciation, and typical condition). Keep low, mid, and high in full INR integers with a realistic band (typically ±8% to ±15%).';

  const systemInstruction = [
    'You are PriBudget Valuation AI specializing in Indian household asset valuation (currency: INR ₹).',
    marketGuidance,
    'Always return strict JSON matching the schema with: low, mid, high, estimatedValue (equal to mid), summary (2 crisp lines max explaining the Indian market rationale), basis (short phrase like "Tier-2 locality sq.ft. trend" or "Indian used car resale curve"), and asOf (YYYY-MM-DD).',
    `Today: ${today}. Note that this is an indicative estimate only, not a certified appraisal.`
  ].join('\n');

  const userText = JSON.stringify({ assetType, details });
  const result = await callGeminiWithFallback({
    apiKey,
    systemInstruction,
    userText,
    responseSchema: ESTIMATE_RESPONSE_SCHEMA
  });

  return {
    ok: true,
    task: 'estimate_value',
    provider: 'pribudget-built-in',
    model: result.model,
    data: normalizeEstimatePayload(result.data, today)
  };
}

async function handler(req, res) {
  const originAllowed = applyCorsHeaders(req, res);
  const method = String(req.method || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    if (!originAllowed) {
      return sendJson(res, 403, { error: 'Origin not allowed.' });
    }
    res.statusCode = 204;
    res.end();
    return;
  }

  if (!originAllowed) {
    return sendJson(res, 403, { error: 'Origin not allowed.' });
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();

  if (method === 'GET') {
    return sendJson(res, 200, {
      available: Boolean(apiKey),
      provider: 'pribudget-built-in'
    });
  }

  if (method !== 'POST') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  const ip = getClientIp(req);
  const limit = checkRateLimit(ip);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    return sendJson(res, 429, { error: 'Too many requests. Please wait a minute and try again.' });
  }

  if (!apiKey) {
    return sendJson(res, 503, { error: 'Built-in AI is not configured on this deployment.' });
  }

  let body;
  try {
    body = await readRequestBody(req);
  } catch (err) {
    return sendJson(res, err.statusCode || 400, { error: err.message || 'Invalid request body.' });
  }

  const task = String(body?.task || '').trim();
  if (!ALLOWED_TASKS.has(task)) {
    return sendJson(res, 400, { error: 'Invalid task. Expected "assistant" or "estimate_value".' });
  }

  try {
    const payload = task === 'assistant'
      ? await handleAssistantTask(apiKey, body)
      : await handleEstimateValueTask(apiKey, body);
    return sendJson(res, 200, payload);
  } catch (err) {
    const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 502;
    return sendJson(res, status, { error: err.message || 'AI request failed.' });
  }
}

handler.__resetRateLimit = resetRateLimit;
handler.__constants = {
  MAX_PAYLOAD_BYTES,
  RATE_LIMIT_MAX_REQUESTS,
  PRIMARY_MODEL,
  FALLBACK_MODEL,
  GEMINI_TIMEOUT_MS
};

module.exports = handler;
