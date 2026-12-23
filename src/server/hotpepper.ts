import type { PlaceItem, RecommendRequest, RecommendResponse } from '../types/place';
import { calculateDistanceMeters, estimateWalkingMinutes } from '../utils/location';
import { findChains } from './chainShops';
import { brandOf, DISHES } from '../utils/chainBrands';
import { canVisitNow, getJstNow, getOpenStatus } from '../utils/openingHours';

/** Cloudflare Worker / Vercel / 로컬 개발 서버가 공유하는 핫페퍼 추천 로직 */
const HOTPEPPER_ENDPOINT = 'https://webservice.recruit.co.jp/hotpepper/gourmet/v1/';
const MIN_RESULTS = 3;
const NEXT_BUDGET: Record<string, string> = { budget_1500: 'budget_3000', budget_3000: 'budget_5000' };

export interface RecommendEnv {
  HOTPEPPER_API_KEY?: string;
  AFFILIATE_BASE_URL?: string;
}

export interface HotPepperShop {
  id: string;
  name: string;
  address?: string;
  lat: number | string;
  lng: number | string;
  genre?: { name?: string; catch?: string };
  budget?: { code?: string; name?: string; average?: string };
  catch?: string;
  open?: string;
  private_room?: string;
  midnight?: string;
  free_drink?: string;
  free_food?: string;
  wifi?: string;
  card?: string;
  non_smoking?: string;
  photo?: {
    pc?: { l?: string; m?: string };
    mobile?: { l?: string };
  };
  urls?: { pc?: string };
}

interface HotPepperApiResponse {
  results?: { shop?: HotPepperShop[]; error?: Array<{ message?: string }> };
}

// 핫페퍼 디너 예산 코드별 상한(엔). API의 budget 파라미터는 2개까지만 받으므로 직접 거른다.
const BUDGET_MAX_YEN: Record<string, number> = {
  B009: 500,
  B010: 1000,
  B011: 1500,
  B001: 2000,
  B002: 3000,
  B003: 4000,
  B008: 5000,
};

function wrapAffiliateUrl(rawUrl?: string, affiliateBaseUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  const base = affiliateBaseUrl?.trim();
  if (!base) return rawUrl;
  const separator = base.includes('?') ? (base.endsWith('=') ? '' : '&url=') : '?url=';
  return `${base}${separator}${encodeURIComponent(rawUrl)}`;
}

// "なし ：コース利用あり" 같은 비고에 속지 않도록 반드시 앞부분으로 판정한다.
const isAvailable = (value?: string): boolean => Boolean(value?.trim().startsWith('あり'));

export function normalizeHotPepperShop(
  shop: HotPepperShop,
  originLat: number,
  originLng: number,
  affiliateBaseUrl?: string
): PlaceItem {
  const lat = Number(shop.lat);
  const lng = Number(shop.lng);
  const distanceMeters = calculateDistanceMeters(originLat, originLng, lat, lng);
  const genreName = shop.genre?.name ?? '';
  const catchText =
    [shop.catch, shop.genre?.catch].find((c) => c && c.trim().length > 1) ??
    '気軽に立ち寄れる周辺のお店です。';
  const genreText = `${genreName} ${catchText}`;
  const hasPrivateRoom = isAvailable(shop.private_room);
  const hasFreeDrink = isAvailable(shop.free_drink);
  const hasFreeFood = isAvailable(shop.free_food);
  const hasWifi = isAvailable(shop.wifi);
  const cardOk = shop.card?.trim() === '利用可';
  const nonSmoking = shop.non_smoking?.trim();

  const tags: string[] = ['food_drink'];
  if (/カフェ|スイーツ/.test(genreName)) tags.push('cafe');
  if (/バー|バル/.test(genreName)) tags.push('bar');
  if (/居酒屋/.test(genreName)) tags.push('izakaya');
  if (tags.length === 1) tags.push('meal');
  if (hasPrivateRoom) tags.push('private_room', 'quiet', 'hidden');
  if (/隠れ家|静か|落ち着いた/.test(catchText)) tags.push('quiet', 'less_crowded');
  if (shop.midnight?.trim() === '営業している') tags.push('midnight');
  if (hasFreeDrink) tags.push('nomihodai');
  if (hasFreeFood) tags.push('tabehodai');
  if (/韓国|焼肉|ホルモン|サムギョプサル/.test(genreText)) tags.push('cuisine_korean_yakiniku');
  if (/中華|ラーメン|餃子/.test(genreText)) tags.push('cuisine_chinese_ramen');
  if (/イタリアン|フレンチ|ビストロ|洋食/.test(genreText)) tags.push('cuisine_italian');
  if (/和食|寿司|海鮮|天ぷら/.test(genreText)) tags.push('cuisine_japanese');
  if (hasWifi) tags.push('wifi');
  if (cardOk) tags.push('card_ok');
  if (nonSmoking === '禁煙席なし' || nonSmoking === '一部禁煙') tags.push('smoking_ok');
  const budgetMax = BUDGET_MAX_YEN[shop.budget?.code ?? ''];
  if (budgetMax !== undefined) {
    for (const limit of [1500, 3000, 5000]) {
      if (budgetMax <= limit) tags.push(`budget_${limit}`);
    }
  }

  const highlights: string[] = [];
  if (hasWifi) highlights.push('Wi-Fiあり');
  if (hasPrivateRoom) highlights.push('個室あり');
  if (hasFreeDrink) highlights.push('飲み放題あり');
  if (hasFreeFood) highlights.push('食べ放題あり');
  if (cardOk) highlights.push('カード可');
  if (nonSmoking === '全面禁煙' || nonSmoking === '一部禁煙') highlights.push(nonSmoking);

  return {
    id: `hp_${shop.id}`,
    source: 'hotpepper',
    name: shop.name,
    category: genreName || 'グルメ・飲食店',
    description: catchText,
    imageUrl: shop.photo?.pc?.l || shop.photo?.mobile?.l || shop.photo?.pc?.m || null,
    lat,
    lng,
    distanceMeters,
    walkingMinutes: estimateWalkingMinutes(distanceMeters),
    budgetText: shop.budget?.average || shop.budget?.name || '予算情報なし',
    openHoursText: shop.open || '営業時間はお店にご確認ください',
    tags: Array.from(new Set(tags)),
    highlights: highlights.length > 0 ? highlights : undefined,
    externalUrl: wrapAffiliateUrl(shop.urls?.pc, affiliateBaseUrl),
    address: shop.address,
  };
}

