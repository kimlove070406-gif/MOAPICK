import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://dzbtpznnoruqbpstwmxp.supabase.co';

const SUPABASE_ANON_KEY = 'sb_publishable_4_evOXmXJ82Q3lmF4VjffA_D0tISzuX';

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);

const LAST_EMAIL_STORAGE_KEY = 'moapick_last_email';

export function getSavedLoginEmail(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(LAST_EMAIL_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveLastLoginEmail(email: string): void {
  if (typeof window === 'undefined') return;
  const trimmed = email.trim();
  if (!trimmed) return;
  try {
    window.localStorage.setItem(LAST_EMAIL_STORAGE_KEY, trimmed);
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}
