// Paste your Supabase project values here to enable authenticated cloud sync.
// The anon key is intended for browser use; database access is restricted by RLS.
export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';
export const CLOUD_CONFIGURED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
