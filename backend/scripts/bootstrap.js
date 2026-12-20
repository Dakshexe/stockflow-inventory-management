import { readFileSync } from 'node:fs';
import bcrypt from 'bcrypt';
import { db } from '../src/config/database.js';
import { registerSchema } from '../src/validators/auth.js';
try {
  if (process.env.NODE_ENV !== 'production') throw Error();
  const account = registerSchema.parse({
    email: process.env.ADMIN_EMAIL,
    name: process.env.ADMIN_NAME,
    password: readFileSync(0, 'utf8').replace(/\r?\n$/, ''),
  });
  const passwordHash = await bcrypt.hash(account.password, 12);
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(7401,7)`;
    if (
      (await tx.user.count({ where: { role: 'ADMIN' } })) ||
      (await tx.auditLog.findFirst({ where: { action: 'DEMO_SEEDED' } }))
    )
      throw Error();
    const user = await tx.user.create({
      data: {
        email: account.email,
        name: account.name,
        passwordHash,
        role: 'ADMIN',
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        entityId: user.id,
        entityType: 'User',
        action: 'ADMIN_BOOTSTRAPPED',
      },
    });
  });
  console.info('First administrator created.');
} catch {
  console.error(
    'Bootstrap refused. Check input, database availability and existing administrator.',
  );
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
