import { fetchOverpassSpots, type OverpassSpotsRequest } from '../../src/server/overpassSpots';

interface PagesFunctionContext {
  request: Request;
}

const CORS_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  let body: OverpassSpotsRequest;
  try {
    body = (await context.request.json()) as OverpassSpotsRequest;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400,
      headers: CORS_HEADERS,
    });
  }

  const result = await fetchOverpassSpots(body);
  return new Response(JSON.stringify(result), { status: 200, headers: CORS_HEADERS });
}
