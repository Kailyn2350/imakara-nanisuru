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
import { onRequestPost as aiPost, type AiEnv } from './functions/api/ai';

export { AiQuota } from './src/server/aiQuota';

interface AssetsBinding {
  fetch: (request: Request) => Promise<Response>;
}

interface WorkerEnv extends AiEnv {
  ASSETS: AssetsBinding;
  HOTPEPPER_API_KEY?: string;
  AFFILIATE_BASE_URL?: string;
  STATS?: KvLike;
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

    if (url.pathname.startsWith('/api/ai/') && request.method === 'POST')
      return aiPost({ request, env });
    if (url.pathname === '/api/event' && request.method === 'POST')
      return eventPost({ request, env });
    if (url.pathname === '/api/stats' && request.method === 'GET') return statsGet({ env });

    return env.ASSETS.fetch(request);
  },
};
