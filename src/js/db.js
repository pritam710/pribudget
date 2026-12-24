import {
  CLOUD_CONFIGURED,
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
  isValidSupabasePublicKey,
  isValidSupabaseUrl
} from './config.js';
import {
  clearLocalSession,
  getLocalSession,
  registerLocalAccount,
  signInLocalAccount
} from './security.js';

const DEMO_STORAGE_KEY = 'pribudget_demo_v1';
const USER_STORAGE_PREFIX = 'pribudget_user_v1:';
const LAST_SYNC_PREFIX = 'pribudget_last_sync_v1:';
const PENDING_SYNC_PREFIX = 'pribudget_pending_sync_v1:';
const SUPABASE_AUTH_STORAGE_KEY = 'pribudget-supabase-auth';
const SUPABASE_CDN_URL = 'https://esm.sh/@supabase/supabase-js@2';
const CLOUD_TABLE = 'ledger_documents';

const SENSITIVE_KEY_PATTERN = /(password|passwd|secret|apikey|api_key|pinhash|pin_hash|token|authorization|credential)/i;

let supabaseClient = null;
let activeUser = null;
let activeAuthMode = 'demo';
let storageKey = DEMO_STORAGE_KEY;
let onCloudStatus = () => {};
let onCloudState = () => {};
let lastSyncTimer = 0;
let localRevision = 0;
let cloudInitialLoadFinished = false;
let authSubscription = null;
let syncInFlight = null;

