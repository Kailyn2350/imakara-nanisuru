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
  nameEn?: string; // 지도 데이터의 영어 이름 (있을 때만)
  nameKo?: string; // 지도 데이터의 한국어 이름 (있을 때만)
  category: string;
  description: string; // 한 줄 추천 이유
  imageUrl: string | null;
  imageCredit?: string; // 예: "Akonnchiroll / CC BY-SA 4.0"
  imageCreditUrl?: string; // 작가·라이선스를 볼 수 있는 Wikimedia Commons 파일 페이지
  lat: number;
  lng: number;
  distanceMeters: number;
  walkingMinutes: number;
  budgetText: string; // 예: "無料", "1,500円〜2,000円"
  openHoursText: string;
  tags: string[]; // 예: ["couple", "waterside", "night_view", "less_crowded", "bench"]
  highlights?: string[]; // 설비·특징 요약 (예: ["Wi-Fiあり", "個室あり", "飲み放題あり"])
  conditionNote?: string; // 폴백 시 부드러운 안내 (예: "電源・コンセントの有無は店舗にご確認ください")
  reviews?: PlaceReview[]; // Phase 2 Google Places 리뷰 연동용
  externalUrl?: string; // 핫페퍼 상세/예약 URL (제휴 래핑 적용)
  address?: string;
  shared?: boolean; // 공유 링크로 받은 장소 (거리는 알 수 없다)
  aiRank?: number; // AI가 매긴 순위 (1부터)
  aiMatch?: string; // AI가 이 장소를 고를 때 맞춘 사용자의 답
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
  bestTimeSlots: Array<'morning' | 'afternoon' | 'evening' | 'night'>;
  tags: string[];
  imageUrl: string | null;
  imageCredit?: string; // 예: "Akonnchiroll / CC BY-SA 4.0"
  imageCreditUrl?: string; // 작가·라이선스를 볼 수 있는 Wikimedia Commons 파일 페이지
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
  question?: string; // AI에 앞의 대화를 알려 줄 때 쓰는 질문 문구
  extraTags?: string[];
  extraLabels?: string[];
}

export interface RecommendRequest {
  lat: number;
  lng: number;
  selectedTags: string[];
  rangeCode: 2 | 3 | 4 | 5;
}

export interface RecommendResponse {
  places: PlaceItem[];
  source: 'hotpepper' | 'error';
  fallbackUsed?: boolean;
  message?: string;
}
