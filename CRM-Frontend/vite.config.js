import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * The dev server proxies /api to the Express backend on port 4000.
 *
 * This means the front end calls a same-origin path in development and in
 * production, so there is no CORS handling in the client code and no branching
 * on environment. CORS_ORIGIN on the backend still has to allow this origin,
 * because the proxy is a development convenience and Firebase will not have one.
 */
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: true }
    }
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    chunkSizeWarningLimit: 900
  }
});
