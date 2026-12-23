import {
  ACTIVITIES,
  type Activity,
  type AiPlan,
  type AiQuestion,
  type AiRankCandidate,
  type AiRanking,
  type AiTurn,
} from '../types/ai';
import type { AnswerRecord, PlaceItem, QuestionNode } from '../types/place';
import { isKnownChain } from './chains';
import { getLocale, t } from './i18n';

const TIMEOUT_MS = 10_000;

/** 한 브라우저에서 하루에 AI로 추천받을 수 있는 횟수. 넘으면 기본 질문으로 이어 간다. */
const DAILY_AI_USES = 5;
const USES_KEY = 'imakara_ai_uses';
const jstDay = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

function usesToday(): number {
  try {
    const [day, count] = (window.localStorage.getItem(USES_KEY) ?? '').split(':');
    return day === jstDay() ? Number(count) || 0 : 0;
  } catch {
    return 0; // 저장이 막힌 브라우저는 서버 제한만 적용한다
  }
}
export const canUseAi = (): boolean => usesToday() < DAILY_AI_USES;
export function countAiUse(): void {
  try {
    window.localStorage.setItem(USES_KEY, `${jstDay()}:${usesToday() + 1}`);
  } catch {
    // 저장이 막힌 브라우저
  }
}

export const ACTIVITY_QUESTION = 'ai_activity';
const ACTIVITY_EMOJI: Record<Activity, string> = {
  meal: '🍚',
  cafe: '☕',
  drink: '🍻',
  see: '🐠',
  play: '🎤',
  walk: '🌃',
  time: '⏳',
};
/** 기본 질문으로 넘어갈 때, 이미 고른 답을 다시 묻지 않도록 이어 붙일 큰 목적 */
export const BASIC_INTENT: Record<string, string> = {
  meal: 'food_drink',
  cafe: 'food_drink',
  drink: 'food_drink',
  see: 'indoor_play',
  play: 'indoor_play',
  time: 'indoor_play',
  walk: 'walk_view',
} satisfies Record<Activity, string>;

/** 두 번째 질문 '뭘 하고 싶어요?'는 정확해야 하므로 AI에 맡기지 않고 정해 둔다 */
export const activityQuestion = (): QuestionNode => ({
  id: ACTIVITY_QUESTION,
  stepGroup: 'main_intent',
  title: t('activity.title'),
  options: ACTIVITIES.map((id) => ({
    id,
    tag: '',
    nextQuestionId: null,
    emoji: ACTIVITY_EMOJI[id],
    label: t(`activity.${id}`),
    subLabel: t(`activity.${id}Sub`),
  })),
});

export const isAiAnswer = (answer: AnswerRecord): boolean => answer.questionId.startsWith('ai_');

async function postAi<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`/api/ai/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`AI error: ${res.status}`);
  return (await res.json()) as T;
}

const toTurns = (answers: AnswerRecord[]): AiTurn[] =>
  answers.map((a) => ({ question: a.question ?? '', answer: a.label }));

export async function fetchAiQuestion(answers: AnswerRecord[]): Promise<AiQuestion> {
  const { question } = await postAi<{ question: AiQuestion }>('question', {
    locale: getLocale(),
    companion: answers[0]?.tag,
    activity: answers[1]?.optionId,
    turns: toTurns(answers),
  });
  return question;
}

export async function fetchAiPlans(answers: AnswerRecord[]): Promise<AiPlan[]> {
  const { plans } = await postAi<{ plans: AiPlan[] }>('plan', {
    locale: getLocale(),
    turns: toTurns(answers),
  });
  return plans;
}

/** 순위를 정할 때 AI에 넘기는 사실. 핫페퍼 가게는 약관에 맞춰 이름·소개 글을 넣지 않는다. */
export function toCandidate(place: PlaceItem): AiRankCandidate {
  const facts = [
    place.source === 'hotpepper' ? '' : `${place.name}: ${place.description.slice(0, 80)}`,
    place.category,
    place.source === 'hotpepper' ? (isKnownChain(place.name) ? 'well-known chain' : 'not a known chain') : '',
    place.tags.join(', '),
    place.budgetText,
    place.conditionNote ? 'only partly matches the search' : '',
  ];
  return {
    walkMinutes: place.walkingMinutes,
    facts: facts.filter(Boolean).join('; ').slice(0, 260),
  };
}

/** 여러 검색 결과를 번갈아 합친다 (같은 장소는 한 번만) */
export function mergePlaces(lists: PlaceItem[][], max: number): PlaceItem[] {
  const merged: PlaceItem[] = [];
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let i = 0; i < longest; i++) {
    for (const list of lists) {
      const place = list[i];
      if (place && !merged.some((p) => p.id === place.id)) merged.push(place);
    }
  }
  return merged.slice(0, max);
}

/** AI가 고른 순서를 앞에 두고, 고르지 않은 후보는 원래 순서대로 뒤에 붙인다 */
export function applyRanking(
  places: PlaceItem[],
  ranking: AiRanking[],
  answers: AnswerRecord[]
): PlaceItem[] {
  const picked = ranking
    .filter((r) => places[r.index])
    .map((r, i) => ({
      ...places[r.index],
      aiRank: i + 1,
      // '누구랑'(첫 답)은 어느 곳에나 맞아 이유가 되지 않으므로 보여 주지 않는다
      aiMatch: r.answer ? answers[r.answer]?.label : undefined,
    }));
  const pickedIds = new Set(picked.map((p) => p.id));
  return [...picked, ...places.filter((p) => !pickedIds.has(p.id))];
}

/** 순위를 못 받으면 기본 점수 순서를 그대로 쓴다 */
export async function rankWithAi(
  places: PlaceItem[],
  answers: AnswerRecord[]
): Promise<PlaceItem[]> {
  if (places.length < 2) return places;
  try {
    const { ranking } = await postAi<{ ranking: AiRanking[] }>('rank', {
      locale: getLocale(),
      turns: toTurns(answers),
      candidates: places.map(toCandidate),
    });
    return applyRanking(places, ranking, answers);
  } catch {
    return places;
  }
}
