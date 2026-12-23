import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { aiQuestionCount, FIXED_QUESTIONS, MAX_TYPED_ANSWER, type AiPlan } from '../types/ai';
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
import { localizePlace, localizePresets, localizeQuestions } from '../utils/localize';
import { getLocale, localeHome, t } from '../utils/i18n';
import { isSamePlace } from '../utils/samePlace';
import { matchesSelectedGenre, rankCuratedSpots, rankPlaces } from '../utils/scoring';
import { getJstNow } from '../utils/openingHours';
import {
  activityQuestion,
  BASIC_INTENT,
  canUseAi,
  countAiUse,
  fetchAiPlans,
  fetchAiQuestion,
  isAiAnswer,
  mergePlaces,
  rankWithAi,
} from '../utils/aiGuide';
import { openedShareQuery } from '../utils/share';
import { trackEvent } from '../utils/track';
import { loadSnapshots, saveSnapshots, type Snapshot } from '../utils/snapshots';

export type AppScreen = 'landing' | 'questions' | 'loading' | 'results';

interface AppContextValue {
  screen: AppScreen;
  location: LocationState | null;
  answers: AnswerRecord[];
  currentQuestion: QuestionNode | null;
  isAiThinking: boolean;
  isAiFlow: boolean;
  isShared: boolean;
  exploreNearby: () => void;
  skipAi: () => void;
  answerWithText: (text: string) => void;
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
  selectedTags: string[],
  expanded: boolean
): Promise<PlaceItem[]> {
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

const tagsOf = (answers: AnswerRecord[]): string[] =>
  answers.flatMap((a) => [a.tag, ...(a.extraTags ?? [])]).filter(Boolean);

/** 첫 답(누구랑)만 남기고 기본 질문으로 이어 갈 때의 다음 질문 */
const FIRST_QUESTION = questionsData.startQuestionId;
const BASIC_NEXT_QUESTION = 'q2_intent';
const MAX_AI_CANDIDATES = 16;
const MIN_AI_CANDIDATES = 4; // 이보다 적으면 순위를 매길 만하지 않아 범위를 넓힌다

/** AI가 정한 조건마다 찾아 합친 뒤, 사용자의 답에 맞춰 AI가 순위를 매긴다 */
async function findPlacesWithAi(
  loc: LocationState,
  answers: AnswerRecord[],
  plans: AiPlan[],
  expanded: boolean
): Promise<{ places: PlaceItem[]; expanded: boolean }> {
  const found = await Promise.allSettled(plans.map((plan) => findPlaces(loc, plan.tags, expanded)));
  const lists = found.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
  if (lists.length === 0) throw new Error('No search succeeded');
  const places = mergePlaces(lists, MAX_AI_CANDIDATES);
  if (places.length < MIN_AI_CANDIDATES && !expanded) {
    const wider = await findPlacesWithAi(loc, answers, plans, true).catch(() => null);
    if (wider && wider.places.length > places.length) return wider;
  }
  return { places: await rankWithAi(places, answers), expanded };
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
    // 공유 링크를 본 뒤 같은 탭에서 첫 화면 주소를 열면 새로 시작한다
    if (snapshots.current[currentStep()]?.isShared && !openedShareQuery()) snapshots.current = [];
    return snapshots.current[currentStep()] ?? LANDING;
  });
  // 공유 링크로 처음 들어왔으면 그 장소부터 불러온다 (새로고침이면 위에서 이어진다)
  const [sharedQuery] = useState(() =>
    window.history.state?.step === undefined || !snapshots.current[currentStep()] ? openedShareQuery() : null
  );
  const [isLoading, setIsLoading] = useState(sharedQuery !== null);
  const [pendingAnswers, setPendingAnswers] = useState<AnswerRecord[] | null>(null); // AI가 다음 질문을 만드는 동안
  const requestId = useRef(0); // 검색 중 뒤로 가면 늦게 온 응답을 버리기 위한 번호
  const [isDark, setIsDark] = useState<boolean>(getInitialDarkMode);
  const [isProModalOpen, setIsProModalOpen] = useState<boolean>(false);

  const show = useCallback((next: Snapshot, mode: 'push' | 'replace') => {
    const step = currentStep() + (mode === 'push' ? 1 : 0);
    snapshots.current = [...snapshots.current.slice(0, step), next];
    saveSnapshots(snapshots.current);
    // 공유 링크에서 다음 화면으로 넘어가면 주소도 첫 화면 주소로 바꾼다
    const url = openedShareQuery() ? localeHome(getLocale()) : undefined;
    if (mode === 'push') window.history.pushState({ step }, '', url);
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
      setPendingAnswers(null);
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
        [results] = await Promise.all([
          findPlaces(loc, tagsOf(answers), expanded),
          minLoadingDelay,
        ]);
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

  const showBasicQuestions = useCallback(
    (loc: LocationState, answers: AnswerRecord[]) => {
      // 뭘 하고 싶은지 이미 골랐으면 같은 질문을 다시 하지 않는다
      const node = questionMap[BASIC_NEXT_QUESTION];
      const intent = BASIC_INTENT[answers[1]?.optionId ?? ''];
      const option = node?.options.find((o) => o.tag === intent);
      const kept = answers.slice(0, 1);
      if (node && option?.nextQuestionId)
        kept.push({ questionId: node.id, optionId: option.id, tag: option.tag, label: option.label });
      show(
        {
          ...LANDING,
          screen: 'questions',
          location: loc,
          answers: kept,
          questionId: (kept.length > 1 && option?.nextQuestionId) || BASIC_NEXT_QUESTION,
        },
        'push'
      );
    },
    [show]
  );

  const askAi = useCallback(
    async (loc: LocationState, answers: AnswerRecord[]) => {
      // 오늘 쓸 만큼 썼으면 기본 질문으로 이어 간다 (이미 시작한 질문은 끝까지 한다)
      if (answers.length === 1) {
        if (!canUseAi()) return showBasicQuestions(loc, answers);
        return show(
          {
            ...LANDING,
            screen: 'questions',
            location: loc,
            answers,
            questionId: FIRST_QUESTION,
            aiQuestion: activityQuestion(),
          },
          'push'
        );
      }
      const id = ++requestId.current;
      setPendingAnswers(answers);
      window.scrollTo(0, 0);
      try {
        const question = await fetchAiQuestion(answers);
        if (id !== requestId.current) return;
        const node: QuestionNode = {
          id: `ai_${answers.length}`,
          stepGroup: 'detail',
          title: question.title,
          options: question.options.map((option, i) => ({
            id: String(i),
            tag: '',
            nextQuestionId: null,
            ...option,
          })),
        };
        if (answers.length === FIXED_QUESTIONS) trackEvent(`ai_start_${getLocale()}`);
        show(
          {
            ...LANDING,
            screen: 'questions',
            location: loc,
            answers,
            questionId: FIRST_QUESTION,
            aiQuestion: node,
          },
          'push'
        );
      } catch {
        // 무료 한도를 넘었거나 응답이 없으면 기본 질문으로 이어 간다
        if (id !== requestId.current) return;
        trackEvent(`ai_fallback_${getLocale()}`);
        showBasicQuestions(loc, answers);
      } finally {
        if (id === requestId.current) setPendingAnswers(null);
      }
    },
    [show, showBasicQuestions]
  );

  const searchWithAi = useCallback(
    async (
      loc: LocationState,
      answers: AnswerRecord[],
      knownPlans: AiPlan[] | undefined,
      expanded: boolean,
      mode: 'push' | 'replace'
    ) => {
      const id = ++requestId.current;
      setIsLoading(true);
      window.scrollTo(0, 0);

      let plans = knownPlans;
      if (!plans) {
        try {
          plans = await fetchAiPlans(answers);
          countAiUse();
        } catch {
          if (id !== requestId.current) return;
          trackEvent(`ai_fallback_${getLocale()}`);
          setIsLoading(false);
          showBasicQuestions(loc, answers);
          return;
        }
      }

      let results: PlaceItem[] = [];
      let hasError = false;
      let radiusExpanded = expanded;
      try {
        const found = await findPlacesWithAi(loc, answers, plans, expanded);
        results = found.places;
        radiusExpanded = found.expanded;
      } catch {
        hasError = true;
      }
      if (id !== requestId.current) return;

      if (!knownPlans && !hasError) trackEvent(`ai_done_${getLocale()}`);
      setIsLoading(false);
      show(
        {
          screen: 'results',
          location: loc,
          // 카드의 '조건에 맞는 포인트'에 쓰도록 AI가 정한 조건을 마지막 답에 붙인다
          answers: answers.map((a, i) =>
            i === answers.length - 1 ? { ...a, extraTags: plans.flatMap((plan) => plan.tags) } : a
          ),
          questionId: FIRST_QUESTION,
          aiPlans: plans,
          results,
          currentIndex: 0,
          radiusExpanded,
          hasError,
        },
        mode
      );
    },
    [show, showBasicQuestions]
  );

  const skipAi = useCallback(() => {
    const answers = pendingAnswers ?? view.answers;
    if (!view.location || answers.length === 0) return;
    requestId.current += 1;
    setPendingAnswers(null);
    trackEvent(`ai_skip_${getLocale()}`);
    showBasicQuestions(view.location, answers);
  }, [pendingAnswers, view, showBasicQuestions]);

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

  useEffect(() => {
    if (!sharedQuery) return;
    const id = ++requestId.current;
    const open = (results: PlaceItem[], hasError: boolean) => {
      if (id !== requestId.current) return;
      setIsLoading(false);
      show({ ...LANDING, screen: 'results', isShared: true, results, hasError }, 'replace');
    };
    fetch(`/api/place${sharedQuery}`, { signal: AbortSignal.timeout(12_000) })
      .then(async (res) => {
        if (!res.ok && res.status !== 404) throw new Error(`API error: ${res.status}`);
        const { place } = (await res.json()) as { place?: PlaceItem };
        open(place ? [place] : [], false);
        if (place && id === requestId.current) trackEvent(`share_open_${getLocale()}`);
      })
      .catch(() => open([], true));
  }, [sharedQuery, show]);

  /** 공유받은 장소 근처에서 다른 곳을 찾는다 */
  const exploreNearby = useCallback(() => {
    const place = view.results[0];
    if (!place) return;
    trackEvent(`share_more_${getLocale()}`);
    startWithLocation({
      lat: place.lat,
      lng: place.lng,
      label: t('result.sharedArea', { name: localizePlace(place).name }),
      source: 'preset',
    });
  }, [view.results, startWithLocation]);

  /** AI 질문에 답한 뒤: 질문이 남았으면 다음 질문, 끝났으면 검색 */
  const continueAi = useCallback(
    (loc: LocationState, answers: AnswerRecord[]) => {
      if (answers.length >= FIXED_QUESTIONS + aiQuestionCount(answers[0]?.tag))
        void searchWithAi(loc, answers, undefined, false, 'push');
      else void askAi(loc, answers);
    },
    [askAi, searchWithAi]
  );

  const answerWithText = useCallback(
    (text: string) => {
      const label = text.replace(/\s+/g, ' ').trim().slice(0, MAX_TYPED_ANSWER);
      const node = view.aiQuestion;
      if (!label || !node || !view.location) return;
      trackEvent(`ai_typed_${getLocale()}`);
      continueAi(view.location, [
        ...view.answers,
        { questionId: node.id, optionId: 'typed', tag: '', label, question: node.title },
      ]);
    },
    [view, continueAi]
  );

  const selectAnswer = useCallback(
    (optionId: string) => {
      const node = view.aiQuestion ?? questionMap[view.questionId];
      const option = node?.options.find((o) => o.id === optionId);
      if (!node || !option || !view.location) return;

      const answers: AnswerRecord[] = [
        ...view.answers,
        { questionId: node.id, optionId: option.id, tag: option.tag, label: option.label, question: node.title },
      ];
      if (view.aiQuestion || node.id === FIRST_QUESTION) {
        continueAi(view.location, answers);
        return;
      }
      if (option.nextQuestionId && questionMap[option.nextQuestionId]) {
        show({ ...view, answers, questionId: option.nextQuestionId }, 'push');
      } else {
        void search(view.location, answers, view.questionId, false, 'push');
      }
    },
    [view, show, search, continueAi]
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
  const goBack = useCallback(() => {
    if (pendingAnswers) {
      // 다음 질문을 기다리던 중이면 방금 고른 답만 취소한다
      requestId.current += 1;
      setPendingAnswers(null);
    } else {
      window.history.back();
    }
  }, [pendingAnswers]);

  const restartAll = useCallback(() => {
    requestId.current += 1;
    setIsLoading(false);
    setPendingAnswers(null);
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
      if (view.answers.some(isAiAnswer)) {
        void searchWithAi(view.location, view.answers, view.aiPlans, expanded, 'replace');
      } else {
        void search(view.location, view.answers, view.questionId, expanded, 'replace');
      }
    },
    [view, search, searchWithAi]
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
        answers: pendingAnswers ?? view.answers,
        currentQuestion: view.aiQuestion ?? questionMap[view.questionId] ?? null,
        isAiThinking: pendingAnswers !== null,
        isAiFlow: pendingAnswers !== null || !!view.aiQuestion || !!view.aiPlans,
        isShared: !!view.isShared || (isLoading && sharedQuery !== null && view.screen === 'landing'),
        exploreNearby,
        skipAi,
        answerWithText,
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
