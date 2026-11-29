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
  build: { target: 'es2020', cssCodeSplit: false },
  server: {
    proxy: {
      '/api/tts': {
        target: 'https://therfall-colonie-xylos-9-r0zy7b.freebuff.site',
        changeOrigin: true,
      },
      '/api/chat': {
        target: 'https://therfall-colonie-xylos-9-r0zy7b.freebuff.site',
        changeOrigin: true,
      },
    },
  },
});
