// Browser-public configuration for PriBudget.
// The Supabase publishable key (sb_publishable_...) or legacy anon key is safe
// for client-side use; all database rows are isolated by PostgreSQL RLS.
// Never place a service_role / sb_secret_ key or GEMINI_API_KEY in this file.
export const SUPABASE_URL = 'https://eeaucdddjthxewpwmclu.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_w3dKyK8ZQf6pyj0474OV1g_4NnKU81J';

// Optional community support (UPI) details.
export const SUPPORT_UPI_ID = 'pritamrathod39@ybl';
export const SUPPORT_UPI_NAME = 'Pritam Rathod';
export const SUPPORT_UPI_URI = `upi://pay?pa=${SUPPORT_UPI_ID}&pn=${encodeURIComponent(SUPPORT_UPI_NAME)}&cu=INR`;

/**
 * Validates that a Supabase browser key is present and looks like a public key
 * (supports modern `sb_publishable_...` keys and legacy JWT anon keys).
 * Explicitly rejects secret / service-role keys.
 */
export function isValidSupabasePublicKey(key) {
  const value = String(key || '').trim();
  if (!value) return false;
  if (value.startsWith('sb_secret_')) return false;
  if (value.startsWith('your-') || value.includes('YOUR_')) return false;
  if (value.startsWith('sb_publishable_')) return value.length > 'sb_publishable_'.length;
  return value.length >= 20;
}

export function isValidSupabaseUrl(url) {
  const value = String(url || '').trim();
  if (!value || value.includes('your-project-ref')) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const CLOUD_CONFIGURED = Boolean(
  isValidSupabaseUrl(SUPABASE_URL) && isValidSupabasePublicKey(SUPABASE_ANON_KEY)
);
