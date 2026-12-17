import { searchJapanLocations } from '../../src/server/geocode';

interface PagesFunctionContext {
  request: Request;
}

const CORS_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const url = new URL(context.request.url);
  const q = url.searchParams.get('q') || '';
  const langParam = url.searchParams.get('lang');
  const lang = langParam === 'ko' || langParam === 'en' ? langParam : 'ja';
  const data = await searchJapanLocations(q, lang);
  return new Response(JSON.stringify(data), { status: 200, headers: CORS_HEADERS });
}
