import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const pwa = env.VITE_PWA !== '0';
  return {
    // o build de demonstração usa caminhos relativos (funciona em qualquer pasta)
    base: env.VITE_ROTAS_MEMORIA === '1' ? './' : '/',
    resolve: pwa ? {} : {
      alias: { 'virtual:pwa-register': fileURLToPath(new URL('./src/stubs/pwa-register.ts', import.meta.url)) },
    },
    plugins: [
      react(),
      pwa && VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
        manifest: {
          name: 'Home Finance Family',
          short_name: 'Home Finance',
          description: 'As contas da casa, juntas e em dia.',
          lang: 'pt-BR',
          theme_color: '#7E9C8A',
          background_color: '#EEF0EA',
          display: 'standalone',
          start_url: '/',
          icons: [
            { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: { navigateFallback: '/index.html', runtimeCaching: [] },
      }),
    ].filter(Boolean),
  };
});
