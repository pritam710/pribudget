import { CLOUD_CONFIGURED, SUPABASE_ANON_KEY, SUPABASE_URL } from './config.js';

const DEMO_STORAGE_KEY = 'arthanote_demo_v2';
const USER_STORAGE_PREFIX = 'arthanote_user_v1:';
let supabaseClient = null;
let activeUser = null;
let storageKey = DEMO_STORAGE_KEY;
let onCloudStatus = () => {};
let onCloudState = () => {};
let onSignedOut = () => {};
let lastSyncTimer = 0;
let localRevision = 0;
let cloudInitialLoadFinished = false;
let authSubscription = null;

function useDemoStorage() {
  activeUser = null;
  storageKey = DEMO_STORAGE_KEY;
  cloudInitialLoadFinished = false;
}

function useUserStorage(user) {
  activeUser = user || null;
  storageKey = user?.id ? `${USER_STORAGE_PREFIX}${user.id}` : DEMO_STORAGE_KEY;
  localRevision = 0;
  cloudInitialLoadFinished = false;
}

export function readLocalState() {
  try {
    const raw = localStorage.getItem(storageKey);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.warn('ArthaNote could not read local storage.', error);
    return null;
  }
}

export function saveLocalState(snapshot) {
  localRevision += 1;
  try {
    localStorage.setItem(storageKey, JSON.stringify(snapshot));
    return true;
  } catch (error) {
    console.warn('ArthaNote could not save to local storage.', error);
    return false;
  }
}

export function saveState(snapshot) {
  saveLocalState(snapshot);
  if (activeUser && supabaseClient && cloudInitialLoadFinished) scheduleCloudSave(snapshot);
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
    console.warn('ArthaNote cloud sync failed.', error.message);
    onCloudStatus('error', error.message);
    return;
  }
  onCloudStatus('synced');
}

export async function syncCloudNow(snapshot) {
  if (!activeUser || !supabaseClient || !navigator.onLine || !cloudInitialLoadFinished) return;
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
  useUserStorage(session.user);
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
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  return supabaseClient;
}

export async function initializeCloudSync({ status = () => {}, onRemoteState = () => {}, onAuthEvent = () => {}, preferRemote = false } = {}) {
  onCloudStatus = status;
  onCloudState = onRemoteState;
  if (!CLOUD_CONFIGURED) {
    useDemoStorage();
    onCloudStatus('local');
    return { configured: false, user: null, state: null };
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
      } else validUser = session.user;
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
      return { configured: true, user: validUser, state };
    }
    useDemoStorage();
    onCloudStatus(navigator.onLine ? 'signed-out' : 'offline');
    return { configured: true, user: null, state: null };
  } catch (error) {
    console.warn('Supabase could not be initialized.', error);
    useDemoStorage();
    onCloudStatus('error', error.message);
    return { configured: true, user: null, state: null, error };
  }
}

export async function requestSignInLink(email) {
  const client = await createClient();
  if (!client) throw new Error('Cloud sign-in is not configured.');
  const { error } = await client.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${location.origin}${location.pathname.replace(/login\.html$/, 'index.html')}?mode=private`, shouldCreateUser: false }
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

export async function signInWithPassword(email, password) {
  const client = await createClient();
  if (!client) throw new Error('Cloud sign-in is not configured.');
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.user;
}

export async function signOutCloud() {
  if (!supabaseClient) return;
  const { error } = await supabaseClient.auth.signOut();
  if (error) throw error;
  useDemoStorage();
}

export function isCloudConfigured() {
  return CLOUD_CONFIGURED;
}

export function getCloudUser() {
  return activeUser;
}
