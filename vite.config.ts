import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import recommendHandler from './api/recommend';
import spotsHandler from './api/spots';
import geocodeHandler from './api/geocode';

function localApiProxyPlugin(): Plugin {
  return {
    name: 'local-api-proxy',
    configureServer(server) {
      server.middlewares.use('/api/recommend', (req, res) => {
        void recommendHandler(req, res);
      });
      server.middlewares.use('/api/spots', (req, res) => {
        void spotsHandler(req, res);
      });
      server.middlewares.use('/api/geocode', (req, res) => {
        void geocodeHandler(req, res);
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  if (env.HOTPEPPER_API_KEY && !process.env.HOTPEPPER_API_KEY) {
    process.env.HOTPEPPER_API_KEY = env.HOTPEPPER_API_KEY;
  }
  if (env.AFFILIATE_BASE_URL && !process.env.AFFILIATE_BASE_URL) {
    process.env.AFFILIATE_BASE_URL = env.AFFILIATE_BASE_URL;
  }

  return {
    plugins: [react(), tailwindcss(), localApiProxyPlugin()],
    server: {
      port: 5173,
    },
  };
});
