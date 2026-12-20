import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
const label = randomBytes(6).toString('hex'),
  target = 'restore_' + label,
  dump = '/tmp/' + target + '.dump';
const exec = (cmd, input) =>
  execFileSync(
    'docker',
    [
      'compose',
      '--env-file',
      '.release/local.env',
      '-f',
      'compose.prod.yml',
      'exec',
      '-T',
      'postgres',
      ...cmd,
    ],
    { input, encoding: 'utf8' },
  );
const query = (db, sql) =>
  exec(
    ['psql', '-XAt', '-v', 'ON_ERROR_STOP=1', '-U', 'warehouse', '-d', db],
    sql,
  );
const tables = [
  'Product',
  'Category',
  'Supplier',
  'StockMovement',
  'User',
  'AuditLog',
  'RefreshToken',
];
const fingerprint =
  tables
    .map(
      (t) =>
        "SELECT md5(coalesce(string_agg(md5(to_jsonb(t)::text),'' ORDER BY id),'')) FROM \"" +
        t +
        '" t',
    )
    .join(';') + ';';
exec(['pg_dump', '-Fc', '-U', 'warehouse', '-d', 'warehouse', '-f', dump]);
exec(['createdb', '-U', 'warehouse', target]);
try {
  exec([
    'pg_restore',
    '--exit-on-error',
    '-U',
    'warehouse',
    '-d',
    target,
    dump,
  ]);
  assert.equal(query(target, fingerprint), query('warehouse', fingerprint));
  assert.equal(
    query(
      target,
      readFileSync('backend/prisma/verify-ledger.sql', 'utf8'),
    ).trim(),
    '',
  );
  console.info(
    'All seven restored table fingerprints matched; ledger reconciled.',
  );
} finally {
  exec(['dropdb', '-U', 'warehouse', target]);
  exec(['rm', dump]);
}
