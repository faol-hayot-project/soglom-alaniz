import { z } from 'zod';

const FORBIDDEN_KEY_PATTERNS = [
  /SERVICE_ROLE/i,
  /SECRET/i,
  /PRIVATE_KEY/i,
  /DB_PASSWORD/i,
  /DATABASE_URL/i,
];

const clientEnvSchema = z.object({
  VITE_SUPABASE_URL: z
    .string()
    .trim()
    .url("VITE_SUPABASE_URL to'g'ri URL bo'lishi kerak")
    .optional()
    .or(z.literal('')),
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().trim().optional().or(z.literal('')),
  VITE_SUPABASE_ANON_KEY: z.string().trim().optional().or(z.literal('')),
});

export interface ClientEnv {
  supabaseUrl: string | null;
  supabasePublishableKey: string | null;
  isSupabaseConfigured: boolean;
}

export function validateClientEnv(rawEnv: Record<string, unknown>): ClientEnv {
  for (const key of Object.keys(rawEnv)) {
    if (!key.startsWith('VITE_')) continue;
    if (FORBIDDEN_KEY_PATTERNS.some((pattern) => pattern.test(key))) {
      throw new Error(
        `Xavfsizlik xatosi: "${key}" kaliti hech qachon frontend muhitida bo'lmasligi kerak.`,
      );
    }
  }

  const parsed = clientEnvSchema.safeParse({
    VITE_SUPABASE_URL: typeof rawEnv.VITE_SUPABASE_URL === 'string' ? rawEnv.VITE_SUPABASE_URL : '',
    VITE_SUPABASE_PUBLISHABLE_KEY:
      typeof rawEnv.VITE_SUPABASE_PUBLISHABLE_KEY === 'string'
        ? rawEnv.VITE_SUPABASE_PUBLISHABLE_KEY
        : '',
    VITE_SUPABASE_ANON_KEY:
      typeof rawEnv.VITE_SUPABASE_ANON_KEY === 'string' ? rawEnv.VITE_SUPABASE_ANON_KEY : '',
  });

  if (!parsed.success) {
    throw new Error(`Muhit o'zgaruvchilari xato: ${parsed.error.issues[0]?.message ?? 'noma’lum xato'}`);
  }

  const supabaseUrl = parsed.data.VITE_SUPABASE_URL || null;
  const supabasePublishableKey =
    parsed.data.VITE_SUPABASE_PUBLISHABLE_KEY || parsed.data.VITE_SUPABASE_ANON_KEY || null;

  return {
    supabaseUrl,
    supabasePublishableKey,
    isSupabaseConfigured: Boolean(supabaseUrl && supabasePublishableKey),
  };
}

export const clientEnv: ClientEnv = validateClientEnv(
  import.meta.env as unknown as Record<string, unknown>,
);
