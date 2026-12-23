import {
  onRequestOptions as recommendOptions,
  onRequestPost as recommendPost,
} from './functions/api/recommend';
import {
  onRequestOptions as spotsOptions,
  onRequestPost as spotsPost,
} from './functions/api/spots';
import {
  onRequestOptions as geocodeOptions,
  onRequestGet as geocodeGet,
} from './functions/api/geocode';
import {
  onRequestPost as eventPost,
  onRequestGet as statsGet,
  type KvLike,
} from './functions/api/event';
import { onRequestGet as placeGet } from './functions/api/place';
import { isPreviewBot, isSharePath, shareHtml } from './src/server/sharePage';
import { lookupPlace } from './src/server/placeLookup';
import { localeFromPath, localeHome } from './src/utils/i18n';
import { onRequestPost as photoPost } from './functions/api/photo';
import { onRequestPost as aiPost, type AiEnv } from './functions/api/ai';

export { AiQuota } from './src/server/aiQuota';

interface AssetsBinding {
  fetch: (request: Request) => Promise<Response>;
}

interface WorkerEnv extends AiEnv {
  ASSETS: AssetsBinding;
  HOTPEPPER_API_KEY?: string;
  AFFILIATE_BASE_URL?: string;
  GOOGLE_MAPS_API_KEY?: string;
  STATS?: KvLike;
}

/** 공유 링크: 첫 화면 HTML에 메신저 미리보기용 제목과 그림을 넣어 보낸다 */
async function sharePage(request: Request, url: URL, env: WorkerEnv): Promise<Response> {
  const home = await env.ASSETS.fetch(
    new Request(new URL(localeHome(localeFromPath(url.pathname)), url))
  );
  if (!home.ok) return home;
  const place = isPreviewBot(request.headers.get('User-Agent'))
    ? await lookupPlace(url.searchParams, env).catch(() => null)
    : null;
  return new Response(shareHtml(await home.text(), url, place), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/recommend') {
      if (request.method === 'OPTIONS') return recommendOptions();
      if (request.method === 'POST') return recommendPost({ request, env });
      return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.pathname === '/api/spots') {
      if (request.method === 'OPTIONS') return spotsOptions();
      if (request.method === 'POST') return spotsPost({ request });
      return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.pathname === '/api/geocode') {
      if (request.method === 'OPTIONS') return geocodeOptions();
      if (request.method === 'GET') return geocodeGet({ request });
      return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.pathname === '/api/place' && request.method === 'GET')
      return placeGet({ request, env });
    if (isSharePath(url.pathname)) return sharePage(request, url, env);
    if (url.pathname.startsWith('/api/ai/') && request.method === 'POST')
      return aiPost({ request, env });
    if (url.pathname === '/api/photo' && request.method === 'POST')
      return photoPost({ request, env });
    if (url.pathname === '/api/event' && request.method === 'POST')
      return eventPost({ request, env });
    if (url.pathname === '/api/stats' && request.method === 'GET') return statsGet({ env });

    return env.ASSETS.fetch(request);
  },
};
