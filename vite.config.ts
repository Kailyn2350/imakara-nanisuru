import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import recommendHandler from './api/recommend';
import spotsHandler from './api/spots';
import geocodeHandler from './api/geocode';
import { AREA_GUIDES } from './src/guides/areas';
import { renderAbout, renderGuide, renderSitemap } from './src/guides/render';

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

/** 지역 안내 페이지와 sitemap.xml 을 정적 HTML로 만든다 (검색엔진이 JS 없이 읽을 수 있도록) */
function areaGuidesPlugin(): Plugin {
  return {
    name: 'area-guides',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0].replace(/^\/|\/$/g, '');
        const guide = AREA_GUIDES.find((g) => g.slug === path);
        if (!guide && path !== 'about') return next();
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(guide ? renderGuide(guide) : renderAbout());
      });
    },
    generateBundle() {
      for (const guide of AREA_GUIDES) {
        this.emitFile({
          type: 'asset',
          fileName: `${guide.slug}/index.html`,
          source: renderGuide(guide),
        });
      }
      this.emitFile({ type: 'asset', fileName: 'about/index.html', source: renderAbout() });
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: renderSitemap() });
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
    plugins: [react(), tailwindcss(), localApiProxyPlugin(), areaGuidesPlugin()],
    server: {
      port: 5173,
    },
  };
});
