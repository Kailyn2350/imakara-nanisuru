import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type {
  AnswerRecord,
  CuratedSpot,
  LocationState,
  PlaceItem,
  QuestionNode,
  RecommendResponse,
} from '../types/place';
import questionsData from '../data/questions.json';
import spotsData from '../data/spots.json';
import { rankCuratedSpots, rankPlaces } from '../utils/scoring';

export type AppScreen = 'landing' | 'questions' | 'loading' | 'results';

interface AppContextValue {
  screen: AppScreen;
  location: LocationState | null;
  answers: AnswerRecord[];
  currentQuestion: QuestionNode | null;
  results: PlaceItem[];
  currentIndex: number;
  isMockData: boolean;
  radiusExpanded: boolean;
  isDark: boolean;
  isProModalOpen: boolean;
  toggleTheme: () => void;
  openProModal: () => void;
  closeProModal: () => void;
  startWithLocation: (loc: LocationState) => void;
  selectAnswer: (optionId: string) => void;
  submitMultiSelect: (optionIds: string[]) => void;
  goBackQuestion: () => void;
  tweakLastCondition: () => void;
  restartAll: () => void;
  nextCandidate: () => void;
  expandSearchRadius: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const questionMap = questionsData.questions as Record<string, QuestionNode>;
const curatedSpots = spotsData as CuratedSpot[];

function getInitialDarkMode(): boolean {
  if (typeof window === 'undefined') return false;
  const saved = window.localStorage.getItem('imakara_theme');
  if (saved === 'dark') return true;
  if (saved === 'light') return false;
  const hour = new Date().getHours();
  return hour >= 18 || hour < 6;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [screen, setScreen] = useState<AppScreen>('landing');
  const [location, setLocation] = useState<LocationState | null>(null);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [currentQuestionId, setCurrentQuestionId] = useState<string>(questionsData.startQuestionId);
  const [results, setResults] = useState<PlaceItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isMockData, setIsMockData] = useState<boolean>(false);
  const [radiusExpanded, setRadiusExpanded] = useState<boolean>(false);
  const [isDark, setIsDark] = useState<boolean>(getInitialDarkMode);
  const [isProModalOpen, setIsProModalOpen] = useState<boolean>(false);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  const toggleTheme = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      window.localStorage.setItem('imakara_theme', next ? 'dark' : 'light');
      return next;
    });
  }, []);

  const openProModal = useCallback(() => setIsProModalOpen(true), []);
  const closeProModal = useCallback(() => setIsProModalOpen(false), []);

  const fetchRecommendations = useCallback(
    async (loc: LocationState, finalAnswers: AnswerRecord[], expanded = false) => {
      setScreen('loading');
      setRadiusExpanded(expanded);
      setCurrentIndex(0);

      const selectedTags = finalAnswers.flatMap((a) =>
        a.extraTags ? [a.tag, ...a.extraTags].filter(Boolean) : [a.tag].filter(Boolean)
      );
      const now = new Date();
      const currentHour = now.getHours();
      const currentMinute = now.getMinutes();

      const minLoadingDelay = new Promise((resolve) => setTimeout(resolve, 750));

      const isHotPepperRoute =
        selectedTags.includes('food_drink') ||
        (selectedTags.includes('study_work') && !selectedTags.includes('study_free'));

      try {
        if (isHotPepperRoute) {
          const rangeCode: 2 | 3 | 4 | 5 = expanded ? 5 : 3;
          const fetchPromise = fetch('/api/recommend', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              lat: loc.lat,
              lng: loc.lng,
              selectedTags,
              rangeCode,
              currentHour,
            }),
          }).then(async (res) => {
            if (!res.ok) throw new Error(`API error: ${res.status}`);
            return (await res.json()) as RecommendResponse;
          });

          const [data] = await Promise.all([fetchPromise, minLoadingDelay]);
          const ranked = rankPlaces(data.places, {
            selectedTags,
            currentHour,
            currentMinute,
            expandedRadius: expanded,
          });
          setResults(ranked);
          setIsMockData(data.source === 'mock_fallback');
        } else {
          // 1) 자체 큐레이션 DB에서 현재 위치 반경 내 스팟 조회
          const localCurated = rankCuratedSpots(curatedSpots, loc.lat, loc.lng, {
            selectedTags,
            currentHour,
            currentMinute,
            expandedRadius: expanded,
          });

          // 2) 주변 큐레이션 스팟이 5건 미만이면(오사카·후쿠오카·삿포로·지방 등) OpenStreetMap 무료 API 자동 호출
          if (localCurated.length < 5 || expanded) {
            const radiusMeters = expanded ? 4500 : selectedTags.includes('dist_20') ? 3000 : 2000;
            const overpassPromise = fetch('/api/spots', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                lat: loc.lat,
                lng: loc.lng,
                selectedTags,
                radiusMeters,
              }),
            })
              .then(async (res) => {
                if (!res.ok) return [] as PlaceItem[];
                const json = (await res.json()) as { places?: PlaceItem[] };
                return json.places ?? [];
              })
              .catch(() => [] as PlaceItem[]);

            const [osmPlaces] = await Promise.all([overpassPromise, minLoadingDelay]);
            const seenNames = new Set(localCurated.map((p) => p.name));
            const merged = [
              ...localCurated,
              ...osmPlaces.filter((p) => !seenNames.has(p.name)),
            ];

            const ranked = rankPlaces(merged, {
              selectedTags,
              currentHour,
              currentMinute,
              expandedRadius: expanded,
            });
            setResults(ranked);
            setIsMockData(false);
          } else {
            await minLoadingDelay;
            setResults(localCurated);
            setIsMockData(false);
          }
        }
      } catch {
        // API 네트워크 오류 시에도 curated spots로 안전하게 폴백
        await minLoadingDelay;
        const fallbackRanked = rankCuratedSpots(curatedSpots, loc.lat, loc.lng, {
          selectedTags,
          currentHour,
          currentMinute,
          expandedRadius: true,
        });
        setResults(fallbackRanked);
        setIsMockData(true);
      }

      setScreen('results');
    },
    []
  );

  const startWithLocation = useCallback((loc: LocationState) => {
    setLocation(loc);
    setAnswers([]);
    setCurrentQuestionId(questionsData.startQuestionId);
    setResults([]);
    setCurrentIndex(0);
    setRadiusExpanded(false);
    setScreen('questions');
  }, []);

  const selectAnswer = useCallback(
    (optionId: string) => {
      const node = questionMap[currentQuestionId];
      if (!node || !location) return;
      const option = node.options.find((o) => o.id === optionId);
      if (!option) return;

      const nextAnswers: AnswerRecord[] = [
        ...answers,
        {
          questionId: node.id,
          optionId: option.id,
          tag: option.tag,
          label: option.label,
        },
      ];
      setAnswers(nextAnswers);

      if (option.nextQuestionId && questionMap[option.nextQuestionId]) {
        setCurrentQuestionId(option.nextQuestionId);
      } else {
        void fetchRecommendations(location, nextAnswers, false);
      }
    },
    [answers, currentQuestionId, location, fetchRecommendations]
  );

  const submitMultiSelect = useCallback(
    (optionIds: string[]) => {
      const node = questionMap[currentQuestionId];
      if (!node || !location) return;

      const selectedOpts = node.options.filter((o) => optionIds.includes(o.id));
      const tags = selectedOpts.map((o) => o.tag);
      const labels = selectedOpts.map((o) => o.label);

      const nextAnswers: AnswerRecord[] =
        selectedOpts.length > 0
          ? [
              ...answers,
              {
                questionId: node.id,
                optionId: selectedOpts[0].id,
                tag: tags[0],
                label: labels[0],
                extraTags: tags.slice(1),
                extraLabels: labels.slice(1),
              },
            ]
          : [...answers];

      setAnswers(nextAnswers);
      void fetchRecommendations(location, nextAnswers, false);
    },
    [answers, currentQuestionId, location, fetchRecommendations]
  );

  const goBackQuestion = useCallback(() => {
    if (answers.length === 0) {
      setScreen('landing');
      return;
    }
    const previous = answers[answers.length - 1];
    setAnswers((prev) => prev.slice(0, -1));
    setCurrentQuestionId(previous.questionId);
  }, [answers]);

  const tweakLastCondition = useCallback(() => {
    if (answers.length === 0) {
      setScreen('questions');
      setCurrentQuestionId(questionsData.startQuestionId);
      return;
    }
    const last = answers[answers.length - 1];
    setAnswers((prev) => prev.slice(0, -1));
    setCurrentQuestionId(last.questionId);
    setScreen('questions');
  }, [answers]);

  const restartAll = useCallback(() => {
    setAnswers([]);
    setCurrentQuestionId(questionsData.startQuestionId);
    setResults([]);
    setCurrentIndex(0);
    setRadiusExpanded(false);
    setScreen('landing');
  }, []);

  const nextCandidate = useCallback(() => {
    setCurrentIndex((prev) => prev + 1);
  }, []);

  const expandSearchRadius = useCallback(async () => {
    if (!location) return;
    await fetchRecommendations(location, answers, true);
  }, [location, answers, fetchRecommendations]);

  const currentQuestion = questionMap[currentQuestionId] ?? null;

  return (
    <AppContext.Provider
      value={{
        screen,
        location,
        answers,
        currentQuestion,
        results,
        currentIndex,
        isMockData,
        radiusExpanded,
        isDark,
        isProModalOpen,
        toggleTheme,
        openProModal,
        closeProModal,
        startWithLocation,
        selectAnswer,
        submitMultiSelect,
        goBackQuestion,
        tweakLastCondition,
        restartAll,
        nextCandidate,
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
