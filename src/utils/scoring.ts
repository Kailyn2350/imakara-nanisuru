import { brandOf, DISHES } from './chainBrands';
import type { CuratedSpot, PlaceItem } from '../types/place';
import { calculateDistanceMeters, estimateWalkingMinutes } from './location';
import { isKnownChain } from './chains';
import { canVisitNow, getOpenStatus, type JstNow } from './openingHours';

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
  'relax',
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
  'burger',
  'curry',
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
  'relax_spa',
  'relax_sento',
]);

export interface ScoringContext {
  selectedTags: string[];
  now: JstNow;
  expandedRadius?: boolean;
}

const MAIN_INTENT_TAGS = ['food_drink', 'study_work', 'walk_view', 'indoor_play'];

// 핫페퍼에서 "カフェ"로 등록돼 있지만 카페를 고른 사람이 기대하지 않는 업종
const OFF_GENRE_CAFE =
  /シーシャ|水たばこ|shisha|hookah|ネットカフェ|メディアカフェ|ネカフェ|漫喫|インターネット|サイバーカフェ|[マま]ん?ガ喫茶|漫画喫茶|DiCE|バグース/i;

export function scorePlace(place: PlaceItem, context: ScoringContext): number {
  const { selectedTags, now } = context;
  const currentHour = Math.floor(now.minutes / 60);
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

  // 5. 영업 상태 보정: 확인 불가(-4), 마감 60분 이내(-5)
  const status = getOpenStatus(place.openHoursText, now);
  if (status.state === 'unknown') score -= 4;
  if (status.minutesLeft !== undefined && status.minutesLeft <= 60) score -= 5;

  // 고른 핵심 장르와 다르거나, 조건을 완화해 찾은 후보는 뒤로
  const coreTag = selectedTags.find((tag) => CORE_DETAIL_TAGS.has(tag));
  if (coreTag && !placeTagSet.has(coreTag)) score -= 6;
  if (place.conditionNote) score -= 6;
  if (selectedTags.includes('cafe') && OFF_GENRE_CAFE.test(`${place.name} ${place.description}`)) {
    score -= 12;
  }

  // 체인점·동네 가게 취향 (AI 질문에서만 나온다)
  if (selectedTags.includes('chain') && isKnownChain(place.name)) score += 8;
  if (selectedTags.includes('local_shop') && isKnownChain(place.name)) score -= 12;

  // 요리를 콕 집었으면 그 요리 전문점을 앞에 둔다
  const dish = DISHES.find(({ tag }) => selectedTags.includes(tag));
  if (dish?.category.test(`${place.name} ${brandOf(place.name)?.kind.category}`)) score += 12;

  // 직접 적은 가게가 있으면 맨 앞에 둔다
  if (selectedTags.some((tag) => tag.startsWith('brand_') && placeTagSet.has(tag))) score += 30;

  // 6. 다양성 미세 랜덤성 (0 ~ 0.5)
  score += Math.random() * 0.5;

  return score;
}

/** 고른 장르(게임·전시·쇼핑·공원 등)에 실제로 맞는 곳만 남긴다. 억지로 채우지 않는다. */
export function matchesSelectedGenre(place: PlaceItem, selectedTags: string[]): boolean {
  const genre = selectedTags.find((tag) => CORE_DETAIL_TAGS.has(tag));
  return !genre || place.tags.includes(genre);
}

/** 지금 갈 수 있고, 고른 목적(먹기·산책·실내 등)에 맞는 곳만 후보로 남긴다. */
export function isEligible(place: PlaceItem, context: ScoringContext): boolean {
  const intent = MAIN_INTENT_TAGS.find((tag) => context.selectedTags.includes(tag));
  // 공부 카페는 핫페퍼에서 food_drink로 내려온다
  const matchesIntent =
    !intent ||
    place.tags.includes(intent) ||
    (intent === 'study_work' && place.source === 'hotpepper');
  // 영업시간을 모르는 상업시설·전시관은 늦은 시간에 권하지 않는다 (게임센터·노래방·영화관은 밤에도 연다)
  const hour = Math.floor(context.now.minutes / 60);
  const daytimeOnly =
    place.source === 'osm_overpass' &&
    ['browse', 'culture_art', 'culture_aquarium', 'study_free'].some((tag) => place.tags.includes(tag));
  const status = getOpenStatus(place.openHoursText, context.now);
  if (daytimeOnly && status.state === 'unknown' && (hour < 10 || hour >= 19)) return false;

  return (
    matchesIntent &&
    canVisitNow(status, place.walkingMinutes)
  );
}

export function rankCuratedSpots(
  spots: CuratedSpot[],
  originLat: number,
  originLng: number,
  context: ScoringContext
): PlaceItem[] {
  const { selectedTags, expandedRadius = false } = context;

  const baseRadius = expandedRadius ? 5000 : selectedTags.includes('dist_20') ? 3000 : 2000;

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
      imageCredit: spot.imageCredit,
      imageCreditUrl: spot.imageCreditUrl,
      lat: spot.lat,
      lng: spot.lng,
      distanceMeters,
      walkingMinutes,
      budgetText: spot.budgetText,
      openHoursText: spot.openHoursText,
      tags: spot.tags,
      externalUrl: spot.externalUrl,
      address: spot.address,
    };
  };

  const allItems = spots.map(toPlaceItem).filter((item) => isEligible(item, context));

  // 1차 반경 추출 (부족하면 3km까지만 넓히고, 그래도 모자라면 /api/spots가 근처 장소로 채운다)
  let candidates = allItems.filter((item) => item.distanceMeters <= baseRadius);
  if (candidates.length < 3 && baseRadius < 3000) {
    candidates = allItems.filter((item) => item.distanceMeters <= 3000);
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
  const scored = places
    .filter((item) => isEligible(item, context))
    .map((item) => ({
      item,
      score: scorePlace(item, context),
    }));
  scored.sort((a, b) => b.score - a.score);
  return mixChains(
    scored.map((entry) => entry.item),
    context.selectedTags
  ).slice(0, 20);
}

/** 지도에서 찾은 체인점은 3번째부터 네 곳에 한 곳씩 섞는다. 체인점이나 햄버거·카레를 골랐으면 점수 순서 그대로 */
function mixChains(ranked: PlaceItem[], selectedTags: string[]): PlaceItem[] {
  if (['chain', 'burger', 'curry'].some((tag) => selectedTags.includes(tag))) return ranked;
  const isChain = (place: PlaceItem) => place.id.startsWith('chain_');
  const chains = ranked.filter(isChain);
  const mixed = ranked.filter((place) => !isChain(place));
  chains.forEach((place, i) => mixed.splice(2 + i * 4, 0, place));
  return mixed;
}
