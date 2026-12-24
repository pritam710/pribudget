const LOCAL_ACCOUNTS_KEY = 'pribudget_local_accounts_v1';
const LOCAL_SESSION_KEY = 'pribudget_local_session_v1';
const PIN_PREFIX = 'pribudget_pin_v1:';
const PIN_UNLOCK_PREFIX = 'pribudget_pin_unlocked_v1:';
const PREFS_THEME_KEY = 'pribudget_theme';
const PREFS_LANG_KEY = 'pribudget_language';

export const PBKDF2_ITERATIONS = 100000;
export const PBKDF2_ALGO = 'PBKDF2-SHA256';
export const PIN_IDLE_TIMEOUT_MS = 5 * 60 * 1000;

function bytesToHex(bytes) {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  const clean = String(hex || '').trim();
  const bytes = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function isValidHex(value) {
  return typeof value === 'string' && value.length > 0 && value.length % 2 === 0 && /^[0-9a-f]+$/i.test(value);
}

function constantTimeEqual(a, b) {
  const strA = String(a || '');
  const strB = String(b || '');
  if (strA.length !== strB.length) return false;
  let diff = 0;
  for (let i = 0; i < strA.length; i += 1) {
    diff |= strA.charCodeAt(i) ^ strB.charCodeAt(i);
  }
  return diff === 0;
}

function randomHex(byteLength = 16) {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

async function sha256Hex(value) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Secure cryptography is unavailable in this browser.');
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value)));
  return bytesToHex(new Uint8Array(digest));
}

export async function hashSecret(secret, saltHex = randomHex(16), iterations = PBKDF2_ITERATIONS) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Secure cryptography is unavailable in this browser.');
  }
  const safeIterations = Math.max(1000, Math.round(Number(iterations) || PBKDF2_ITERATIONS));
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(String(secret)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: hexToBytes(saltHex), iterations: safeIterations },
    keyMaterial,
    256
  );
  return {
    algo: PBKDF2_ALGO,
    salt: saltHex,
    iterations: safeIterations,
    hash: bytesToHex(new Uint8Array(bits))
  };
}

export function needsHashUpgrade(record) {
  if (!record || typeof record !== 'object') return true;
  if (record.algo !== PBKDF2_ALGO) return true;
  if (!isValidHex(record.salt) || record.salt.length < 32) return true;
  if (!isValidHex(record.hash) || record.hash.length !== 64) return true;
  if ((Number(record.iterations) || 0) < PBKDF2_ITERATIONS) return true;
  return false;
}

export async function verifySecret(secret, record) {
  if (!record) return false;
  // Legacy unsalted SHA-256 string format ("sha256:<hex>" or raw 64-char hex)
  if (typeof record === 'string') {
    const clean = record.startsWith('sha256:') ? record.slice(7) : record;
    if (!isValidHex(clean) || clean.length !== 64) return false;
    const digest = await sha256Hex(secret);
    return constantTimeEqual(digest, clean.toLowerCase());
  }
  if (typeof record !== 'object') return false;
  if (!record.hash || !isValidHex(record.hash)) return false;
  // Legacy SHA-256 object format without PBKDF2 salt
  if (!record.salt) {
    if (record.hash.length !== 64) return false;
    const digest = await sha256Hex(secret);
    return constantTimeEqual(digest, record.hash.toLowerCase());
  }
  if (!isValidHex(record.salt)) return false;
  const iterations = Math.max(1000, Math.round(Number(record.iterations) || PBKDF2_ITERATIONS));
  const computed = await hashSecret(secret, record.salt, iterations);
  return constantTimeEqual(computed.hash, record.hash.toLowerCase());
}

export function getSavedTheme() {
  const theme = localStorage.getItem(PREFS_THEME_KEY);
  return ['light', 'dark', 'beige'].includes(theme) ? theme : 'light';
}

export function saveThemePreference(theme) {
  if (['light', 'dark', 'beige'].includes(theme)) localStorage.setItem(PREFS_THEME_KEY, theme);
}

export function getSavedLanguage() {
  const lang = localStorage.getItem(PREFS_LANG_KEY);
  return ['en', 'hi', 'mr'].includes(lang) ? lang : 'en';
}

