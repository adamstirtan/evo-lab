import { defineConfig } from 'vite';

// The app defaults its Ollama base URL to the same-origin /ollama path.
// In production nginx proxies that to Ollama; in dev and preview Vite
// does the same job, so AI authoring works out of the box with no CORS
// setup. Edit the target if your Ollama lives elsewhere.
const ollamaProxy = {
  '/ollama': {
    target: 'http://192.168.0.200:11434',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/ollama/, ''),
  },
};

export default defineConfig({
  server: { port: 5173, host: true, proxy: ollamaProxy },
  preview: { port: 8080, host: true, proxy: ollamaProxy },
  build: { target: 'es2022', sourcemap: true },
});
