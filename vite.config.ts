import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Kept on the dev server, not in the client bundle. Production serves the same
// payload from the Worker so the browser never hard-codes the provider URL.
const DIRECT_FRENCH_VOICE = {
  endpoint: 'https://mowdep-kokoro-french.hf.space/gradio_api/call/predict',
  voice: 'ff_siwis',
  provider: 'kokoro-fr-space-direct',
};

function directVoiceConfig(): Plugin {
  return {
    name: 'aria-direct-voice-config',
    configureServer(server) {
      server.middlewares.use('/api/voice-config', (request, response) => {
        if (request.method !== 'GET') {
          response.statusCode = 405;
          response.end();
          return;
        }
        response.setHeader('Content-Type', 'application/json; charset=utf-8');
        response.setHeader('Cache-Control', 'no-store');
        response.end(JSON.stringify(DIRECT_FRENCH_VOICE));
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), directVoiceConfig()],
  build: {
    target: 'es2020',
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        manualChunks: { react: ['react', 'react-dom'] },
      },
    },
  },
  server: {
    proxy: {
      '/api/tts': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
      '/api/chat': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
      '/api/ai-config': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
});
