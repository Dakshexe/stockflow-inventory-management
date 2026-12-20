import { db } from '../src/config/database.js';
import { seedDemo } from './demo-data.js';

try {
  console.info(await seedDemo());
} finally {
  await db.$disconnect();
}
