import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      thresholds: { lines: 89, statements: 86, functions: 91, branches: 83 },
      include: ['src/**/*.js', 'prisma/demo-data.js', 'prisma/seed.js'],
      reporter: ['text-summary', 'html', 'json-summary'],
    },
  },
});
