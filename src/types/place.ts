export type PlaceSource = 'hotpepper' | 'curated_spot' | 'osm_overpass' | 'google_ai_pro';

export interface PlaceReview {
  author: string;
  rating: number;
  text: string;
  relativeTime?: string;
}

export interface PlaceItem {
  id: string;
  source: PlaceSource;
  name: string;
  category: string;
  description: string; // 한 줄 추천 이유
  imageUrl: string | null;
  lat: number;
  lng: number;
  distanceMeters: number;
  walkingMinutes: number;
  budgetText: string; // 예: "無料", "1,500円〜2,000円"
  openHoursText: string;
  isClosingSoon: boolean; // 마감 60분 이내 여부
  tags: string[]; // 예: ["couple", "waterside", "night_view", "less_crowded", "bench"]
  highlights?: string[]; // 설비·특징 요약 (예: ["Wi-Fiあり", "個室あり", "飲み放題あり"])
  conditionNote?: string; // 폴백 시 부드러운 안내 (예: "電源・コンセントの有無は店舗にご確認ください")
  reviews?: PlaceReview[]; // Phase 2 Google Places 리뷰 연동용
  externalUrl?: string; // 핫페퍼 상세/예약 URL (제휴 래핑 적용)
  address?: string;
}

export interface CuratedSpot {
  id: string;
  name: string;
  area: 'yokohama' | 'tokyo';
  category: string;
  description: string;
  lat: number;
  lng: number;
  budgetText: string;
  openHoursText: string;
  closingHour?: number; // 24시간 기준 마감 시각 (예: 21, 22, 23; 24시간 개방이면 undefined)
  bestTimeSlots: Array<'morning' | 'afternoon' | 'evening' | 'night'>;
  tags: string[];
  imageUrl: string | null;
  externalUrl?: string;
  address?: string;
}

export interface StationPreset {
  id: string;
  name: string;
  area: 'kanto' | 'kansai' | 'other';
  subLabel: string;
  lat: number;
  lng: number;
}

export interface LocationState {
  lat: number;
  lng: number;
  label: string;
  source: 'gps' | 'preset';
}

export interface QuestionOption {
  id: string;
  label: string;
  subLabel?: string;
  emoji: string;
  tag: string;
  nextQuestionId: string | null;
}

export interface QuestionNode {
  id: string;
  stepGroup: 'companion' | 'main_intent' | 'detail' | 'mood' | 'budget' | 'distance' | 'chips';
  title: string;
  subtitle?: string;
  multiSelect?: boolean;
  options: QuestionOption[];
}

export interface AnswerRecord {
  questionId: string;
  optionId: string;
  tag: string;
  label: string;
  extraTags?: string[];
  extraLabels?: string[];
}

export interface RecommendRequest {
  lat: number;
  lng: number;
  selectedTags: string[];
  rangeCode: 2 | 3 | 4 | 5;
  currentHour: number;
}

export interface RecommendResponse {
  places: PlaceItem[];
  source: 'hotpepper' | 'mock_fallback';
  fallbackUsed?: boolean;
  message?: string;
}
