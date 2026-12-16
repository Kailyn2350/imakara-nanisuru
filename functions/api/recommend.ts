import {
  isValidRecommendRequest,
  recommendPlaces,
  type RecommendEnv,
} from '../../src/server/hotpepper';

const CORS_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context: {
  request: Request;
  env: RecommendEnv;
}): Promise<Response> {
  const body: unknown = await context.request.json().catch(() => null);
  if (!isValidRecommendRequest(body)) {
    return new Response(JSON.stringify({ error: 'Invalid request payload' }), {
      status: 400,
      headers: CORS_HEADERS,
    });
  }
  const result = await recommendPlaces(body, context.env);
  return new Response(JSON.stringify(result), { status: 200, headers: CORS_HEADERS });
}
