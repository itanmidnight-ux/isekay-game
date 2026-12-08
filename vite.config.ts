import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [viteSingleFile()],
  assetsInclude: ['**/*.glb'],
  build: {
    target: 'es2020',
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    minify: 'esbuild',
    chunkSizeWarningLimit: 8000,
  },
  server: { host: '127.0.0.1', port: 5173 },
});
