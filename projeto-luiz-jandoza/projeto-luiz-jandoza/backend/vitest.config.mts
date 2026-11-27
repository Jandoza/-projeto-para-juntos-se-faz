import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'test-secret-with-at-least-32-characters!!',
      DATABASE_PATH: ':memory:',
      PAYMENT_GATEWAY: 'mock',
      LOG_LEVEL: 'silent',
    },
  },
});
