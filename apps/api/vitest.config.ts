import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts', 'src/**/*.test.ts'],
    // Tests use a throwaway database; test/setup.ts refuses to touch any other name.
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'test-only-secret-test-only-secret-1234',
      MONGO_URI: 'mongodb://127.0.0.1:27017/toursaas_test',
    },
    setupFiles: ['test/setup.ts'],
    // One database shared by every test file, so files run one after another.
    fileParallelism: false,
  },
});
