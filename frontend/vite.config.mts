import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react-swc';
import { loadEnv } from 'vite';

const proxyTarget = (env: Record<string, string>) =>
  env.VITE_PROXY_TARGET?.trim() || 'http://127.0.0.1:3000';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = proxyTarget(env);
  const proxy = {
    '/api': { target, changeOrigin: true, secure: false },
    '/uploads': { target, changeOrigin: true, secure: false }
  };

  return {
    plugins: [react()],
    test: {
      environment: 'node',
      include: ['src/**/*.test.js']
    },
    server: {
      port: 5173,
      proxy
    },
    preview: { proxy }
  };
});

