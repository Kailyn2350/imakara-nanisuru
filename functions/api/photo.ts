import { findGooglePhoto, isPhotoTarget, type PhotoEnv } from '../../src/server/googlePhoto';

export interface PhotoApiEnv extends PhotoEnv {
  AI_LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

/** POST /api/photo { name, lat, lng } → { photo } (없거나 이번 달 몫을 다 썼으면 null) */
export async function onRequestPost({
  request,
  env,
}: {
  request: Request;
  env: PhotoApiEnv;
}): Promise<Response> {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  if (request.headers.get('Origin') !== new URL(request.url).origin)
    return json({ error: 'Forbidden' }, 403);
  if (!env.GOOGLE_MAPS_API_KEY) return json({ photo: null });

  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (env.AI_LIMIT && !(await env.AI_LIMIT.limit({ key: `photo:${ip}` })).success)
    return json({ error: 'Too many requests' }, 429);

  const body: unknown = await request.json().catch(() => null);
  if (!isPhotoTarget(body)) return json({ error: 'Invalid request payload' }, 400);
  try {
    return json({ photo: await findGooglePhoto(body, env) });
  } catch (err) {
    console.error('Google photo failed', err instanceof Error ? err.message : err);
    return json({ photo: null });
  }
}
