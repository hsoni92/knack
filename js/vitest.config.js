import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['**/*.test.js'],
    environment: 'node',
    reporters: ['verbose'],
    pool: 'forks',
    fileParallelism: false,
  },
});
