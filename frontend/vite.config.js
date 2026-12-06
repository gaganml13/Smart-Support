import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// In dev, /api is proxied to the backend so the refresh-token cookie is same-origin.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': { target: env.VITE_PROXY_TARGET || 'http://localhost:5000', changeOrigin: true },
      },
    },
  };
});
