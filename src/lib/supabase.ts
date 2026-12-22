import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { clientEnv } from '@/lib/env';

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!clientEnv.isSupabaseConfigured || !clientEnv.supabaseUrl || !clientEnv.supabasePublishableKey) {
    throw new Error(
      "Supabase muhit o'zgaruvchilari (VITE_SUPABASE_URL va VITE_SUPABASE_PUBLISHABLE_KEY) hali sozlanmagan.",
    );
  }

  if (!cachedClient) {
    cachedClient = createClient(clientEnv.supabaseUrl, clientEnv.supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'stt-auth-session-v1',
      },
    });
  }

  return cachedClient;
}
