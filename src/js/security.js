const LOCAL_ACCOUNTS_KEY = 'pribudget_local_accounts_v1';
const LOCAL_SESSION_KEY = 'pribudget_local_session_v1';
const PIN_PREFIX = 'pribudget_pin_v1:';
const PIN_UNLOCK_PREFIX = 'pribudget_pin_unlocked_v1:';
const PREFS_THEME_KEY = 'pribudget_theme';
const PREFS_LANG_KEY = 'pribudget_language';

function bytesToHex(bytes) {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex) {
  const bytes = new Uint8Array(Math.floor(hex.length / 2));
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function randomHex(byteLength = 16) {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export async function hashSecret(secret, saltHex = randomHex(16), iterations = 100000) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Secure cryptography is unavailable in this browser.');
  }
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(String(secret)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: hexToBytes(saltHex), iterations },
    keyMaterial,
    256
  );
  return { salt: saltHex, iterations, hash: bytesToHex(new Uint8Array(bits)) };
}

export async function verifySecret(secret, record) {
  if (!record?.salt || !record?.hash) return false;
  const computed = await hashSecret(secret, record.salt, record.iterations || 100000);
  if (computed.hash.length !== record.hash.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.hash.length; i += 1) {
    diff |= computed.hash.charCodeAt(i) ^ record.hash.charCodeAt(i);
  }
  return diff === 0;
}

export function getSavedTheme() {
  const theme = localStorage.getItem(PREFS_THEME_KEY);
  return ['beige', 'light', 'dark'].includes(theme) ? theme : 'beige';
}

export function saveThemePreference(theme) {
  if (['beige', 'light', 'dark'].includes(theme)) localStorage.setItem(PREFS_THEME_KEY, theme);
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
  const found = accounts.find(acc => acc.email === normalizedEmail);
  if (!found || !(await verifySecret(password, found.passwordHash))) {
    const err = new Error('INVALID_CREDENTIALS');
    err.code = 'INVALID_CREDENTIALS';
    throw err;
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
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed?.hash && parsed?.salt ? parsed : null;
  } catch {
    return null;
  }
}

export function hasPinEnabled(scope = 'demo') {
  return Boolean(getPinConfig(scope));
}

const PIN_ATTEMPTS_PREFIX = 'pribudget_pin_attempts_v1:';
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
    clearPinFailures(scope);
    markPinUnlocked(scope);
  } else {
    recordPinFailure(scope);
  }
  return ok;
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
  } catch {
    // Ignore storage quota issues.
  }
}

export function clearPinUnlocked(scope = 'demo') {
  try {
    sessionStorage.removeItem(`${PIN_UNLOCK_PREFIX}${scope}`);
  } catch {
    // Ignore storage quota issues.
  }
}
