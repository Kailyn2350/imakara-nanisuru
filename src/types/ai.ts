/** 두 번째 고정 질문 '뭘 하고 싶어요?'의 선택지 (직접 입력하면 이 목록에 없는 값이 된다) */
export const ACTIVITIES = ['meal', 'cafe', 'drink', 'see', 'play', 'walk', 'time'] as const;
export type Activity = (typeof ACTIVITIES)[number];

/** 고정 질문(누구랑?·뭘 하고 싶어요?)의 수 */
export const FIXED_QUESTIONS = 2;
/** 그다음 AI가 만드는 질문 수. 연인에게만 얼마나 만났는지를 하나 더 묻는다. */
export const MAX_AI_QUESTIONS = 3;
export const aiQuestionCount = (companion: string | undefined): number =>
  companion === 'couple' ? MAX_AI_QUESTIONS : 2;

/** 직접 입력하는 답의 최대 글자 수 */
export const MAX_TYPED_ANSWER = 40;

export interface AiTurn {
  question: string;
  answer: string;
}

export interface AiQuestion {
  title: string;
  options: { emoji: string; label: string }[];
}

/** 검색 조건 태그 묶음 (기본 질문의 태그와 같은 이름) */
export interface AiPlan {
  tags: string[];
}

export interface AiRankCandidate {
  walkMinutes: number;
  facts: string; // 순위를 정할 때 쓸 사실만 (핫페퍼 가게는 이름·소개 글을 넣지 않는다)
}

export interface AiRanking {
  index: number;
  answer: number | null; // 이 장소가 가장 잘 맞는 답의 순서 (0부터)
}
