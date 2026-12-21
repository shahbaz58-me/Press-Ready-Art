import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    build: {
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          brief: path.resolve(__dirname, 'brief.html'),
          about: path.resolve(__dirname, 'about.html'),
          contact: path.resolve(__dirname, 'contact.html'),
          packages: path.resolve(__dirname, 'packages.html'),
          servicesHub: path.resolve(__dirname, 'services/index.html'),
          serviceManualVector: path.resolve(__dirname, 'services/manual-vector-tracing.html'),
          serviceColorSeparations: path.resolve(__dirname, 'services/color-separations.html'),
          servicePackagingDielines: path.resolve(__dirname, 'services/custom-packaging-dieline-design.html'),
          serviceApparelArtwork: path.resolve(__dirname, 'services/apparel-artwork.html'),
          servicePodPrepress: path.resolve(__dirname, 'services/pod-prepress-vector-design.html'),
          privacy: path.resolve(__dirname, 'privacy.html'),
          privacyPolicy: path.resolve(__dirname, 'privacy-policy.html'),
          termsOfService: path.resolve(__dirname, 'terms-of-service.html'),
        },
        output: {
          manualChunks(id) {
            const modulePath = id.replace(/\\/g, '/');
            if (!modulePath.includes('/node_modules/')) return;

            if (modulePath.includes('/@supabase/')) {
              return 'supabase';
            }
            if (modulePath.includes('/react/') || modulePath.includes('/react-dom/')) {
              return 'vendor-react';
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
