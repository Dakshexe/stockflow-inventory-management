import { createApp } from './app.js';
import { auth } from './config/auth.js';
import { db } from './config/database.js';
import { setTimeout } from 'node:timers';
await db.$connect();
if (
  auth.secure &&
  (await db.auditLog.findFirst({
    where: { action: 'DEMO_SEEDED' },
    select: { id: true },
  }))
) {
  await db.$disconnect();
  throw new Error('Production cannot start against a demo-seeded database.');
}
const server = createApp().listen(auth.port, () =>
  console.info(JSON.stringify({ event: 'listening', port: auth.port })),
);
let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  console.info(JSON.stringify({ event: 'shutdown_started' }));
  server.close(async () => {
    await db.$disconnect();
  });
  setTimeout(() => server.closeAllConnections(), 10000).unref();
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
