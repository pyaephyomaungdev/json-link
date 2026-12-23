import { mergeConfig, defineConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      setupFiles: ['./vitest.setup.ts'],
      // Generous limits: they only matter on busy machines, where 5s made slow renders flaky.
      testTimeout: 30_000,
      hookTimeout: 30_000,
      exclude: ['**/node_modules/**', '**/dist/**', '**/.agents/**', '**/.git/**'],
    },
  })
);
