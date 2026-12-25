import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// three.js and the scene are code-split by the lazy import in App.tsx
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, host: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 1400 },
});
