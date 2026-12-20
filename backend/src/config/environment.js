import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const localFile = fileURLToPath(new URL('../../../.env', import.meta.url));
if (process.env.NODE_ENV !== 'production' && existsSync(localFile))
  loadEnvFile(localFile);

export function databaseUrl() {
  const result = z
    .url({ protocol: /^postgres(ql)?$/ })
    .safeParse(process.env.DATABASE_URL);
  if (!result.success)
    throw new Error('A PostgreSQL DATABASE_URL is required.');
  if (
    process.env.NODE_ENV === 'production' &&
    (process.env.DEMO_PASSWORD ||
      ['/stockflow_dev', '/stockflow_test'].includes(
        new URL(result.data).pathname,
      ))
  )
    throw new Error(
      'Production requires a separate database and no demo credentials.',
    );
  return result.data;
}

/** Restrict demo/test writers to the named loopback database with no connection overrides. */
export function requireLocalDatabase(url, mode = process.env.NODE_ENV) {
  const target = new URL(url);
  const expected = { development: '/stockflow_dev', test: '/stockflow_test' };
  if (
    !['development', 'test'].includes(mode) ||
    target.pathname !== expected[mode] ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname) ||
    !['postgresql:', 'postgres:'].includes(target.protocol) ||
    target.search ||
    target.hash
  ) {
    throw new Error(
      'Use the designated loopback development or test PostgreSQL database.',
    );
  }
}
