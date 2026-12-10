import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'superadmin-subdomain-dev-rewrite',
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          const host = (req.headers.host || '').toLowerCase();
          if (
            host.startsWith('superadmin.') &&
            req.url &&
            !req.url.startsWith('/api') &&
            !req.url.startsWith('/src/') &&
            !req.url.startsWith('/@') &&
            !req.url.includes('.')
          ) {
            req.url = '/superadmin.html';
          }
          next();
        });
      },
    },
  ],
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
