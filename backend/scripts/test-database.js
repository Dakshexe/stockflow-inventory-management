import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireLocalDatabase } from '../src/config/environment.js';

if (process.env.NODE_ENV === 'production')
  throw new Error('Database tests require a local test environment.');
const url = process.env.TEST_DATABASE_URL;
requireLocalDatabase(url, 'test');
const require = createRequire(import.meta.url);
const cwd = fileURLToPath(new URL('../', import.meta.url));
function binary(name) {
  const manifest = require.resolve(name + '/package.json');
  return resolve(dirname(manifest), require(manifest).bin[name]);
}
const commands = [
  [binary('prisma'), 'generate'],
  [binary('prisma'), 'migrate', 'deploy'],
  [binary('vitest'), 'run', 'tests/database.test.js'],
  [binary('vitest'), 'run', 'tests/auth.test.js'],
  [binary('vitest'), 'run', 'tests/catalog.test.js'],
  [binary('vitest'), 'run', 'tests/stock.test.js'],
  [binary('vitest'), 'run', 'tests/insights.test.js'],
  [binary('vitest'), 'run', 'tests/readiness.test.js'],
];
if (process.argv.includes('--coverage')) {
  commands.splice(
    2,
    commands.length - 2,
    [binary('prisma'), 'db', 'seed'],
    [binary('vitest'), 'run', '--coverage', '--no-file-parallelism'],
  );
}
for (const args of commands) {
  const run = spawnSync(process.execPath, args, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: url },
  });
  if (run.error) throw run.error;
  if (run.status !== 0) process.exit(run.status ?? 1);
}
