import type { PlaceItem, RecommendRequest, RecommendResponse } from '../../src/types/place';

const HOTPEPPER_ENDPOINT = 'https://webservice.recruit.co.jp/hotpepper/gourmet/v1/';
const EARTH_RADIUS_METERS = 6371000;
const WALKING_METERS_PER_MINUTE = 80;

interface CloudflareEnv {
  HOTPEPPER_API_KEY?: string;
  AFFILIATE_BASE_URL?: string;
}

interface PagesFunctionContext {
  request: Request;
  env: CloudflareEnv;
}

interface HotPepperShop {
  id: string;
  name: string;
  address?: string;
  lat: number | string;
  lng: number | string;
  genre?: { name?: string; catch?: string };
  budget?: { name?: string; average?: string };
  catch?: string;
  open?: string;
  private_room?: string;
  midnight?: string;
  photo?: {
    pc?: { l?: string; m?: string };
    mobile?: { l?: string };
  };
  urls?: { pc?: string };
}

interface HotPepperApiResponse {
  results?: {
    shop?: HotPepperShop[];
  };
}

function calcDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

function estimateWalkMinutes(meters: number): number {
  return Math.max(1, Math.ceil(meters / WALKING_METERS_PER_MINUTE));
}

function wrapAffiliateUrl(rawUrl: string | undefined, affiliateBaseUrl: string | undefined): string | undefined {
  if (!rawUrl) return undefined;
  if (!affiliateBaseUrl || affiliateBaseUrl.trim() === '') return rawUrl;
  const base = affiliateBaseUrl.trim();
  const separator = base.includes('?') ? (base.endsWith('=') ? '' : '&url=') : '?url=';
  return `${base}${separator}${encodeURIComponent(rawUrl)}`;
}

function detectClosingSoon(openText: string | undefined, currentHour: number): boolean {
  if (!openText) return false;
  const match = openText.match(/[〜～~-]\s*(翌)?(\d{1,2}):(\d{2})/);
  if (!match) return false;
  const isNextDay = Boolean(match[1]);
  let closeHour = Number(match[2]);
  const closeMinute = Number(match[3]);
  if (isNextDay && closeHour < 12) closeHour += 24;
  const normalizedNowHour = currentHour < 5 && isNextDay ? currentHour + 24 : currentHour;
  const diffMinutes = closeHour * 60 + closeMinute - normalizedNowHour * 60;
  return diffMinutes > 0 && diffMinutes <= 60;
}

function normalizeHotPepperShop(
  shop: HotPepperShop,
  originLat: number,
  originLng: number,
  currentHour: number,
  affiliateBaseUrl?: string
): PlaceItem {
  const lat = Number(shop.lat);
  const lng = Number(shop.lng);
  const distanceMeters = calcDistanceMeters(originLat, originLng, lat, lng);
  const walkingMinutes = estimateWalkMinutes(distanceMeters);
  const openHoursText = shop.open || '営業時間はお問い合わせください';
  const catchText = shop.catch || shop.genre?.catch || '今すぐ立ち寄れるおすすめのお店です。';

  const tags: string[] = ['food_drink'];
  const genreName = shop.genre?.name ?? '';
  if (/カフェ|スイーツ/.test(genreName)) tags.push('cafe');
  if (/バー|カクテル|ダイニングバー/.test(genreName)) tags.push('bar');
  if (/居酒屋/.test(genreName)) tags.push('izakaya');
  if (!tags.includes('cafe') && !tags.includes('bar') && !tags.includes('izakaya')) {
    tags.push('meal');
  }
  if (shop.private_room && shop.private_room.includes('あり')) {
    tags.push('private_room', 'quiet', 'hidden');
  }
  if (/隠れ家|静か|落ち着いた/.test(catchText)) {
    tags.push('quiet', 'less_crowded');
  }
  if (shop.midnight && shop.midnight.includes('営業')) {
    tags.push('midnight');
  }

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
    walkingMinutes,
    budgetText: shop.budget?.average || shop.budget?.name || '予算情報なし',
    openHoursText,
    isClosingSoon: detectClosingSoon(openHoursText, currentHour),
    tags: Array.from(new Set(tags)),
    externalUrl: wrapAffiliateUrl(shop.urls?.pc, affiliateBaseUrl),
    address: shop.address,
  };
}

