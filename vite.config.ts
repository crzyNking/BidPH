import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Resolves @appdeploy/client to either the real Supabase backend (real mode)
// or the local stub (when VITE_BACKEND_MODE=stub or APPDEPLOY_LOCAL_STUB=1).
export default defineConfig(({ command, mode }) => {
  const rootDir = path.dirname(fileURLToPath(import.meta.url));
  const env = loadEnv(mode, rootDir, '');
  const useStub =
    process.env.APPDEPLOY_LOCAL_STUB === '1' ||
    env.VITE_BACKEND_MODE === 'stub';
  const useSupabase =
    !useStub &&
    (env.VITE_BACKEND_MODE === 'supabase' ||
      Boolean(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY) ||
      command === 'serve' ||
      command === 'build');

  const supabaseBackend = path.resolve(rootDir, 'src/lib/supabase-backend.ts');
  const appdeployStub = path.resolve(rootDir, 'src/stubs/appdeploy-client.ts');

  return {
    plugins: [react()],
    base: './',
    resolve: {
      alias: useStub
        ? { '@appdeploy/client': appdeployStub }
        : useSupabase
        ? { '@appdeploy/client': supabaseBackend }
        : undefined,
    },
    build: {
      outDir: process.env.APPDEPLOY_VITE_OUT_DIR || 'dist',
      sourcemap:
        process.env.APPDEPLOY_VITE_SOURCEMAP === 'hidden' ? 'hidden' : false,
      target: ['chrome87', 'edge88', 'firefox78', 'safari14'],
    },
  };
});
