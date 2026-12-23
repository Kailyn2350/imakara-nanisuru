import { getLocale } from './i18n';
import type { AiPlan } from '../types/ai';
import type { AnswerRecord, LocationState, PlaceItem, QuestionNode } from '../types/place';

export interface Snapshot {
  screen: 'landing' | 'questions' | 'results';
  location: LocationState | null;
  answers: AnswerRecord[];
  questionId: string;
  aiQuestion?: QuestionNode; // AI가 만든 질문을 보여 주는 중이면 기본 질문 대신 쓴다
  aiPlans?: AiPlan[]; // AI가 정한 검색 조건 (범위를 넓혀 다시 찾을 때 그대로 쓴다)
  results: PlaceItem[];
  currentIndex: number;
  radiusExpanded: boolean;
  hasError: boolean;
  isShared?: boolean; // 공유 링크로 받은 장소를 보는 중
}

const STORAGE_KEY = `imakara_session_${getLocale()}`; // 언어마다 따로 저장 (답변 문구가 언어별)

export function loadSnapshots(): Snapshot[] {
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? (parsed as Snapshot[]) : [];
  } catch {
    return [];
  }
}

/**
 * 새로고침 복원용으로 이 탭에만 저장한다.
 * 화면에 "위치 정보는 저장하지 않는다"고 안내하므로 GPS로 찾은 기록은 저장하지 않는다.
 */
export function saveSnapshots(snapshots: Snapshot[]): void {
  try {
    if (snapshots.some((s) => s.location?.source === 'gps')) {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(snapshots));
    }
  } catch {
    // 저장 공간을 쓸 수 없으면 새로고침 복원만 포기
  }
}