function buildHotPepperParams(
  req: RecommendRequest,
  apiKey: string,
  options: { includePrivateRoom: boolean; includeMidnight: boolean }
): URLSearchParams {
  const params = new URLSearchParams({
    key: apiKey,
    lat: String(req.lat),
    lng: String(req.lng),
    range: String(req.rangeCode || 3),
    count: '30',
    format: 'json',
  });

  const tags = new Set(req.selectedTags || []);
  if (tags.has('cafe')) params.set('genre', 'G014');
  else if (tags.has('bar')) params.set('genre', 'G012');
  else if (tags.has('izakaya')) params.set('genre', 'G001');

  if (tags.has('budget_1500')) params.set('budget', 'B001');
  else if (tags.has('budget_3000')) params.set('budget', 'B002');
  else if (tags.has('budget_5000')) params.set('budget', 'B003');

  if (
    options.includePrivateRoom &&
    (tags.has('quiet') || tags.has('less_crowded') || tags.has('hidden'))
  ) {
    params.set('private_room', '1');
  }

  if (options.includeMidnight && req.currentHour >= 22) {
    params.set('midnight', '1');
  }

  return params;
}

const CORS_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context: PagesFunctionContext): Promise<Response> {
  const apiKey = context.env.HOTPEPPER_API_KEY;
  const affiliateBaseUrl = context.env.AFFILIATE_BASE_URL;

  let body: RecommendRequest;
  try {
    body = (await context.request.json()) as RecommendRequest;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400,
      headers: CORS_HEADERS,
    });
  }

  if (!apiKey || apiKey === 'your_recruit_api_key_here') {
    const emptyRes: RecommendResponse = {
      places: [],
      source: 'mock_fallback',
      fallbackUsed: true,
      message: 'HOTPEPPER_API_KEY is not configured in Cloudflare Pages environment variables.',
    };
    return new Response(JSON.stringify(emptyRes), { status: 200, headers: CORS_HEADERS });
  }

  try {
    const params = buildHotPepperParams(body, apiKey, {
      includePrivateRoom: true,
      includeMidnight: true,
    });

    const firstRes = await fetch(`${HOTPEPPER_ENDPOINT}?${params.toString()}`);
    if (!firstRes.ok) {
      throw new Error(`HotPepper API status ${firstRes.status}`);
    }
    const firstJson = (await firstRes.json()) as HotPepperApiResponse;
    let shops = firstJson.results?.shop ?? [];
    let fallbackUsed = false;

    if (shops.length < 5 && (params.has('private_room') || params.has('midnight'))) {
      fallbackUsed = true;
      const relaxedParams = buildHotPepperParams(body, apiKey, {
        includePrivateRoom: false,
        includeMidnight: false,
      });
      const retryRes = await fetch(`${HOTPEPPER_ENDPOINT}?${relaxedParams.toString()}`);
      if (retryRes.ok) {
        const retryJson = (await retryRes.json()) as HotPepperApiResponse;
        const retryShops = retryJson.results?.shop ?? [];
        if (retryShops.length > shops.length) {
          shops = retryShops;
        }
      }
    }

    const normalized = shops.map((shop) =>
      normalizeHotPepperShop(shop, body.lat, body.lng, body.currentHour, affiliateBaseUrl)
    );

    const payload: RecommendResponse = {
      places: normalized,
      source: 'hotpepper',
      fallbackUsed,
    };

    return new Response(JSON.stringify(payload), { status: 200, headers: CORS_HEADERS });
  } catch (err) {
    const errorRes: RecommendResponse = {
      places: [],
      source: 'mock_fallback',
      fallbackUsed: true,
      message: err instanceof Error ? err.message : 'HotPepper request failed',
    };
    return new Response(JSON.stringify(errorRes), { status: 200, headers: CORS_HEADERS });
  }
}
