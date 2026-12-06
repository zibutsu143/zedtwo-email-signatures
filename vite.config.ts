import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3488',
        changeOrigin: true,
      },
      '/survey': {
        target: 'http://localhost:3488',
        changeOrigin: true,
      },
      '/t': {
        target: 'http://localhost:3488',
        changeOrigin: true,
      },
      '/outlook-addin': {
        target: 'http://localhost:3488',
        changeOrigin: true,
      },
    },
  },
});
