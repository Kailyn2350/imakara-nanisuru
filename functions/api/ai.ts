import {
  isCandidates,
  isLocale,
  isTurns,
  makePlans,
  nextQuestion,
  rankCandidates,
  type AiBinding,
} from '../../src/server/aiGuide';
import { getJstNow } from '../../src/utils/openingHours';
import { AI_QUESTION_COUNT } from '../../src/types/ai';

export interface AiEnv {
  AI?: AiBinding;
  AI_LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

const MAX_BODY = 12_000;
const COMPANION_TEXT: Record<string, string> = {
  solo: 'alone',
  couple: 'with my partner, on a date',
  friends: 'with friends (2-3 people)',
  group: 'with a group (4 or more)',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

/** POST /api/ai/question · /api/ai/plan · /api/ai/rank */
/** 첫 AI 질문은 '누구랑'만으로 정해지므로 잠시 저장해 두고 바로 보여 준다 */
const FIRST_QUESTION_TTL = 1800;
interface EdgeCache {
  match(key: string): Promise<Response | undefined>;
  put(key: string, response: Response): Promise<void>;
}
const edgeCache = () => (globalThis as { caches?: { default?: EdgeCache } }).caches?.default;

export async function onRequestPost({
  request,
  env,
}: {
  request: Request;
  env: AiEnv;
}): Promise<Response> {
  const url = new URL(request.url);
  // 다른 사이트에서 무료 한도를 써 버리지 못하도록 이 사이트의 요청만 받는다
  if (request.headers.get('Origin') !== url.origin) return json({ error: 'Forbidden' }, 403);
  if (!env.AI) return json({ error: 'AI is not available' }, 503);

  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (env.AI_LIMIT && !(await env.AI_LIMIT.limit({ key: ip })).success)
    return json({ error: 'Too many requests' }, 429);

  const text = await request.text();
  if (text.length > MAX_BODY) return json({ error: 'Invalid request payload' }, 400);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return json({ error: 'Invalid request payload' }, 400);
  }
  const { locale, turns, companion, candidates } = body ?? {};
  if (!isLocale(locale) || !isTurns(turns)) return json({ error: 'Invalid request payload' }, 400);

  const hour = Math.floor(getJstNow().minutes / 60);
  try {
    switch (url.pathname) {
      case '/api/ai/question': {
        if (typeof companion !== 'string' || !Object.hasOwn(COMPANION_TEXT, companion) || turns.length > AI_QUESTION_COUNT)
          return json({ error: 'Invalid request payload' }, 400);
        const cache = turns.length === 1 ? edgeCache() : undefined;
        const cacheKey = `${url.origin}/api/ai/first/${locale}/${companion}`;
        const saved = await cache?.match(cacheKey);
        if (saved) return json(await saved.json());
        // 저장본은 여러 사람이 보므로 첫 답은 보내온 문구 대신 정해진 말로 바꿔 만든다
        const safeTurns = cache ? [{ question: 'Who are you with?', answer: COMPANION_TEXT[companion] }] : turns;
        const question = await nextQuestion(env.AI, { locale, companion, turns: safeTurns, hour });
        if (question && cache)
          await cache.put(
            cacheKey,
            new Response(JSON.stringify({ question }), {
              headers: { 'Cache-Control': `max-age=${FIRST_QUESTION_TTL}` },
            })
          );
        return question ? json({ question }) : json({ error: 'No usable question' }, 502);
      }
      case '/api/ai/plan': {
        const plans = await makePlans(env.AI, { turns, hour });
        return plans.length > 0 ? json({ plans }) : json({ error: 'No usable plan' }, 502);
      }
      case '/api/ai/rank': {
        if (!isCandidates(candidates)) return json({ error: 'Invalid request payload' }, 400);
        const ranking = await rankCandidates(env.AI, { turns, candidates, hour });
        return ranking.length > 0 ? json({ ranking }) : json({ error: 'No usable ranking' }, 502);
      }
      default:
        return json({ error: 'Not Found' }, 404);
    }
  } catch (err) {
    // 하루 무료 한도 초과도 여기로 온다. 화면은 기본 질문으로 이어 간다.
    console.error('AI request failed', err instanceof Error ? err.message : err);
    return json({ error: 'AI request failed' }, 503);
  }
}
