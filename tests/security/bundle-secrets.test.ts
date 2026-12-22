import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else if (/\.(js|mjs|cjs|html|css)$/i.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('Security — Client bundle secret inspection', () => {
  it('ensures built dist/ bundle contains no service_role or private secret keys', () => {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (!fs.existsSync(distDir)) {
      // Skip if dist hasn't been built yet; CI/verification runs build before this test
      return;
    }

    const files = walkFiles(distDir);
    expect(files.length).toBeGreaterThan(0);

    const forbiddenPatterns = [
      /SUPABASE_SERVICE_ROLE_KEY/,
      /sb_secret_[A-Za-z0-9_-]{10,}/,
      /eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]*service_role/i,
      /REPORT_CRON_SECRET/,
    ];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const pattern of forbiddenPatterns) {
        expect(
          pattern.test(content),
          `Maxfiy kalit topildi (${pattern}) faylda: ${path.basename(file)}`,
        ).toBe(false);
      }
    }
  });
});
