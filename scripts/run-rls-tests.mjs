import { spawnSync } from 'node:child_process';

const res = spawnSync(
  process.execPath,
  ['node_modules/vitest/vitest.mjs', 'run', 'tests/security/rls.live.test.ts'],
  {
    stdio: 'inherit',
    env: { ...process.env, RUN_LIVE_RLS: '1' },
  },
);

process.exit(res.status ?? 1);