function getKeyword(tags: Set<string>): string | undefined {
  if (tags.has('outlet')) return '電源';
  const dish = DISHES.find(({ tag }) => tags.has(tag));
  if (dish) return dish.keyword;
  if (tags.has('burger')) return 'ハンバーガー';
  if (tags.has('curry')) return 'カレー';
  if (tags.has('cafe_sweets')) return 'スイーツ';
  if (tags.has('cafe_night')) return '夜カフェ';
  if (tags.has('bar_beer')) return 'ビール';
  if (tags.has('bar_wine')) return 'ワイン';
  if (tags.has('bar_second_stop') || tags.has('izakaya_light')) return '2軒目';
  if (tags.has('izakaya_beer')) return '焼き鳥';
  if (tags.has('izakaya_sake')) return '日本酒';
  return undefined;
}

export function buildHotPepperParams(
  req: RecommendRequest,
  apiKey: string,
  nowMinutes: number,
  options: { includeKeyword: boolean; includePrivateRoom: boolean }
): URLSearchParams {
  const tags = new Set(req.selectedTags);
  const params = new URLSearchParams({
    key: apiKey,
    lat: String(req.lat),
    lng: String(req.lng),
    range: String(req.rangeCode || 3),
    count: '100', // 영업 중이 아닌 가게를 걸러낼 여유분까지 확보
    format: 'json',
  });

  if (tags.has('study_work')) params.set('genre', 'G014');
  else if (tags.has('cuisine_japanese')) params.set('genre', 'G004');
  else if (tags.has('yakiniku_only')) params.set('genre', 'G008');
  else if (tags.has('cuisine_korean_yakiniku')) params.set('genre', 'G008,G017');
  else if (tags.has('cuisine_italian')) params.set('genre', 'G006');
  else if (tags.has('cuisine_chinese_ramen')) params.set('genre', 'G007,G013');
  else if (tags.has('cafe')) params.set('genre', 'G014');
  else if (tags.has('bar')) params.set('genre', 'G012,G002');
  else if (tags.has('izakaya')) params.set('genre', 'G001');

  // 저가 가게는 가까운 100건 안에 드물어 API에서도 먼저 좁힌다 (501〜1,500円)
  if (tags.has('budget_1500')) params.set('budget', 'B010,B011');

  if (tags.has('nomihodai')) params.set('free_drink', '1');
  if (tags.has('tabehodai')) params.set('free_food', '1');
  if (tags.has('wifi')) params.set('wifi', '1');
  if (tags.has('card_ok')) params.set('card', '1');

  const keyword = getKeyword(tags);
  if (options.includeKeyword && keyword) params.set('keyword', keyword);

  if (
    options.includePrivateRoom &&
    ['private_room', 'quiet', 'less_crowded', 'hidden'].some((tag) => tags.has(tag))
  ) {
    params.set('private_room', '1');
  }

  if (tags.has('midnight') || nowMinutes >= 23 * 60 || nowMinutes < 5 * 60) {
    params.set('midnight', '1');
  }
  return params;
}