export function saveLanguagePreference(lang) {
  if (['en', 'hi', 'mr'].includes(lang)) localStorage.setItem(PREFS_LANG_KEY, lang);
}

function readLocalAccounts() {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalAccounts(accounts) {
  localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function getLocalSession() {
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed?.id || !parsed?.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearLocalSession() {
  localStorage.removeItem(LOCAL_SESSION_KEY);
}

export async function registerLocalAccount({ email, password, fullName = '', acceptedLegalAt = new Date().toISOString() }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const accounts = readLocalAccounts();
  if (accounts.some(acc => acc.email === normalizedEmail)) {
    const err = new Error('ACCOUNT_EXISTS');
    err.code = 'ACCOUNT_EXISTS';
    throw err;
  }
  const passwordHash = await hashSecret(password);
  const user = {
    id: `local_${randomHex(8)}`,
    email: normalizedEmail,
    fullName: String(fullName || '').trim(),
    acceptedLegalAt,
    createdAt: new Date().toISOString()
  };
  accounts.push({ ...user, passwordHash });
  writeLocalAccounts(accounts);
  localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(user));
  return user;
}

export async function signInLocalAccount(email, password) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const accounts = readLocalAccounts();
  const foundIdx = accounts.findIndex(acc => acc.email === normalizedEmail);
  const found = foundIdx >= 0 ? accounts[foundIdx] : null;
  if (!found || !(await verifySecret(password, found.passwordHash))) {
    const err = new Error('INVALID_CREDENTIALS');
    err.code = 'INVALID_CREDENTIALS';
    throw err;
  }
  if (needsHashUpgrade(found.passwordHash)) {
    accounts[foundIdx] = { ...found, passwordHash: await hashSecret(password) };
    writeLocalAccounts(accounts);
  }
  const user = { id: found.id, email: found.email, fullName: found.fullName || '', createdAt: found.createdAt };
  localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(user));
  return user;
}

export function isValidPin(pin) {
  return /^\d{4}$/.test(String(pin || ''));
}