function isBrowserOnline() {
  if (typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean') return true;
  return navigator.onLine;
}

function getStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function metaKey(prefix, userId = activeUser?.id) {
  return userId ? `${prefix}${userId}` : '';
}

export function getLastSyncedAt(userId = activeUser?.id) {
  const store = getStorage();
  const key = metaKey(LAST_SYNC_PREFIX, userId);
  if (!store || !key) return '';
  try {
    return store.getItem(key) || '';
  } catch {
    return '';
  }
}

function setLastSyncedAt(isoTime, userId = activeUser?.id) {
  const store = getStorage();
  const key = metaKey(LAST_SYNC_PREFIX, userId);
  if (!store || !key) return;
  try {
    if (isoTime) store.setItem(key, isoTime);
    else store.removeItem(key);
  } catch {
    // Ignore storage quota errors on metadata.
  }
}

export function hasPendingCloudSync(userId = activeUser?.id) {
  const store = getStorage();
  const key = metaKey(PENDING_SYNC_PREFIX, userId);
  if (!store || !key) return false;
  try {
    return store.getItem(key) === '1';
  } catch {
    return false;
  }
}

function setPendingCloudSync(pending, userId = activeUser?.id) {
  const store = getStorage();
  const key = metaKey(PENDING_SYNC_PREFIX, userId);
  if (!store || !key) return;
  try {
    if (pending) store.setItem(key, '1');
    else store.removeItem(key);
  } catch {
    // Ignore storage quota errors on metadata.
  }
}

/**
 * Strips any accidental credential/secret keys and guarantees schemaVersion: 3
 * metadata is present before persisting or uploading to Supabase.
 */
function stripSensitiveKeys(value, depth = 0) {
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(item => stripSensitiveKeys(item, depth + 1));
  const clean = {};
  for (const key of Object.keys(value)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    if (SENSITIVE_KEY_PATTERN.test(key)) continue;
    clean[key] = stripSensitiveKeys(value[key], depth + 1);
  }
  return clean;
}

export function buildCloudPayload(snapshot) {
  const nowIso = new Date().toISOString();
  const base = snapshot && typeof snapshot === 'object' ? stripSensitiveKeys(snapshot) : {};
  const payload = {
    ...base,
    schemaVersion: 3,
    profile: base.profile && typeof base.profile === 'object' ? base.profile : {},
    incomes: Array.isArray(base.incomes) ? base.incomes : [],
    properties: Array.isArray(base.properties) ? base.properties : [],
    loans: Array.isArray(base.loans) ? base.loans : [],
    shortLoans: Array.isArray(base.shortLoans) ? base.shortLoans : [],
    buckets: Array.isArray(base.buckets) ? base.buckets : [],
    insurances: Array.isArray(base.insurances) ? base.insurances : [],
    transactions: Array.isArray(base.transactions) ? base.transactions : [],
    monthlyHistory: Array.isArray(base.monthlyHistory) ? base.monthlyHistory : [],
    groups: Array.isArray(base.groups) ? base.groups : [],
    members: Array.isArray(base.members) ? base.members : [],
    updatedAt: typeof base.updatedAt === 'string' && base.updatedAt ? base.updatedAt : nowIso
  };
  return payload;
}

function isAuthRejectionError(error) {
  if (!error) return false;
  const status = Number(error.status || 0);
  if (status === 401 || status === 403) return true;
  const name = String(error.name || '');
  return name === 'AuthSessionMissingError' || name === 'AuthApiError';
}

export function useDemoStorage() {
  activeUser = null;
  activeAuthMode = 'demo';
  storageKey = DEMO_STORAGE_KEY;
  cloudInitialLoadFinished = false;
  clearTimeout(lastSyncTimer);
}

function useUserStorage(user, mode = 'local') {
  activeUser = user || null;
  activeAuthMode = user ? mode : 'demo';
  storageKey = user?.id ? `${USER_STORAGE_PREFIX}${user.id}` : DEMO_STORAGE_KEY;
  localRevision = 0;
  cloudInitialLoadFinished = false;
  clearTimeout(lastSyncTimer);
}

export function readLocalState() {
  const store = getStorage();
  if (!store) return null;
  try {
    const raw = store.getItem(storageKey);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.warn('PriBudget could not read local storage.', error);
    return null;
  }
}

export function saveLocalState(snapshot) {
  localRevision += 1;
  const store = getStorage();
  if (!store) return false;
  try {
    store.setItem(storageKey, JSON.stringify(snapshot));
    return true;
  } catch (error) {
    console.warn('PriBudget could not save to local storage.', error);
    return false;
  }
}

export function saveState(snapshot) {
  const stamped = snapshot && typeof snapshot === 'object'
    ? { ...snapshot, schemaVersion: 3, updatedAt: snapshot.updatedAt || new Date().toISOString() }
    : snapshot;
  saveLocalState(stamped);
  if (activeAuthMode === 'cloud' && activeUser && supabaseClient) {
    setPendingCloudSync(true, activeUser.id);
    if (!isBrowserOnline()) {
      onCloudStatus('offline', activeUser.email || '');
      return;
    }
    if (cloudInitialLoadFinished) {
      scheduleCloudSave(stamped);
    }
  }
}

function scheduleCloudSave(snapshot) {
  clearTimeout(lastSyncTimer);
  lastSyncTimer = setTimeout(() => {
    pushCloudState(snapshot).catch(() => {});
  }, 350);
}

async function pushCloudState(snapshot) {
  if (!activeUser || !supabaseClient || !cloudInitialLoadFinished) {
    return { status: 'skipped' };
  }
  if (!isBrowserOnline()) {
    setPendingCloudSync(true, activeUser.id);
    onCloudStatus('offline', activeUser.email || '');
    return { status: 'offline' };
  }
  const userId = activeUser.id;
  const payload = buildCloudPayload(snapshot);
  onCloudStatus('syncing', activeUser.email || '');
  const { error } = await supabaseClient.from(CLOUD_TABLE).upsert({
    user_id: userId,
    schema_version: 3,
    payload,
    updated_at: payload.updatedAt
  }, { onConflict: 'user_id' });
  if (error) {
    console.warn('PriBudget cloud sync failed.', error.message);
    setPendingCloudSync(true, userId);
    onCloudStatus('error', error.message);
    return { status: 'error', message: error.message };
  }
  setPendingCloudSync(false, userId);
  setLastSyncedAt(payload.updatedAt, userId);
  onCloudStatus('synced', payload.updatedAt);
  return { status: 'synced', updatedAt: payload.updatedAt };
}

export async function syncCloudNow(snapshot) {
  if (activeAuthMode !== 'cloud' || !activeUser || !supabaseClient || !cloudInitialLoadFinished) {
    return { status: 'skipped' };
  }
  if (!isBrowserOnline()) {
    onCloudStatus('offline', activeUser.email || '');
    return { status: 'offline' };
  }
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    const userId = activeUser.id;
    const startingRevision = localRevision;
    const currentLocal = snapshot || readLocalState();
    onCloudStatus('syncing', activeUser.email || '');

    const { data, error } = await supabaseClient
      .from(CLOUD_TABLE)
      .select('payload, schema_version, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      onCloudStatus('error', error.message);
      return { status: 'error', message: error.message };
    }

    const remotePayload = data?.payload && typeof data.payload === 'object' ? data.payload : null;
    const remoteTime = Date.parse(remotePayload?.updatedAt || data?.updated_at || '') || 0;
    const localTime = Date.parse(currentLocal?.updatedAt || '') || 0;
    const pendingLocal = hasPendingCloudSync(userId);

    // Pull newer remote changes when no concurrent local edit happened during the fetch.
    if (remotePayload && localRevision === startingRevision && remoteTime > localTime) {
      const normalizedRemote = buildCloudPayload({
        ...remotePayload,
        updatedAt: remotePayload.updatedAt || data?.updated_at || new Date().toISOString()
      });
      saveLocalState(normalizedRemote);
      setPendingCloudSync(false, userId);
      setLastSyncedAt(normalizedRemote.updatedAt, userId);
      onCloudState(normalizedRemote);
      onCloudStatus('synced', normalizedRemote.updatedAt);
      return { status: 'pulled', updatedAt: normalizedRemote.updatedAt };
    }

    // Push local state if cloud doc is missing, local is newer, or an offline edit is pending.
    if (currentLocal && (!remotePayload || localTime > remoteTime || pendingLocal)) {
      return pushCloudState(currentLocal);
    }

    const syncedAt = remotePayload?.updatedAt || data?.updated_at || getLastSyncedAt(userId) || new Date().toISOString();
    setPendingCloudSync(false, userId);
    setLastSyncedAt(syncedAt, userId);
    onCloudStatus('synced', syncedAt);
    return { status: 'synced', updatedAt: syncedAt };
  })();

  try {
    return await syncInFlight;
  } finally {
    syncInFlight = null;
  }
}

