import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
if (existsSync('.release'))
  throw Error(
    'Existing .release directory; preserve its secrets and certificate.',
  );
mkdirSync('.release/tls', { recursive: true, mode: 0o700 });
const key = () => randomBytes(32).toString('hex');
writeFileSync(
  '.release/local.env',
  [
    'WAREHOUSE_PASSWORD=' + key(),
    'RELEASE_JWT_KEY=' + key(),
    'RELEASE_ORIGIN=https://localhost:18443',
    'RELEASE_PORT=18443',
    '',
  ].join('\n'),
  { mode: 0o600 },
);
execFileSync('openssl', [
  'req',
  '-config',
  'deploy/openssl.cnf',
  '-x509',
  '-newkey',
  'rsa:2048',
  '-nodes',
  '-days',
  '30',
  '-subj',
  '/CN=localhost',
  '-addext',
  'subjectAltName=DNS:localhost,IP:127.0.0.1',
  '-out',
  '.release/tls/cert.pem',
  '-keyout',
  '.release/tls/key.pem',
]);
