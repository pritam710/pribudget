import { CLOUD_CONFIGURED, SUPABASE_ANON_KEY, SUPABASE_URL } from './config.js';
import {
  clearLocalSession,
  getLocalSession,
  registerLocalAccount,
  signInLocalAccount
} from './security.js';

const DEMO_STORAGE_KEY = 'pribudget_demo_v1';
const USER_STORAGE_PREFIX = 'pribudget_user_v1:';
const SUPABASE_AUTH_STORAGE_KEY = 'pribudget-supabase-auth';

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

export function useDemoStorage() {
  activeUser = null;
  activeAuthMode = 'demo';
  storageKey = DEMO_STORAGE_KEY;
  cloudInitialLoadFinished = false;
}

function useUserStorage(user, mode = 'local') {
  activeUser = user || null;
  activeAuthMode = user ? mode : 'demo';
  storageKey = user?.id ? `${USER_STORAGE_PREFIX}${user.id}` : DEMO_STORAGE_KEY;
  localRevision = 0;
  cloudInitialLoadFinished = false;
}

export function readLocalState() {
  try {
    const raw = localStorage.getItem(storageKey);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.warn('PriBudget could not read local storage.', error);
    return null;
  }
}

export function saveLocalState(snapshot) {
  localRevision += 1;
  try {
    localStorage.setItem(storageKey, JSON.stringify(snapshot));
    return true;
  } catch (error) {
    console.warn('PriBudget could not save to local storage.', error);
    return false;
  }
}

export function saveState(snapshot) {
  saveLocalState(snapshot);
  if (activeAuthMode === 'cloud' && activeUser && supabaseClient && cloudInitialLoadFinished) {
    scheduleCloudSave(snapshot);
  }
}

function scheduleCloudSave(snapshot) {
  clearTimeout(lastSyncTimer);
  lastSyncTimer = setTimeout(() => pushCloudState(snapshot), 350);
}

async function pushCloudState(snapshot) {
  if (!activeUser || !supabaseClient || !navigator.onLine || !cloudInitialLoadFinished) return;
  onCloudStatus('syncing');
  const { error } = await supabaseClient.from('ledger_documents').upsert({
    owner_id: activeUser.id,
    payload: snapshot,
    updated_at: new Date().toISOString()
  }, { onConflict: 'owner_id' });
  if (error) {
    console.warn('PriBudget cloud sync failed.', error.message);
    onCloudStatus('error', error.message);
    return;
  }
  onCloudStatus('synced');
}

export async function syncCloudNow(snapshot) {
  if (activeAuthMode !== 'cloud' || !activeUser || !supabaseClient || !navigator.onLine || !cloudInitialLoadFinished) return;
  onCloudStatus('syncing', activeUser.email || '');
  const { data, error } = await supabaseClient.from('ledger_documents')
    .select('payload, updated_at').eq('owner_id', activeUser.id).maybeSingle();
  if (error) {
    onCloudStatus('error', error.message);
    return;
  }
  const remoteTime = Date.parse(data?.payload?.updatedAt || data?.updated_at || '') || 0;
  const localTime = Date.parse(snapshot?.updatedAt || '') || 0;
  if (data?.payload && remoteTime > localTime) onCloudState(data.payload);
  else if (!data?.payload || localTime > remoteTime) await pushCloudState(snapshot);
  else onCloudStatus('synced', activeUser.email || '');
}

async function loadCloudState(session, startingRevision, preferRemote = false) {
  if (!session?.user || !supabaseClient) return null;
  useUserStorage(session.user, 'cloud');
  onCloudStatus('syncing', activeUser.email || '');
  if (!navigator.onLine) {
    cloudInitialLoadFinished = true;
    onCloudStatus('offline');
    return readLocalState();
  }
  const { data, error } = await supabaseClient.from('ledger_documents')
    .select('payload, updated_at').eq('owner_id', activeUser.id).maybeSingle();
  if (error) {
    onCloudStatus('error', error.message);
    cloudInitialLoadFinished = true;
    return readLocalState();
  }
  const localState = readLocalState();
  let selected = localState;
  if (data?.payload && localRevision === startingRevision) {
    const remoteTime = Date.parse(data.payload.updatedAt || data.updated_at || '') || 0;
    const localTime = Date.parse(localState?.updatedAt || '') || 0;
    if (preferRemote || !localState || remoteTime >= localTime) selected = data.payload;
  }
  cloudInitialLoadFinished = true;
  if (selected) onCloudState(selected);
  onCloudStatus(data?.payload ? 'synced' : 'local', activeUser.email || '');
  return selected;
}

async function createClient() {
  if (!CLOUD_CONFIGURED) return null;
  if (supabaseClient) return supabaseClient;
  const { createClient: createSupabaseClient } = await import('https://esm.sh/@supabase/supabase-js@2.118.0');
  supabaseClient = createSupabaseClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: window.localStorage,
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
    const startingRevision = localRevision;
    const { data: { session }, error: sessionError } = await supabaseClient.auth.getSession();
    if (sessionError) throw sessionError;
    let validUser = null;
    if (session?.user) {
      if (navigator.onLine) {
        const { data: { user }, error } = await supabaseClient.auth.getUser();
        if (error) throw error;
        validUser = user;
      } else {
        validUser = session.user;
      }
    }
    if (validUser) {
      const state = await loadCloudState({ ...session, user: validUser }, startingRevision, preferRemote);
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
    onCloudStatus(navigator.onLine ? 'signed-out' : 'offline');
    return { configured: true, authType: 'demo', user: null, state: null };
  } catch (error) {
    console.warn('Supabase could not be initialized.', error);
    useDemoStorage();
    onCloudStatus('error', error.message);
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