async function loadCloudState(session, preferRemote = false) {
  if (!session?.user || !supabaseClient) return null;
  useUserStorage(session.user, 'cloud');
  const localState = readLocalState();

  // Offline-first fast path: if we already have a cached ledger on this device,
  // render it instantaneously and sync with Supabase in the background.
  if (localState) {
    cloudInitialLoadFinished = true;
    if (!isBrowserOnline()) {
      onCloudStatus('offline', activeUser.email || '');
      return localState;
    }
    onCloudStatus('syncing', activeUser.email || '');
    // Trigger background reconciliation without delaying initial paint.
    setTimeout(() => {
      if (activeAuthMode === 'cloud' && activeUser?.id === session.user.id) {
        syncCloudNow(readLocalState() || localState).catch(() => {});
      }
    }, 0);
    return localState;
  }

  // Fresh device / first sign-in with no local cache yet: await initial fetch
  // so we restore cloud data instead of flashing ₹0 or overwriting the cloud ledger.
  if (!isBrowserOnline()) {
    cloudInitialLoadFinished = true;
    onCloudStatus('offline', activeUser.email || '');
    return null;
  }

  onCloudStatus('syncing', activeUser.email || '');
  const { data, error } = await supabaseClient
    .from(CLOUD_TABLE)
    .select('payload, schema_version, updated_at')
    .eq('user_id', activeUser.id)
    .maybeSingle();

  cloudInitialLoadFinished = true;
  if (error) {
    onCloudStatus('error', error.message);
    return null;
  }

  if (data?.payload && typeof data.payload === 'object') {
    const normalized = buildCloudPayload({
      ...data.payload,
      updatedAt: data.payload.updatedAt || data.updated_at || new Date().toISOString()
    });
    saveLocalState(normalized);
    setPendingCloudSync(false, activeUser.id);
    setLastSyncedAt(normalized.updatedAt, activeUser.id);
    onCloudStatus('synced', normalized.updatedAt);
    return normalized;
  }

  // No cloud document yet (brand-new user). App will seed starter state locally;
  // leave status as synced/ready until first save or sync pushes it.
  if (preferRemote) {
    onCloudStatus('synced', '');
  } else {
    onCloudStatus('local', activeUser.email || '');
  }
  return null;
}

async function createClient() {
  if (!CLOUD_CONFIGURED || !isValidSupabaseUrl(SUPABASE_URL) || !isValidSupabasePublicKey(SUPABASE_ANON_KEY)) {
    return null;
  }
  if (supabaseClient) return supabaseClient;
  const { createClient: createSupabaseClient } = await import(SUPABASE_CDN_URL);
  supabaseClient = createSupabaseClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: typeof window !== 'undefined' ? window.localStorage : undefined,
      storageKey: SUPABASE_AUTH_STORAGE_KEY
    }
  });
  return supabaseClient;
}

function redirectUrl(path = 'index.html?mode=private') {
  const base = location.pathname.replace(/(?:login|index)\.html$/, '').replace(/\/?$/, '/');
  return `${location.origin}${base}${path}`;
}

