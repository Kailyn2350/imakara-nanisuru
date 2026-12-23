/** 첫 질문(누구랑?) 다음에 AI가 만드는 질문 수 */
export const AI_QUESTION_COUNT = 4;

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
