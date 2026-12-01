import { fileURLToPath } from 'node:url';
import { defineConfig } from 'electron-vite';

// The renderer bundles the TypeScript sources of `shared` directly, no build needed.
const sharedAlias = {
  '@remora/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)),
};

export default defineConfig({
  main: {
    // `shared` is bundled into the main process (input validation), not loaded at runtime.
    resolve: { alias: sharedAlias },
    build: {
      externalizeDeps: { exclude: ['@remora/shared'] },
      rolldownOptions: {
        // Two entry points: the main process, and the process that simulates mouse/keyboard.
        input: {
          index: fileURLToPath(new URL('src/main/index.ts', import.meta.url)),
          'input-process': fileURLToPath(new URL('src/main/input-process.ts', import.meta.url)),
        },
      },
    },
  },
  preload: {
    build: {
      rolldownOptions: {
        // Sandboxed preload scripts must be CommonJS.
        output: { format: 'cjs', entryFileNames: '[name].cjs' },
      },
    },
  },
  renderer: {
    resolve: { alias: sharedAlias },
  },
});
