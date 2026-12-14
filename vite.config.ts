import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1420, strictPort: true, host: process.env.TAURI_DEV_HOST || '0.0.0.0',
    watch: { ignored: ['**/.tools/**', '**/.cache/**', '**/src-tauri/**', '**/docs/**', '**/artifacts/**'] } },
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
  test: { include: ['src/**/*.test.ts'] },
});
