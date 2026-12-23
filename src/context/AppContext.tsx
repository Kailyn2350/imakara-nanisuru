import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import type {
  AnswerRecord,
  CuratedSpot,
  LocationState,
  PlaceItem,
  QuestionNode,
  RecommendResponse,
  StationPreset,
} from '../types/place';
import questionsData from '../data/questions.json';
import spotsData from '../data/spots.json';
import presetsData from '../data/presets.json';
import { localizePresets, localizeQuestions } from '../utils/localize';
import { getLocale, localeHome } from '../utils/i18n';
import { isSamePlace } from '../utils/samePlace';
import { matchesSelectedGenre, rankCuratedSpots, rankPlaces } from '../utils/scoring';
import { getJstNow } from '../utils/openingHours';
import { loadSnapshots, saveSnapshots, type Snapshot } from '../utils/snapshots';

export type AppScreen = 'landing' | 'questions' | 'loading' | 'results';

interface AppContextValue {
  screen: AppScreen;
  location: LocationState | null;
  answers: AnswerRecord[];
  currentQuestion: QuestionNode | null;
  results: PlaceItem[];
  currentIndex: number;
  hasError: boolean;
  radiusExpanded: boolean;
  isDark: boolean;
  isProModalOpen: boolean;
  toggleTheme: () => void;
  openProModal: () => void;
  closeProModal: () => void;
  startWithLocation: (loc: LocationState) => void;
  selectAnswer: (optionId: string) => void;
  submitMultiSelect: (optionIds: string[]) => void;
  goBack: () => void;
  restartAll: () => void;
  nextCandidate: () => void;
  previousCandidate: () => void;
  retrySearch: () => void;
  expandSearchRadius: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const questionMap = localizeQuestions(questionsData as unknown as { questions: Record<string, QuestionNode> })
  .questions as Record<string, QuestionNode>;
const curatedSpots = spotsData as CuratedSpot[];

const LANDING: Snapshot = {
  screen: 'landing',
  location: null,
  answers: [],
  questionId: questionsData.startQuestionId,
  results: [],
  currentIndex: 0,
  radiusExpanded: false,
  hasError: false,
};

function getInitialDarkMode(): boolean {
  if (typeof window === 'undefined') return false;
  const saved = window.localStorage.getItem('imakara_theme');
  if (saved === 'dark') return true;
  if (saved === 'light') return false;
  const hour = new Date().getHours();
  return hour >= 18 || hour < 6;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return (await res.json()) as T;
}

async function findPlaces(
  loc: LocationState,
  answers: AnswerRecord[],
  expanded: boolean
): Promise<PlaceItem[]> {
  const selectedTags = answers.flatMap((a) => [a.tag, ...(a.extraTags ?? [])]).filter(Boolean);
  const context = { selectedTags, now: getJstNow(), expandedRadius: expanded };

  const isHotPepperRoute =
    selectedTags.includes('food_drink') ||
    (selectedTags.includes('study_work') && !selectedTags.includes('study_free'));

  if (isHotPepperRoute) {
    const data = await postJson<RecommendResponse>('/api/recommend', {
      lat: loc.lat,
      lng: loc.lng,
      selectedTags,
      rangeCode: expanded ? 5 : 3,
    });
    if (data.source === 'error') throw new Error(data.message);
    return rankPlaces(data.places, context);
  }

  // 1) 자체 큐레이션 DB 우선, 2) 부족하면(지방 등) Wikipedia·OpenStreetMap으로 보충
  const nearby = rankCuratedSpots(curatedSpots, loc.lat, loc.lng, context);
  const curated = nearby.filter((p) => matchesSelectedGenre(p, selectedTags));
  if (curated.length >= 5 && !expanded) return curated;

  try {
    const { places = [] } = await postJson<{ places?: PlaceItem[] }>('/api/spots', {
      lat: loc.lat,
      lng: loc.lng,
      selectedTags,
      radiusMeters: expanded ? 4500 : selectedTags.includes('dist_20') ? 3000 : 2000,
    });
    const others = places.filter((p) => !curated.some((c) => isSamePlace(c, p)));
    return rankPlaces([...curated, ...others], context);
  } catch (err) {
    if (nearby.length > 0) return curated.length > 0 ? curated : nearby;
    throw err;
  }
}

function currentStep(): number {
  const step = (window.history.state as { step?: unknown } | null)?.step;
  return typeof step === 'number' ? step : 0;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // 화면 상태는 브라우저 기록 한 칸당 스냅샷 하나로 관리해, 뒤로 가기·새로고침에도 이어진다.
  const snapshots = useRef<Snapshot[]>([]);
  const [view, setView] = useState<Snapshot>(() => {
    snapshots.current = loadSnapshots();
    return snapshots.current[currentStep()] ?? LANDING;
  });
  const [isLoading, setIsLoading] = useState(false);
  const requestId = useRef(0); // 검색 중 뒤로 가면 늦게 온 응답을 버리기 위한 번호
  const [isDark, setIsDark] = useState<boolean>(getInitialDarkMode);
  const [isProModalOpen, setIsProModalOpen] = useState<boolean>(false);

  const show = useCallback((next: Snapshot, mode: 'push' | 'replace') => {
    const step = currentStep() + (mode === 'push' ? 1 : 0);
    snapshots.current = [...snapshots.current.slice(0, step), next];
    saveSnapshots(snapshots.current);
    if (mode === 'push') window.history.pushState({ step }, '');
    else window.history.replaceState({ step }, '');
    setView(next);
    if (mode === 'push') window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!snapshots.current[currentStep()]) {
      snapshots.current = [LANDING];
      window.history.replaceState({ step: 0 }, '');
    }
    const onPopState = () => {
      requestId.current += 1;
      setIsLoading(false);
      setView(snapshots.current[currentStep()] ?? LANDING);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const toggleTheme = useCallback(() => {
    const next = !isDark;
    window.localStorage.setItem('imakara_theme', next ? 'dark' : 'light');
    setIsDark(next);
  }, [isDark]);

  const openProModal = useCallback(() => setIsProModalOpen(true), []);
  const closeProModal = useCallback(() => setIsProModalOpen(false), []);

  const search = useCallback(
    async (
      loc: LocationState,
      answers: AnswerRecord[],
      questionId: string,
      expanded: boolean,
      mode: 'push' | 'replace'
    ) => {
      const id = ++requestId.current;
      setIsLoading(true);
      window.scrollTo(0, 0);

      const minLoadingDelay = new Promise((resolve) => setTimeout(resolve, 600));
      let results: PlaceItem[] = [];
      let hasError = false;
      try {
        [results] = await Promise.all([findPlaces(loc, answers, expanded), minLoadingDelay]);
      } catch {
        hasError = true;
      }
      if (id !== requestId.current) return;

      setIsLoading(false);
      show(
        {
          screen: 'results',
          location: loc,
          answers,
          questionId,
          results,
          currentIndex: 0,
          radiusExpanded: expanded,
          hasError,
        },
        mode
      );
    },
    [show]
  );

  const startWithLocation = useCallback(
    (loc: LocationState) => show({ ...LANDING, screen: 'questions', location: loc }, 'push'),
    [show]
  );

  // 지역 안내 페이지의 버튼(/?area=shibuya)으로 들어오면 그 지역의 질문부터 시작한다
  useEffect(() => {
    const area = new URLSearchParams(window.location.search).get('area');
    if (!area) return;
    window.history.replaceState(window.history.state, '', localeHome(getLocale()));
    const preset = localizePresets(presetsData as StationPreset[]).find((p) => p.id === area);
    if (preset) {
      startWithLocation({
        lat: preset.lat,
        lng: preset.lng,
        label: preset.name,
        source: 'preset',
      });
    }
  }, [startWithLocation]);

  const selectAnswer = useCallback(
    (optionId: string) => {
      const node = questionMap[view.questionId];
      const option = node?.options.find((o) => o.id === optionId);
      if (!node || !option || !view.location) return;

      const answers: AnswerRecord[] = [
        ...view.answers,
        { questionId: node.id, optionId: option.id, tag: option.tag, label: option.label },
      ];
      if (option.nextQuestionId && questionMap[option.nextQuestionId]) {
        show({ ...view, answers, questionId: option.nextQuestionId }, 'push');
      } else {
        void search(view.location, answers, view.questionId, false, 'push');
      }
    },
    [view, show, search]
  );

  const submitMultiSelect = useCallback(
    (optionIds: string[]) => {
      const node = questionMap[view.questionId];
      if (!node || !view.location) return;

      const [first, ...rest] = node.options.filter((o) => optionIds.includes(o.id));
      const answers: AnswerRecord[] = first
        ? [
            ...view.answers,
            {
              questionId: node.id,
              optionId: first.id,
              tag: first.tag,
              label: first.label,
              extraTags: rest.map((o) => o.tag),
              extraLabels: rest.map((o) => o.label),
            },
          ]
        : view.answers;
      void search(view.location, answers, view.questionId, false, 'push');
    },
    [view, search]
  );

  // 화면 안의 뒤로 버튼도 브라우저 뒤로 가기와 똑같이 동작한다
  const goBack = useCallback(() => window.history.back(), []);

  const restartAll = useCallback(() => {
    requestId.current += 1;
    setIsLoading(false);
    if (view.screen !== 'landing') show(LANDING, 'push');
  }, [view.screen, show]);

  const moveCandidate = useCallback(
    (delta: number) => {
      const currentIndex = Math.max(0, Math.min(view.results.length, view.currentIndex + delta));
      show({ ...view, currentIndex }, 'replace');
      window.scrollTo(0, 0);
    },
    [view, show]
  );
  const nextCandidate = useCallback(() => moveCandidate(1), [moveCandidate]);
  const previousCandidate = useCallback(() => moveCandidate(-1), [moveCandidate]);

  const searchAgain = useCallback(
    (expanded: boolean) => {
      if (!view.location) return;
      void search(view.location, view.answers, view.questionId, expanded, 'replace');
    },
    [view, search]
  );
  const retrySearch = useCallback(
    () => searchAgain(view.radiusExpanded),
    [searchAgain, view.radiusExpanded]
  );
  const expandSearchRadius = useCallback(() => searchAgain(true), [searchAgain]);

  return (
    <AppContext.Provider
      value={{
        screen: isLoading ? 'loading' : view.screen,
        location: view.location,
        answers: view.answers,
        currentQuestion: questionMap[view.questionId] ?? null,
        results: view.results,
        currentIndex: view.currentIndex,
        hasError: view.hasError,
        radiusExpanded: view.radiusExpanded,
        isDark,
        isProModalOpen,
        toggleTheme,
        openProModal,
        closeProModal,
        startWithLocation,
        selectAnswer,
        submitMultiSelect,
        goBack,
        restartAll,
        nextCandidate,
        previousCandidate,
        retrySearch,
        expandSearchRadius,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within AppProvider');
  }
  return ctx;
}