async function fetchShops(params: URLSearchParams): Promise<HotPepperShop[]> {
  const res = await fetch(`${HOTPEPPER_ENDPOINT}?${params.toString()}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`HotPepper API status ${res.status}`);
  const json = (await res.json()) as HotPepperApiResponse;
  // 키 오류 등은 HTTP 200 + results.error로 내려온다
  if (json.results?.error) throw new Error('HotPepper API returned an error');
  return json.results?.shop ?? [];
}

/** 공유 링크의 가게 번호로 가게 하나를 찾는다. 결과는 저장하지 않는다 */
export async function lookupHotPepperShop(id: string, env: RecommendEnv): Promise<PlaceItem | null> {
  if (!env.HOTPEPPER_API_KEY) return null;
  const params = new URLSearchParams({ key: env.HOTPEPPER_API_KEY, id, format: 'json' });
  const [shop] = await fetchShops(params);
  return shop
    ? normalizeHotPepperShop(shop, Number(shop.lat), Number(shop.lng), env.AFFILIATE_BASE_URL)
    : null;
}

export function isValidRecommendRequest(body: unknown): body is RecommendRequest {
  const req = body as Partial<RecommendRequest> | null;
  return (
    !!req &&
    Number.isFinite(req.lat) &&
    Number.isFinite(req.lng) &&
    Array.isArray(req.selectedTags) &&
    req.selectedTags.every((tag) => typeof tag === 'string')
  );
}

export async function recommendPlaces(
  req: RecommendRequest,
  env: RecommendEnv
): Promise<RecommendResponse> {
  const apiKey = env.HOTPEPPER_API_KEY;
  if (!apiKey || apiKey === 'your_recruit_api_key_here') {
    return { places: [], source: 'error', message: 'HOTPEPPER_API_KEY is not configured.' };
  }

  const now = getJstNow();
  // 핫페퍼에 없는 체인점은 지도 데이터에서 함께 찾는다
  const chainsFound = findChains(req, now).catch((): PlaceItem[] => []);
  const tags = new Set(req.selectedTags);
  const budgetTag = ['budget_5000', 'budget_3000', 'budget_1500'].find((tag) => tags.has(tag));

  const search = async (
    options: { includeKeyword: boolean; includePrivateRoom: boolean },
    budget = budgetTag
  ) => {
    // 예산을 바꿔 찾을 때는 원래 예산 태그 대신 새 예산만 넣는다
    const selectedTags = req.selectedTags.filter((tag) => !tag.startsWith('budget_') || tag === budget);
    const shops = await fetchShops(
      buildHotPepperParams({ ...req, selectedTags }, apiKey, now.minutes, options)
    );
    return shops
      .map((shop) => normalizeHotPepperShop(shop, req.lat, req.lng, env.AFFILIATE_BASE_URL))
      .filter((place) => !budget || place.tags.includes(budget))
      .filter((place) =>
        canVisitNow(getOpenStatus(place.openHoursText, now), place.walkingMinutes)
      );
  };

  try {
    const strict = { includeKeyword: true, includePrivateRoom: true };
    let places = await search(strict);
    let fallbackUsed = false;

    // 부족하면 취향 키워드 → 개인실 순서로 조건을 풀고, 무엇을 풀었는지 카드에 명시한다
    const params = buildHotPepperParams(req, apiKey, now.minutes, strict);
    const steps = [
      params.has('keyword') && {
        options: { includeKeyword: false, includePrivateRoom: true },
        note: tags.has('outlet')
          ? '※電源・コンセントの有無は店舗ページまたは現地でご確認ください'
          : `※「${params.get('keyword')}」の条件をゆるめて探したお店です`,
      },
      params.has('private_room') && {
        options: { includeKeyword: false, includePrivateRoom: false },
        note: '※個室・静かさなどの条件をゆるめて探したお店です',
      },
      // 마지막으로 예산을 한 단계만 올린다
      budgetTag &&
        budgetTag in NEXT_BUDGET && {
          options: { includeKeyword: false, includePrivateRoom: false },
          budget: NEXT_BUDGET[budgetTag],
          note: '※予算を少し広げて探したお店です',
        },
    ];
    for (const step of steps) {
      if (!step || places.length >= MIN_RESULTS) continue;
      const seen = new Set(places.map((p) => p.id));
      const extra = (await search(step.options, 'budget' in step ? step.budget : undefined)).filter((p) => !seen.has(p.id));
      if (extra.length > 0) fallbackUsed = true;
      places = [...places, ...extra.map((p) => ({ ...p, conditionNote: step.note }))];
    }

    const listed = new Set(places.map((p) => brandOf(p.name)?.id).filter(Boolean));
    const chains = (await chainsFound).filter((p) => !listed.has(brandOf(p.name)?.id));
    return { places: [...places, ...chains], source: 'hotpepper', fallbackUsed };
  } catch (err) {
    console.error('recommendPlaces failed', err instanceof Error ? err.message : err);
    const chains = await chainsFound;
    if (chains.length > 0) return { places: chains, source: 'hotpepper', fallbackUsed: true };
    return { places: [], source: 'error', message: 'HotPepper request failed' };
  }
}
