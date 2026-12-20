import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client.ts';
import { databaseUrl } from './environment.js';

// One pool per process. Generation is the only source of TypeScript files.
const adapter = new PrismaPg({
  connectionString: databaseUrl(),
  max: 5,
  connectionTimeoutMillis: 5000,
});
export const db = new PrismaClient({ adapter });
