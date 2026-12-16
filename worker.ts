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

interface AssetsBinding {
  fetch: (request: Request) => Promise<Response>;
}

interface WorkerEnv {
  ASSETS: AssetsBinding;
  HOTPEPPER_API_KEY?: string;
  AFFILIATE_BASE_URL?: string;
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

    return env.ASSETS.fetch(request);
  },
};
