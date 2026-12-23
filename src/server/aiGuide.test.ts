import { buildHotPepperParams } from './hotpepper';
import { describe, expect, it } from 'vitest';
import questionsData from '../data/questions.json';
import { onRequestPost } from '../../functions/api/ai';
import {
  EXTRAS,
  GENRES,
  isInLanguage,
  nextQuestion,
  readJson,
  runWithHedge,
  toPlans,
  toQuestion,
  topicFor,
  toRanking,
  type AiBinding,
} from './aiGuide';

const knownTags = new Set(
  Object.values(questionsData.questions).flatMap((q) => q.options.map((o) => o.tag))
);
const reply = (content: string): AiBinding => ({
  run: async () => ({ choices: [{ message: { content } }] }),
});
const turns = [
  { question: '지금 누구랑 있어요?', answer: '연인·데이트' },
  { question: '지금 뭐 하고 싶어요?', answer: '든든하게 밥 먹기' },
];

describe('AI 질문', () => {
  it('검색 태그는 모두 기본 질문에 있는 태그다', () => {
    const tags = [
      ...Object.entries(GENRES).flatMap(([id, g]) => [id, g.intent, ...Object.keys(g.styles)]),
      ...Object.values(EXTRAS).flat(),
    ];
    // 체인점·동네 가게 취향은 AI 질문에만 있고 점수 계산에서 쓴다
    expect(tags.filter((tag) => !knownTags.has(tag))).toEqual([
      'yakiniku_only',
      'curry',
      'chain',
      'local_shop',
    ]);
  });

  it('모델 응답 형식이 달라도 JSON을 읽는다', () => {
    expect(readJson({ response: '```json\n{"a":1}\n```' })).toEqual({ a: 1 });
    expect(readJson({ response: { a: 1 } })).toEqual({ a: 1 });
    expect(readJson({ choices: [{ message: { content: 'x {"a":1}' } }] })).toEqual({ a: 1 });
    expect(readJson({ response: '모르겠어요' })).toBeNull();
    expect(readJson(null)).toBeNull();
  });

  it('다른 언어가 섞인 선택지는 버리고, 3개보다 적으면 쓰지 않는다', () => {
    expect(isInLanguage('조용한 곳', 'ko')).toBe(true);
    expect(isInLanguage('조용한 居酒屋', 'ko')).toBe(false);
    expect(isInLanguage('静かな場所', 'ja')).toBe(true);
    const options = ['1년 이내', '1~3년', '3년 이상', '久しぶり'].map((label) => ({ emoji: '💕', label }));
    expect(toQuestion({ question: '사귄 지 얼마나 됐어요?', options }, 'ko')?.options).toHaveLength(3);
    expect(toQuestion({ question: '사귄 지 얼마나 됐어요?', options: options.slice(1) }, 'ko')).toBeNull();
  });

  it('쓸 수 없는 답이 계속 오면 null을 준다', async () => {
    const req = { locale: 'ko' as const, companion: 'couple', activity: 'meal' as const, turns, hour: 20 };
    expect(await nextQuestion(reply('{}'), req)).toBeNull();
  });
});

describe('질문 주제와 예산', () => {
  it('고른 활동에 맞는 것을 묻는다', () => {
    expect(topicFor(0, 'couple', 'meal')).toContain('how long the couple');
    expect(topicFor(0, 'friends', 'meal')).toContain('what they want to eat');
    expect(topicFor(1, 'friends', 'meal')).toContain('chain');
    expect(topicFor(0, 'solo', 'time')).toContain('how much time');
    expect(topicFor(0, 'solo', null)).toContain('typed');
  });

  it('이자카야를 저렴하게 고르면 3,000엔 이하로 찾는다', () => {
    const plan = (genre: string) =>
      toPlans({ plans: [{ genre, extras: ['lively', 'budget_1500'] }] })[0].tags;
    expect(plan('izakaya')).toContain('budget_3000');
    expect(plan('meal')).toContain('budget_1500');
  });

  it('취향이 다른 칸에 적혀 와도 받아들인다', () => {
    const item = { genre: 'meal', extras: ['cuisine_japanese', 'budget_5000'] };
    expect(toPlans({ plans: [item] })[0].tags).toEqual([
      'food_drink',
      'meal',
      'cuisine_japanese',
      'budget_5000',
    ]);
  });

  it('AI가 음식 종류를 빠뜨리면 답에 나온 음식으로 채운다', () => {
    const meal = (...answers: string[]) =>
      toPlans(
        { plans: [{ genre: 'meal', style: 'sushi' }] },
        answers.map((answer) => ({ question: '', answer }))
      )[0].tags;
    expect(meal('초밥', '조금 비싸도 특별한 곳')).toContain('cuisine_japanese');
    expect(meal('ラーメンが食べたい')).toContain('cuisine_chinese_ramen');
    expect(meal('배부르게 먹고 싶어')).toEqual(['food_drink', 'meal']);
  });

  it('고기 구이는 한식당이 아니라 야키니쿠 가게만 찾는다', () => {
    const [{ tags }] = toPlans({ plans: [{ genre: 'meal', style: 'yakiniku_only' }] });
    expect(tags).toEqual(['food_drink', 'meal', 'yakiniku_only', 'cuisine_korean_yakiniku']);
    const params = buildHotPepperParams(
      { lat: 35, lng: 139, selectedTags: tags, rangeCode: 3 },
      'key',
      720,
      { includeKeyword: true, includePrivateRoom: true }
    );
    expect(params.get('genre')).toBe('G008');
  });
});

