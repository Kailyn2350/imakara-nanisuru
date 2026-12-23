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
import { ACTIVITIES, aiQuestionCount, FIXED_QUESTIONS, type Activity } from '../../src/types/ai';
import { takeQuota, type QuotaNamespace } from '../../src/server/aiQuota';

export interface AiEnv {
  AI?: AiBinding;
  AI_QUOTA?: QuotaNamespace;
  AI_LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> };
}

const MAX_BODY = 12_000;
const COMPANION_TEXT: Record<string, string> = {
  solo: 'alone',
  couple: 'with my partner, on a date',
  friends: 'with friends (2-3 people)',
  group: 'with a group (4 or more)',
};

const ACTIVITY_TEXT: Record<Activity, string> = {
  meal: 'have a filling meal',
  cafe: 'go to a cafe or have something sweet',
  drink: 'have a drink',
  see: 'see something, such as an aquarium, museum or movie',
  play: 'play and have fun, such as karaoke, games or bowling',
  walk: 'take a walk or enjoy a view',
  time: 'kill some time',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

/** POST /api/ai/question · /api/ai/plan · /api/ai/rank */
/** 첫 AI 질문은 고정 질문 두 개의 답과 시각만으로 정해지므로 잠시 저장해 두고 바로 보여 준다 */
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
  const activity = ACTIVITIES.find((id) => id === body?.activity) ?? null;
  if (!isLocale(locale) || !isTurns(turns)) return json({ error: 'Invalid request payload' }, 400);

  const overQuota = async () => !(await takeQuota(env.AI_QUOTA, ip));
  const tooMany = () => json({ error: 'Daily limit reached' }, 429);
  const hour = Math.floor(getJstNow().minutes / 60);
  try {
    switch (url.pathname) {
      case '/api/ai/question': {
        if (typeof companion !== 'string' || !Object.hasOwn(COMPANION_TEXT, companion) || turns.length < FIXED_QUESTIONS || turns.length >= FIXED_QUESTIONS + aiQuestionCount(companion))
          return json({ error: 'Invalid request payload' }, 400);
        const cache = turns.length === FIXED_QUESTIONS && activity ? edgeCache() : undefined;
        const cacheKey = `${url.origin}/api/ai/first/v3/${locale}/${companion}/${activity}/${hour}`;
        const saved = await cache?.match(cacheKey);
        if (saved) return json(await saved.json());
        if (await overQuota()) return tooMany();
        // 저장본은 여러 사람이 보므로 답은 보내온 문구 대신 정해진 말로 바꿔 만든다
        const safeTurns =
          cache && activity
            ? [
                { question: 'Who are you with?', answer: COMPANION_TEXT[companion] },
                { question: 'What do you want to do now?', answer: ACTIVITY_TEXT[activity] },
              ]
            : turns;
        const question = await nextQuestion(env.AI, { locale, companion, activity, turns: safeTurns, hour });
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
        if (await overQuota()) return tooMany();
        const plans = await makePlans(env.AI, { turns, hour });
        return plans.length > 0 ? json({ plans }) : json({ error: 'No usable plan' }, 502);
      }
      case '/api/ai/rank': {
        if (!isCandidates(candidates)) return json({ error: 'Invalid request payload' }, 400);
        if (await overQuota()) return tooMany();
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
