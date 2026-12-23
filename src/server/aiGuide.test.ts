import { describe, expect, it } from 'vitest';
import questionsData from '../data/questions.json';
import { onRequestPost } from '../../functions/api/ai';
import {
  EXTRAS,
  GENRES,
  isInLanguage,
  nextQuestion,
  readJson,
  toPlans,
  toQuestion,
  toRanking,
  type AiBinding,
} from './aiGuide';

const knownTags = new Set(
  Object.values(questionsData.questions).flatMap((q) => q.options.map((o) => o.tag))
);
const reply = (content: string): AiBinding => ({
  run: async () => ({ choices: [{ message: { content } }] }),
});
const turns = [{ question: '지금 누구랑 있어요?', answer: '연인·데이트' }];

describe('AI 질문', () => {
  it('검색 태그는 모두 기본 질문에 있는 태그다', () => {
    const tags = [
      ...Object.entries(GENRES).flatMap(([id, g]) => [id, g.intent, ...Object.keys(g.styles)]),
      ...Object.values(EXTRAS).flat(),
    ];
    expect(tags.filter((tag) => !knownTags.has(tag))).toEqual([]);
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
    const req = { locale: 'ko' as const, companion: 'couple', turns, hour: 20 };
    expect(await nextQuestion(reply('{}'), req)).toBeNull();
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
      { number: 9, reason: '없는 곳' },
      { number: 2, reason: '걸어서 3분이라 가까워요' },
      { number: 2, reason: '중복' },
      { number: '1', reason: '近いです' },
    ];
    expect(toRanking({ ranking }, 3, 'ko')).toEqual([
      { index: 1, reason: '걸어서 3분이라 가까워요' },
      { index: 0, reason: '' },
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
  const body = { locale: 'ko', companion: 'couple', turns };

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
