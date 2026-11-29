import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// @appdeploy/client is injected by the AppDeploy hosted runtime. The alias is
// opt-in so production builds always use the platform-provided client.
const useLocalStub = process.env.APPDEPLOY_LOCAL_STUB === '1';
const appdeployStub = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  'src/stubs/appdeploy-client.ts'
);

export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: {
    alias: useLocalStub
      ? { '@appdeploy/client': appdeployStub }
      : undefined,
  },
  build: {
    outDir: process.env.APPDEPLOY_VITE_OUT_DIR || 'dist',
    sourcemap:
      process.env.APPDEPLOY_VITE_SOURCEMAP === 'hidden' ? 'hidden' : false,
    target: ['chrome87', 'edge88', 'firefox78', 'safari14'],
  },
});
