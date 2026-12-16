import type { CuratedSpot, PlaceItem } from '../types/place';
import { calculateDistanceMeters, estimateWalkingMinutes } from './location';

const CORE_DETAIL_TAGS = new Set([
  'cafe',
  'bar',
  'izakaya',
  'meal',
  'waterside',
  'park_bench',
  'night_view',
  'stroll',
  'game',
  'culture',
  'browse',
]);

const FINE_GRAINED_TAGS = new Set([
  'cafe_coffee',
  'cafe_sweets',
  'cafe_night',
  'cafe_work',
  'bar_cocktail',
  'bar_wine',
  'bar_beer',
  'bar_second_stop',
  'nomihodai',
  'izakaya_beer',
  'izakaya_sake',
  'izakaya_light',
  'cuisine_japanese',
  'cuisine_korean_yakiniku',
  'cuisine_italian',
  'cuisine_chinese_ramen',
  'tabehodai',
  'night_indoor_deck',
  'night_outdoor_bench',
  'night_free_view',
  'night_classic',
  'park_water_bench',
  'park_lawn',
  'park_rooftop',
  'stroll_retro',
  'stroll_trendy',
  'stroll_classic',
  'game_active',
  'game_arcade',
  'game_karaoke',
  'game_board',
  'culture_movie',
  'culture_art',
  'culture_aquarium',
  'browse_books',
  'browse_mall',
  'browse_terrace',
]);

export interface ScoringContext {
  selectedTags: string[];
  currentHour: number;
  currentMinute?: number;
  expandedRadius?: boolean;
}

export function isSpotClosingSoon(
  closingHour: number | undefined,
  currentHour: number,
  currentMinute = 0
): boolean {
  if (closingHour === undefined) return false;
  const nowMinutes = currentHour * 60 + currentMinute;
  const closeMinutes = closingHour * 60;
  const diff = closeMinutes - nowMinutes;
  return diff > 0 && diff <= 60;
}

export function scorePlace(place: PlaceItem, context: ScoringContext): number {
  const { selectedTags, currentHour } = context;
  let score = 0;

  const placeTagSet = new Set(place.tags);

  // 1. 태그 일치 가산점 (+3점, 핵심 장르 Q3 +5점, 초세부 취향 Q4 +6점)
  for (const tag of selectedTags) {
    if (placeTagSet.has(tag)) {
      if (FINE_GRAINED_TAGS.has(tag)) score += 6;
      else if (CORE_DETAIL_TAGS.has(tag)) score += 5;
      else score += 3;
    }
  }

  // 2. '사람 적은 곳(less_crowded / quiet / hidden)' 프록시 보정
  const wantsQuiet =
    selectedTags.includes('less_crowded') ||
    selectedTags.includes('quiet') ||
    selectedTags.includes('hidden');

  if (wantsQuiet) {
    if (
      placeTagSet.has('private_room') ||
      placeTagSet.has('hidden') ||
      placeTagSet.has('less_crowded') ||
      /隠れ家|静か|落ち着いた/.test(place.description)
    ) {
      score += 4;
    }
    // 역 바로 앞 번화가 회피 (도보 7~15분)
    if (place.walkingMinutes >= 7 && place.walkingMinutes <= 15) {
      score += 2;
    }
  }

  // 3. 시간대 보정 (18시 이후 야경·심야 가산점)
  if (currentHour >= 18 || currentHour < 4) {
    if (placeTagSet.has('night_view') || placeTagSet.has('midnight')) {
      score += 3;
    }
  }

  // 4. 거리 페널티 (선택한 이동 거리 기준 초과 시 500m당 -1점)
  const preferredMaxMeters = selectedTags.includes('dist_10')
    ? 800
    : selectedTags.includes('dist_20')
      ? 1600
      : 1200;

  if (place.distanceMeters > preferredMaxMeters) {
    const excess = place.distanceMeters - preferredMaxMeters;
    score -= Math.floor(excess / 500);
  }

  // 5. 마감 임박 페널티 (-5점)
  if (place.isClosingSoon) {
    score -= 5;
  }

  // 6. 다양성 미세 랜덤성 (0 ~ 0.5)
  score += Math.random() * 0.5;

  return score;
}

export function rankCuratedSpots(
  spots: CuratedSpot[],
  originLat: number,
  originLng: number,
  context: ScoringContext
): PlaceItem[] {
  const { selectedTags, currentHour, currentMinute = 0, expandedRadius = false } = context;

  const baseRadius = expandedRadius
    ? 5000
    : selectedTags.includes('dist_20')
      ? 3000
      : 2000;

  const toPlaceItem = (spot: CuratedSpot): PlaceItem => {
    const distanceMeters = calculateDistanceMeters(originLat, originLng, spot.lat, spot.lng);
    const walkingMinutes = estimateWalkingMinutes(distanceMeters);
    return {
      id: spot.id,
      source: 'curated_spot',
      name: spot.name,
      category: spot.category,
      description: spot.description,
      imageUrl: spot.imageUrl,
      lat: spot.lat,
      lng: spot.lng,
      distanceMeters,
      walkingMinutes,
      budgetText: spot.budgetText,
      openHoursText: spot.openHoursText,
      isClosingSoon: isSpotClosingSoon(spot.closingHour, currentHour, currentMinute),
      tags: spot.tags,
      externalUrl: spot.externalUrl,
      address: spot.address,
    };
  };

  const allItems = spots.map(toPlaceItem);

  // 1차 반경 추출 (부족할 경우 3km -> 5km 순으로 확장, 5km 밖 타 지역 스팟은 제외하여 전국 Overpass API로 넘김)
  let candidates = allItems.filter((item) => item.distanceMeters <= baseRadius);
  if (candidates.length < 3 && baseRadius < 3000) {
    candidates = allItems.filter((item) => item.distanceMeters <= 3000);
  }
  if (candidates.length < 3) {
    candidates = allItems.filter((item) => item.distanceMeters <= 5000);
  }
  if (candidates.length === 0) {
    return [];
  }

  // 2차 점수 계산 및 내림차순 정렬
  const scored = candidates.map((item) => ({
    item,
    score: scorePlace(item, context),
  }));

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, 20).map((entry) => entry.item);
}

export function rankPlaces(places: PlaceItem[], context: ScoringContext): PlaceItem[] {
  const scored = places.map((item) => ({
    item,
    score: scorePlace(item, context),
  }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 20).map((entry) => entry.item);
}
