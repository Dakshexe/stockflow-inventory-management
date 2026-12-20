import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const password = randomBytes(32).toString('hex');
const demoPassword = randomBytes(24).toString('base64url');
const address = `postgresql://stockflow:${password}@127.0.0.1:55432`;
const values = [
  'NODE_ENV=development',
  'POSTGRES_PORT=55432',
  `POSTGRES_PASSWORD=${password}`,
  `DATABASE_URL=${address}/stockflow_dev`,
  `TEST_DATABASE_URL=${address}/stockflow_test`,
  `DEMO_PASSWORD=${demoPassword}`,
];
try {
  writeFileSync(
    new URL('../../.env', import.meta.url),
    values.join('\n') + '\n',
    {
      flag: 'wx',
      mode: 0o600,
    },
  );
  console.info('Created the private development .env file.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.info('Using the existing .env file.');
}
