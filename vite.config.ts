import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import recommendHandler from './api/recommend';
import spotsHandler from './api/spots';
import geocodeHandler from './api/geocode';
import { AREA_GUIDES } from './src/guides/areas';
import { renderAbout, renderGuide, renderSitemap } from './src/guides/render';
import { onRequestGet as placeGet } from './functions/api/place';
import { isSharePath } from './src/server/sharePage';
import { localizeHtml } from './src/guides/localeHtml';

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
      server.middlewares.use('/api/place', (req, res) => {
        const request = new Request(`http://localhost${req.originalUrl}`);
        void placeGet({ request, env: process.env }).then(async (response) => {
          res.statusCode = response.status;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(await response.text());
        });
      });
      server.middlewares.use('/api/geocode', (req, res) => {
        void geocodeHandler(req, res);
      });
    },
  };
}

/** 한국어(/ko/)·영어(/en/) 첫 화면: 빌드된 index.html에 언어별 제목·설명·hreflang을 넣어 복사한다 */
function localePagesPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'locale-pages',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const file = path.resolve(outDir, 'index.html');
      if (!fs.existsSync(file)) return;
      const html = fs.readFileSync(file, 'utf8');
      fs.writeFileSync(file, localizeHtml(html, 'ja'));
      for (const locale of ['ko', 'en'] as const) {
        fs.mkdirSync(path.resolve(outDir, locale), { recursive: true });
        fs.writeFileSync(path.resolve(outDir, locale, 'index.html'), localizeHtml(html, locale));
      }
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
        if (path === 'ko' || path === 'en' || isSharePath(`/${path}`)) {
          req.url = '/';
          return next();
        }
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
      this.emitFile({
        type: 'asset',
        fileName: 'about/index.html',
        source: renderAbout(),
      });
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: renderSitemap(),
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
    plugins: [react(), tailwindcss(), localApiProxyPlugin(), areaGuidesPlugin(), localePagesPlugin()],
    server: {
      port: 5173,
      // AI는 Cloudflare에서만 돌아가므로 로컬 개발에서는 실제 사이트의 API를 쓴다
      proxy: {
        '/api/ai': {
          target: 'https://imakarago.com',
          changeOrigin: true,
          headers: { origin: 'https://imakarago.com' },
        },
      },
    },
  };
});
