import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    allowedHosts: ['.localhost', 'localhost', '127.0.0.1'],
    proxy: {
      '/api': {
        target: 'http://localhost:3488',
        changeOrigin: true,
        xfwd: true,
      },
      '/survey': {
        target: 'http://localhost:3488',
        changeOrigin: true,
        xfwd: true,
      },
      '/t': {
        target: 'http://localhost:3488',
        changeOrigin: true,
        xfwd: true,
      },
      '/outlook-addin': {
        target: 'http://localhost:3488',
        changeOrigin: true,
        xfwd: true,
      },
    },
  },
});