export async function initializeSession({ status = () => {}, onRemoteState = () => {}, onAuthEvent = () => {}, preferRemote = false } = {}) {
  onCloudStatus = status;
  onCloudState = onRemoteState;

  if (!CLOUD_CONFIGURED) {
    const localUser = getLocalSession();
    if (localUser) {
      useUserStorage(localUser, 'local');
      onCloudStatus('local-auth', localUser.email);
      return { configured: false, authType: 'local', user: localUser, state: readLocalState() };
    }
    useDemoStorage();
    onCloudStatus('local');
    return { configured: false, authType: 'demo', user: null, state: null };
  }

  try {
    await createClient();
    const { data: { session }, error: sessionError } = await supabaseClient.auth.getSession();
    if (sessionError) throw sessionError;
    let validUser = null;
    if (session?.user) {
      if (isBrowserOnline()) {
        try {
          const { data: { user }, error } = await supabaseClient.auth.getUser();
          if (error) {
            if (isAuthRejectionError(error)) throw error;
            validUser = session.user;
          } else {
            validUser = user || session.user;
          }
        } catch (err) {
          if (isAuthRejectionError(err)) throw err;
          // Transient network failure while navigator.onLine is true: keep cached session.
          validUser = session.user;
        }
      } else {
        validUser = session.user;
      }
    }
    if (validUser) {
      const state = await loadCloudState({ ...session, user: validUser }, preferRemote);
      if (!authSubscription) {
        const { data } = supabaseClient.auth.onAuthStateChange((event, changedSession) => {
          if (event === 'SIGNED_OUT') {
            useDemoStorage();
            onCloudStatus('signed-out');
            onAuthEvent(event, null);
          } else if (event === 'SIGNED_IN' && changedSession?.user) {
            onAuthEvent(event, changedSession.user);
          }
        });
        authSubscription = data.subscription;
      }
      return { configured: true, authType: 'cloud', user: validUser, state };
    }
    useDemoStorage();
    onCloudStatus(isBrowserOnline() ? 'signed-out' : 'offline');
    return { configured: true, authType: 'demo', user: null, state: null };
  } catch (error) {
    console.warn('Supabase could not be initialized.', error);
    useDemoStorage();
    onCloudStatus(isBrowserOnline() ? 'error' : 'offline', error.message);
    return { configured: true, authType: 'demo', user: null, state: null, error };
  }
}

export async function getPersistentSessionUser() {
  if (!CLOUD_CONFIGURED) return getLocalSession();
  try {
    const client = await createClient();
    const { data: { session } } = await client.auth.getSession();
    return session?.user || null;
  } catch {
    return null;
  }
}

export async function signInWithPassword(email, password) {
  if (!CLOUD_CONFIGURED) {
    return signInLocalAccount(email, password);
  }
  const client = await createClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.user;
}

export async function signUpWithPassword({ email, password, fullName = '', acceptedLegalAt = new Date().toISOString() }) {
  if (!CLOUD_CONFIGURED) {
    const user = await registerLocalAccount({ email, password, fullName, acceptedLegalAt });
    return { user, needsEmailConfirmation: false };
  }
  const client = await createClient();
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: String(fullName || '').trim(), accepted_legal_at: acceptedLegalAt },
      emailRedirectTo: redirectUrl('index.html?mode=private')
    }
  });
  if (error) throw error;
  return { user: data.user, session: data.session, needsEmailConfirmation: !data.session };
}

export async function requestPasswordReset(email) {
  if (!CLOUD_CONFIGURED) {
    const err = new Error('RESET_UNAVAILABLE_LOCAL');
    err.code = 'RESET_UNAVAILABLE_LOCAL';
    throw err;
  }
  const client = await createClient();
  const { error } = await client.auth.resetPasswordForEmail(email, {
    redirectTo: redirectUrl('login.html?tab=signin')
  });
  if (error) throw error;
}

export async function requestSignInLink(email) {
  const client = await createClient();
  if (!client) throw new Error('Cloud sign-in is not configured.');
  const { error } = await client.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: redirectUrl('index.html?mode=private'), shouldCreateUser: false }
  });
  if (error) throw error;
}

export async function requestEmailCode(email) {
  const client = await createClient();
  if (!client) throw new Error('Cloud sign-in is not configured.');
  const { error } = await client.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  if (error) throw error;
}

export async function verifyEmailCode(email, token) {
  const client = await createClient();
  if (!client) throw new Error('Cloud sign-in is not configured.');
  const { data, error } = await client.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
  return data.user;
}

export async function signOutAccount() {
  clearLocalSession();
  if (supabaseClient) {
    const { error } = await supabaseClient.auth.signOut();
    if (error) throw error;
  } else if (CLOUD_CONFIGURED) {
    const client = await createClient();
    if (client) {
      const { error } = await client.auth.signOut();
      if (error) throw error;
    }
  }
  useDemoStorage();
}

export function isCloudConfigured() {
  return CLOUD_CONFIGURED;
}

export function getCloudUser() {
  return activeUser;
}

export function getAuthMode() {
  return activeAuthMode;
}

// Test helper for injecting a mock Supabase client in Node unit tests.
export function __setSupabaseClientForTest(mockClient) {
  supabaseClient = mockClient;
  authSubscription = null;
}

export const __constants = {
  SUPABASE_CDN_URL,
  CLOUD_TABLE
};
