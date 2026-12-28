import { themeColors } from './src/theme-build.js';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [themeColors(), react(), {
    name: 'preload-session',
    transformIndexHtml() {
      if (process.env.VITE_PREPTRACK_ENTRY_ONLY === 'true' || process.env.VITE_API_BASE) return [];
      return [{ tag: 'link', attrs: { rel: 'preload', href: '/api/auth/session', as: 'fetch', crossorigin: 'use-credentials' }, injectTo: 'head-prepend' }];
    }
  }],
  server: { proxy: { '/api': 'http://127.0.0.1:8080', '/actuator': 'http://127.0.0.1:8080' } }
});
