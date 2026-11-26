import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    build: {
      // Firestore's required realtime SDK chunk is ~549 kB minified and ~146 kB gzip.
      // Keep the warning threshold just above that measured chunk instead of hiding an app bundle.
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          brief: path.resolve(__dirname, 'brief.html'),
          privacy: path.resolve(__dirname, 'privacy.html'),
          admin: path.resolve(__dirname, 'admin.html'),
        },
        output: {
          manualChunks(id) {
            const modulePath = id.replace(/\\/g, '/');
            if (!modulePath.includes('/node_modules/')) return;

            if (
              modulePath.includes('/firebase/auth/') ||
              modulePath.includes('/@firebase/auth/')
            ) {
              return 'firebase-auth';
            }
            if (
              modulePath.includes('/firebase/firestore/') ||
              modulePath.includes('/@firebase/firestore/')
            ) {
              return 'firebase-firestore';
            }
            if (
              modulePath.includes('/firebase/storage/') ||
              modulePath.includes('/@firebase/storage/')
            ) {
              return 'firebase-storage';
            }
            if (
              modulePath.includes('/firebase/app/') ||
              modulePath.includes('/@firebase/app/') ||
              modulePath.includes('/@firebase/component/') ||
              modulePath.includes('/@firebase/logger/') ||
              modulePath.includes('/@firebase/util/') ||
              modulePath.includes('/@firebase/installations/')
            ) {
              return 'firebase-core';
            }
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