export function getPinConfig(scope = 'demo') {
  try {
    const raw = localStorage.getItem(`${PIN_PREFIX}${scope}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed === 'string' && parsed.length >= 64) return parsed;
    return parsed?.hash ? parsed : null;
  } catch {
    return null;
  }
}

export function hasPinEnabled(scope = 'demo') {
  return Boolean(getPinConfig(scope));
}

const PIN_ATTEMPTS_PREFIX = 'pribudget_pin_attempts_v1:';
const PIN_LAST_ACTIVE_PREFIX = 'pribudget_pin_active_v1:';
const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCKOUT_MS = 30 * 1000;

export function getPinLockoutStatus(scope = 'demo') {
  try {
    const raw = localStorage.getItem(`${PIN_ATTEMPTS_PREFIX}${scope}`);
    const parsed = raw ? JSON.parse(raw) : null;
    const attempts = Math.max(0, Number(parsed?.attempts) || 0);
    const lockedUntil = Number(parsed?.lockedUntil) || 0;
    const remainingMs = Math.max(0, lockedUntil - Date.now());
    return {
      attempts,
      lockedUntil,
      locked: remainingMs > 0,
      remainingSeconds: Math.ceil(remainingMs / 1000),
      attemptsLeft: Math.max(0, MAX_PIN_ATTEMPTS - attempts)
    };
  } catch {
    return { attempts: 0, lockedUntil: 0, locked: false, remainingSeconds: 0, attemptsLeft: MAX_PIN_ATTEMPTS };
  }
}

export function recordPinFailure(scope = 'demo') {
  const current = getPinLockoutStatus(scope);
  const attempts = current.locked ? current.attempts : current.attempts + 1;
  const lockedUntil = attempts >= MAX_PIN_ATTEMPTS ? Date.now() + PIN_LOCKOUT_MS : 0;
  try {
    localStorage.setItem(`${PIN_ATTEMPTS_PREFIX}${scope}`, JSON.stringify({ attempts, lockedUntil }));
  } catch {
    // Ignore storage quota issues.
  }
  return getPinLockoutStatus(scope);
}

export function clearPinFailures(scope = 'demo') {
  try {
    localStorage.removeItem(`${PIN_ATTEMPTS_PREFIX}${scope}`);
  } catch {
    // Ignore storage quota issues.
  }
}

export async function setPinForScope(scope, pin) {
  if (!isValidPin(pin)) throw new Error('INVALID_PIN');
  const record = await hashSecret(pin);
  localStorage.setItem(`${PIN_PREFIX}${scope}`, JSON.stringify({ ...record, updatedAt: new Date().toISOString() }));
  clearPinFailures(scope);
  markPinUnlocked(scope);
}

export function removePinForScope(scope) {
  localStorage.removeItem(`${PIN_PREFIX}${scope}`);
  disableBiometricForScope(scope);
  clearPinFailures(scope);
  clearPinUnlocked(scope);
}

export async function verifyPinForScope(scope, pin) {
  const status = getPinLockoutStatus(scope);
  if (status.locked) return false;
  if (!isValidPin(pin)) return false;
  const record = getPinConfig(scope);
  if (!record) return true;
  const ok = await verifySecret(pin, record);
  if (ok) {
    if (needsHashUpgrade(record)) {
      try {
        const upgraded = await hashSecret(pin);
        localStorage.setItem(`${PIN_PREFIX}${scope}`, JSON.stringify({ ...upgraded, updatedAt: new Date().toISOString() }));
      } catch {
        // Ignore storage quota issues during transparent upgrade.
      }
    }
    clearPinFailures(scope);
    markPinUnlocked(scope);
  } else {
    recordPinFailure(scope);
  }
  return ok;
}

export function recordPinActivity(scope = 'demo', timestamp = Date.now()) {
  try {
    sessionStorage.setItem(`${PIN_LAST_ACTIVE_PREFIX}${scope}`, String(timestamp));
  } catch {
    // Ignore storage quota issues.
  }
}

export function getPinLastActive(scope = 'demo') {
  try {
    const val = Number(sessionStorage.getItem(`${PIN_LAST_ACTIVE_PREFIX}${scope}`));
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

export function shouldAutoLockPin(scope = 'demo', now = Date.now()) {
  if (!hasPinEnabled(scope) || !isPinUnlocked(scope)) return false;
  const lastActive = getPinLastActive(scope);
  if (!lastActive) return false;
  return (now - lastActive) >= PIN_IDLE_TIMEOUT_MS;
}

export function isPinUnlocked(scope = 'demo') {
  try {
    return sessionStorage.getItem(`${PIN_UNLOCK_PREFIX}${scope}`) === '1';
  } catch {
    return false;
  }
}

export function markPinUnlocked(scope = 'demo') {
  try {
    sessionStorage.setItem(`${PIN_UNLOCK_PREFIX}${scope}`, '1');
    recordPinActivity(scope);
  } catch {
    // Ignore storage quota issues.
  }
}

export function clearPinUnlocked(scope = 'demo') {
  try {
    sessionStorage.removeItem(`${PIN_UNLOCK_PREFIX}${scope}`);
    sessionStorage.removeItem(`${PIN_LAST_ACTIVE_PREFIX}${scope}`);
  } catch {
    // Ignore storage quota issues.
  }
}

/* WebAuthn Platform Biometrics (Fingerprint / Face ID / Windows Hello) */
const BIOMETRIC_PREFIX = 'pribudget_biometric_v1:';

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url) {
  const padded = String(b64url || '').replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function isBiometricSupported() {
  if (!globalThis.isSecureContext || !globalThis.PublicKeyCredential || !navigator.credentials) {
    return false;
  }
  if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') {
    return false;
  }
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function getBiometricConfig(scope = 'demo') {
  try {
    const raw = localStorage.getItem(`${BIOMETRIC_PREFIX}${scope}`);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed?.credentialId ? parsed : null;
  } catch {
    return null;
  }
}

export function hasBiometricEnabled(scope = 'demo') {
  return Boolean(getBiometricConfig(scope));
}

export function disableBiometricForScope(scope = 'demo') {
  try {
    localStorage.removeItem(`${BIOMETRIC_PREFIX}${scope}`);
  } catch {
    // Ignore storage quota issues.
  }
}

function isLocalOrIpHostname(hostname = '') {
  if (!hostname) return true;
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) return true;
  if (hostname.includes(':')) return true;
  return false;
}

export async function enableBiometricForScope(scope = 'demo', displayName = 'PriBudget User') {
  const supported = await isBiometricSupported();
  if (!supported) {
    const err = new Error('BIOMETRIC_UNAVAILABLE');
    err.code = 'BIOMETRIC_UNAVAILABLE';
    err.name = 'NotSupportedError';
    throw err;
  }
  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);
  const userId = new Uint8Array(16);
  crypto.getRandomValues(userId);
  const cleanName = String(displayName || scope || 'PriBudget User').trim().slice(0, 64) || 'PriBudget User';
  const rp = { name: 'PriBudget' };

  const publicKey = {
    challenge,
    rp,
    user: {
      id: userId,
      name: cleanName,
      displayName: cleanName
    },
    pubKeyCredParams: [
      { type: 'public-key', alg: -7 },
      { type: 'public-key', alg: -257 }
    ],
    authenticatorSelection: {
      authenticatorAttachment: 'platform',
      userVerification: 'required',
      residentKey: 'discouraged',
      requireResidentKey: false
    },
    timeout: 60000,
    attestation: 'none'
  };

  const credential = await navigator.credentials.create({ publicKey });

  if (!credential?.rawId) {
    const err = new Error('BIOMETRIC_FAILED');
    err.code = 'BIOMETRIC_FAILED';
    throw err;
  }

  const record = {
    credentialId: bytesToBase64Url(new Uint8Array(credential.rawId)),
    ...(!isLocalOrIpHostname(location.hostname) ? { host: location.hostname } : {}),
    createdAt: new Date().toISOString()
  };
  localStorage.setItem(`${BIOMETRIC_PREFIX}${scope}`, JSON.stringify(record));
  return record;
}

export async function verifyBiometricForScope(scope = 'demo') {
  const record = getBiometricConfig(scope);
  if (!record?.credentialId) return { ok: false, reason: 'missing' };
  const supported = await isBiometricSupported();
  if (!supported) return { ok: false, reason: 'unavailable', errorName: 'NotSupportedError' };

  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);

  const publicKey = {
    challenge,
    allowCredentials: [{
      type: 'public-key',
      id: base64UrlToBytes(record.credentialId),
      transports: ['internal']
    }],
    userVerification: 'required',
    timeout: 60000
  };

  if (record.rpId && !isLocalOrIpHostname(record.rpId) && record.rpId === location.hostname) {
    publicKey.rpId = record.rpId;
  }

  try {
    const assertion = await navigator.credentials.get({ publicKey });
    if (!assertion?.rawId) return { ok: false, reason: 'failed' };
    const returnedId = bytesToBase64Url(new Uint8Array(assertion.rawId));
    if (returnedId !== record.credentialId) return { ok: false, reason: 'mismatch' };
    clearPinFailures(scope);
    markPinUnlocked(scope);
    return { ok: true };
  } catch (error) {
    const errorName = error?.name || 'Error';
    if (errorName === 'NotAllowedError' || errorName === 'AbortError') {
      return { ok: false, reason: 'cancelled', errorName, error };
    }
    return { ok: false, reason: 'failed', errorName, error };
  }
}

/* First-time onboarding & dismissible section helper tips (per scope) */
const ONBOARDING_PREFIX = 'pribudget_onboarding_seen_v1:';
const HELPER_TIPS_PREFIX = 'pribudget_helper_tips_dismissed_v1:';

export function hasSeenOnboarding(scope = 'demo') {
  try {
    return localStorage.getItem(`${ONBOARDING_PREFIX}${scope}`) === '1';
  } catch {
    return false;
  }
}

export function markOnboardingSeen(scope = 'demo') {
  try {
    localStorage.setItem(`${ONBOARDING_PREFIX}${scope}`, '1');
  } catch {
    // Ignore storage quota issues.
  }
}

export function getDismissedTips(scope = 'demo') {
  try {
    const raw = localStorage.getItem(`${HELPER_TIPS_PREFIX}${scope}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function dismissHelperTip(scope = 'demo', tipKey = '') {
  if (!tipKey) return;
  try {
    const current = new Set(getDismissedTips(scope));
    current.add(tipKey);
    localStorage.setItem(`${HELPER_TIPS_PREFIX}${scope}`, JSON.stringify([...current]));
  } catch {
    // Ignore storage quota issues.
  }
}
