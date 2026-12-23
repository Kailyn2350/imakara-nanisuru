import type { RecommendEnv } from '../../src/server/hotpepper';
import { lookupPlace } from '../../src/server/placeLookup';

/** 공유 링크로 들어온 사람에게 보여 줄 장소 하나: /api/place?hp=J001234567 */
export async function onRequestGet(context: { request: Request; env: RecommendEnv }): Promise<Response> {
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  try {
    const place = await lookupPlace(new URL(context.request.url).searchParams, context.env);
    return place ? json(200, { place }) : json(404, { error: 'Place not found' });
  } catch (err) {
    console.error('place lookup failed', err instanceof Error ? err.message : err);
    return json(502, { error: 'Lookup failed' });
  }
}
