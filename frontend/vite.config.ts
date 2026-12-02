import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 3000,
    // Same-origin API in development (no CORS, first-party cookies). E2E points this at its own API instance.
    proxy: {
      '/api': process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:5000',
    },
  },
});