describe('느린 응답', () => {
  const later = (value: string, ms: number) =>
    new Promise<string>((resolve) => setTimeout(() => resolve(value), ms));

  it('오래 걸리면 한 번 더 보내고 먼저 온 답을 쓴다', async () => {
    let calls = 0;
    const run = () => (++calls === 1 ? later('slow', 400) : later('fast', 5));
    expect(await runWithHedge(run, 20)).toBe('fast');
    expect(calls).toBe(2);
  });

  it('바로 답하거나 바로 실패하면 다시 보내지 않는다', async () => {
    let calls = 0;
    expect(await runWithHedge(() => (++calls, later('ok', 1)), 30)).toBe('ok');
    await expect(
      runWithHedge(() => (++calls, Promise.reject(new Error('limit'))), 30)
    ).rejects.toThrow();
    await later('', 50);
    expect(calls).toBe(2);
  });
});

describe('AI 검색 조건', () => {
  it('없는 장르·취향은 버리고 모순되는 조건은 하나만 남긴다', () => {
    expect(
      toPlans({
        plans: [
          { genre: 'constructor' },
          { genre: 'izakaya', style: 'cafe_coffee', extras: ['quiet', 'lively', 'budget_3000', 'budget_1500'] },
          { genre: 'izakaya' },
          { genre: 'night_view', style: 'night_free_view', extras: ['quiet'] },
          { genre: 'cafe' },
        ],
      })
    ).toEqual([
      { tags: ['food_drink', 'izakaya', 'quiet', 'budget_3000'] },
      { tags: ['walk_view', 'night_view', 'night_free_view'] },
    ]);
    expect(toPlans(null)).toEqual([]);
  });
});

describe('AI 순위', () => {
  it('목록에 없는 번호와 중복은 버린다', () => {
    const ranking = [
      { number: 9, answer: 1 },
      { number: 2, answer: 1 },
      { number: 2, answer: 2 },
      { number: '1', answer: 7 },
    ];
    expect(toRanking({ ranking }, 3, 2)).toEqual([
      { index: 1, answer: 0 },
      { index: 0, answer: null },
    ]);
  });
});

describe('/api/ai', () => {
  const call = (body: unknown, init: { origin?: string; ok?: boolean; ai?: AiBinding } = {}) =>
    onRequestPost({
      request: new Request('https://example.com/api/ai/question', {
        method: 'POST',
        headers: { Origin: init.origin ?? 'https://example.com' },
        body: JSON.stringify(body),
      }),
      env: { AI: init.ai, AI_LIMIT: { limit: async () => ({ success: init.ok ?? true }) } },
    });
  const good = JSON.stringify({
    question: '사귄 지 얼마나 됐어요?',
    options: ['1년 이내', '1~3년', '3년 이상'].map((label) => ({ emoji: '💕', label })),
  });
  const body = { locale: 'ko', companion: 'couple', activity: 'meal', turns };

  it('다른 사이트·과도한 요청·잘못된 요청을 막는다', async () => {
    const ai = reply(good);
    expect((await call(body, { ai })).status).toBe(200);
    expect((await call(body, { ai, origin: 'https://evil.example' })).status).toBe(403);
    expect((await call(body, { ai, ok: false })).status).toBe(429);
    expect((await call({ ...body, turns: [] }, { ai })).status).toBe(400);
    expect((await call(null, { ai })).status).toBe(400);
    expect((await call(body)).status).toBe(503);
  });

  it('한도 초과 같은 모델 오류는 503으로 알린다', async () => {
    const ai: AiBinding = { run: async () => Promise.reject(new Error('limit')) };
    expect((await call(body, { ai })).status).toBe(503);
  });
});
