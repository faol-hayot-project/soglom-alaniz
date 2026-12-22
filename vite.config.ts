import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const FORBIDDEN_CLIENT_ENV_PATTERNS = [
  /SERVICE_ROLE/i,
  /SECRET/i,
  /PRIVATE_KEY/i,
  /DB_PASSWORD/i,
  /DATABASE_URL/i,
];

function assertNoSecretViteEnv(env: Record<string, string>) {
  for (const key of Object.keys(env)) {
    if (!key.startsWith('VITE_')) continue;
    if (FORBIDDEN_CLIENT_ENV_PATTERNS.some((pattern) => pattern.test(key))) {
      throw new Error(
        `XAVFSIZLIK XATOSI: "${key}" maxfiy o'zgaruvchi VITE_ prefiksi bilan frontendga chiqarilishi taqiqlangan!`,
      );
    }
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  assertNoSecretViteEnv(env);

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
        '@shared': path.resolve(__dirname, './shared'),
      },
    },
    build: {
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks: {
            react: ['react', 'react-dom', 'react-router-dom'],
            supabase: ['@supabase/supabase-js'],
            charts: ['recharts'],
            map: ['leaflet'],
            exports: ['jspdf', 'jspdf-autotable', 'jszip'],
          },
        },
      },
    },
    server: {
      port: 5173,
      strictPort: true,
    },
  };
});
