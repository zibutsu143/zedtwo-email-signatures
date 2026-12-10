import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import fs from 'node:fs';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'superadmin-index-alias',
      closeBundle() {
        const outDir = path.resolve(process.cwd(), 'dist-superadmin');
        const builtHtml = path.join(outDir, 'superadmin.html');
        const indexHtml = path.join(outDir, 'index.html');
        if (fs.existsSync(builtHtml)) {
          fs.copyFileSync(builtHtml, indexHtml);
        }
      },
    },
  ],
  build: {
    outDir: 'dist-superadmin',
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(process.cwd(), 'superadmin.html'),
    },
  },
});
