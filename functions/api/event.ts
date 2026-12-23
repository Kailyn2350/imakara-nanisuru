/** 버튼 클릭 수 집계: 하루 단위 카운터를 KV(STATS)에 저장한다. 개인 정보는 저장하지 않는다. */
export interface KvLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  list(options: { prefix: string; cursor?: string }): Promise<{
    keys: { name: string }[];
    list_complete: boolean;
    cursor?: string;
  }>;
}

const ALLOWED = /^(pro_open|pro_want|ai_(start|done|fallback|skip|typed)|share_(send|open|go|more)|banner_(klook|asoview)|partner_(klook|kkday|asoview))_(ja|ko|en)$/;

function today(): string {
  // 일본 시간 기준 날짜
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

export async function onRequestPost({
  request,
  env,
}: {
  request: Request;
  env: { STATS?: KvLike };
}) {
  try {
    const { name } = (await request.json()) as { name?: string };
    if (!name || !ALLOWED.test(name) || !env.STATS) return new Response(null, { status: 204 });
    const key = `${today()}:${name}`;
    const count = Number((await env.STATS.get(key)) ?? '0') + 1;
    await env.STATS.put(key, String(count), {
      expirationTtl: 60 * 60 * 24 * 400,
    });
  } catch {
    // 집계 실패는 무시
  }
  return new Response(null, { status: 204 });
}

/** 합계 보기: /api/stats → { total: {...}, byDay: {...} } */
export async function onRequestGet({ env }: { env: { STATS?: KvLike } }) {
  const byDay: Record<string, Record<string, number>> = {};
  const total: Record<string, number> = {};
  if (env.STATS) {
    let cursor: string | undefined;
    do {
      const page = await env.STATS.list({ prefix: '20', cursor });
      for (const { name } of page.keys) {
        const [day, event] = name.split(':');
        const n = Number((await env.STATS.get(name)) ?? '0');
        (byDay[day] ??= {})[event] = n;
        total[event] = (total[event] ?? 0) + n;
      }
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
  }
  return new Response(JSON.stringify({ total, byDay }, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
