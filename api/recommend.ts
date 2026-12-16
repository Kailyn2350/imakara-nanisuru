import type { IncomingMessage, ServerResponse } from 'node:http';
import type { PlaceItem, RecommendRequest, RecommendResponse } from '../src/types/place';

const HOTPEPPER_ENDPOINT = 'https://webservice.recruit.co.jp/hotpepper/gourmet/v1/';
const EARTH_RADIUS_METERS = 6371000;
const WALKING_METERS_PER_MINUTE = 80;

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
  // 예: "17:00～23:00", "11:00〜22:30", "翌1:00"
  const match = openText.match(/[〜～~-]\s*(翌)?(\d{1,2}):(\d{2})/);
  if (!match) return false;
  const isNextDay = Boolean(match[1]);
  let closeHour = Number(match[2]);
  const closeMinute = Number(match[3]);
  if (isNextDay && closeHour < 12) {
    closeHour += 24;
  }
  const normalizedNowHour = currentHour < 5 && isNextDay ? currentHour + 24 : currentHour;
  const diffMinutes = closeHour * 60 + closeMinute - normalizedNowHour * 60;
  return diffMinutes > 0 && diffMinutes <= 60;
}

function normalizeHotPepperShop(
  shop: HotPepperShop,
  originLat: number,
  originLng: number,
  currentHour: number,
  affiliateBaseUrl?: string,
  conditionNote?: string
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
  if (shop.free_drink && shop.free_drink.includes('あり')) {
    tags.push('nomihodai');
  }
  if (shop.free_food && shop.free_food.includes('あり')) {
    tags.push('tabehodai');
  }
  if (/韓国|焼肉|ホルモン|サムギョプサル/.test(`${genreName} ${catchText}`)) {
    tags.push('cuisine_korean_yakiniku');
  }
  if (/中華|ラーメン|餃子/.test(`${genreName} ${catchText}`)) {
    tags.push('cuisine_chinese_ramen');
  }
  if (/イタリアン|フレンチ|ビストロ|洋食/.test(`${genreName} ${catchText}`)) {
    tags.push('cuisine_italian');
  }
  if (/和食|寿司|海鮮|天ぷら/.test(`${genreName} ${catchText}`)) {
    tags.push('cuisine_japanese');
  }

  const highlights: string[] = [];
  if (shop.wifi && shop.wifi.includes('あり')) {
    tags.push('wifi');
    highlights.push('Wi-Fiあり');
  }
  if (shop.private_room && shop.private_room.includes('あり')) {
    highlights.push('個室あり');
  }
  if (shop.free_drink && shop.free_drink.includes('あり')) {
    highlights.push('飲み放題あり');
  }
  if (shop.free_food && shop.free_food.includes('あり')) {
    highlights.push('食べ放題あり');
  }
  if (shop.card && shop.card.includes('利用可')) {
    tags.push('card_ok');
    highlights.push('カード可');
  }
  if (shop.non_smoking && shop.non_smoking.includes('禁煙')) {
    highlights.push('禁煙席あり');
  }

  const imageUrl =
    shop.photo?.pc?.l || shop.photo?.mobile?.l || shop.photo?.pc?.m || null;

  return {
    id: `hp_${shop.id}`,
    source: 'hotpepper',
    name: shop.name,
    category: genreName || 'グルメ・飲食店',
    description: catchText,
    imageUrl,
    lat,
    lng,
    distanceMeters,
    walkingMinutes,
    budgetText: shop.budget?.average || shop.budget?.name || '予算情報なし',
    openHoursText,
    isClosingSoon: detectClosingSoon(openHoursText, currentHour),
    tags: Array.from(new Set(tags)),
    highlights: highlights.length > 0 ? highlights : undefined,
    conditionNote,
    externalUrl: wrapAffiliateUrl(shop.urls?.pc, affiliateBaseUrl),
    address: shop.address,
  };
}

function buildHotPepperParams(
  req: RecommendRequest,
  apiKey: string,
  options: { includePrivateRoom: boolean; includeMidnight: boolean; includeKeyword: boolean }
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

  // 세부 요리 장르 / 주점 장르 / 공부·작업 카페 매핑
  if (tags.has('study_work')) params.set('genre', 'G014');
  else if (tags.has('cuisine_japanese')) params.set('genre', 'G004');
  else if (tags.has('cuisine_korean_yakiniku')) params.set('genre', 'G008,G017');
  else if (tags.has('cuisine_italian')) params.set('genre', 'G006');
  else if (tags.has('cuisine_chinese_ramen')) params.set('genre', 'G007,G013');
  else if (tags.has('cafe')) params.set('genre', 'G014');
  else if (tags.has('bar_wine') || tags.has('bar_beer')) params.set('genre', 'G002,G012');
  else if (tags.has('bar')) params.set('genre', 'G012,G002');
  else if (tags.has('izakaya')) params.set('genre', 'G001');

  // 전용 설비 파라미터
  if (tags.has('nomihodai')) params.set('free_drink', '1');
  if (tags.has('tabehodai')) params.set('free_food', '1');
  if (tags.has('wifi')) params.set('wifi', '1');
  if (tags.has('card_ok')) params.set('card', '1');

  // 세부 취향 키워드 매핑 (결과 부족 시 폴백에서 완화)
  if (options.includeKeyword) {
    if (tags.has('outlet')) params.set('keyword', '電源');
    else if (tags.has('cafe_sweets')) params.set('keyword', 'スイーツ');
    else if (tags.has('cafe_night')) params.set('keyword', '夜カフェ');
    else if (tags.has('bar_beer')) params.set('keyword', 'ビール');
    else if (tags.has('bar_wine')) params.set('keyword', 'ワイン');
    else if (tags.has('bar_second_stop') || tags.has('izakaya_light')) params.set('keyword', '2軒目');
    else if (tags.has('izakaya_beer')) params.set('keyword', '焼き鳥');
    else if (tags.has('izakaya_sake')) params.set('keyword', '日本酒');
    else if (tags.has('smoking_ok')) params.set('keyword', '喫煙');
  }

  if (tags.has('budget_1500')) params.set('budget', 'B001');
  else if (tags.has('budget_3000')) params.set('budget', 'B002');
  else if (tags.has('budget_5000')) params.set('budget', 'B003');

  if (
    options.includePrivateRoom &&
    (tags.has('private_room') || tags.has('quiet') || tags.has('less_crowded') || tags.has('hidden'))
  ) {
    params.set('private_room', '1');
  }

  if (options.includeMidnight && req.currentHour >= 22) {
    params.set('midnight', '1');
  }

  return params;
}

function buildMockFoodPlaces(req: RecommendRequest): PlaceItem[] {
  const baseLat = req.lat || 35.4658;
  const baseLng = req.lng || 139.6223;
  const hour = req.currentHour ?? new Date().getHours();

  const mockTemplates: Array<{
    id: string;
    name: string;
    category: string;
    description: string;
    dLat: number;
    dLng: number;
    budgetText: string;
    openHoursText: string;
    tags: string[];
    address: string;
  }> = [
    {
      id: 'mock_cafe_roastery',
      name: '港町ロースタリー＆夜カフェ 凪',
      category: 'カフェ・スイーツ',
      description: '落ち着いた間接照明と自家焙煎コーヒー。静かに話したいデートやひとり時間にぴったり。',
      dLat: 0.0028,
      dLng: 0.0021,
      budgetText: '1,000円〜1,500円',
      openHoursText: '11:00〜23:00（L.O.22:30）',
      tags: ['food_drink', 'cafe', 'quiet', 'hidden', 'couple', 'solo', 'budget_1500', 'budget_3000'],
      address: '現在地周辺エリア（サンプル）',
    },
    {
      id: 'mock_bar_hideout',
      name: '隠れ家クラフトバー Lantern',
      category: 'ダイニングバー・バル',
      description: '駅前の喧騒から少し離れた路地裏の落ち着いたバー。季節のカクテルと個室風ソファ席が人気。',
      dLat: -0.0042,
      dLng: 0.0036,
      budgetText: '2,500円〜3,500円',
      openHoursText: '18:00〜翌2:00（L.O.翌1:30）',
      tags: ['food_drink', 'bar', 'quiet', 'hidden', 'private_room', 'couple', 'solo', 'budget_3000', 'midnight'],
      address: '現在地周辺エリア（サンプル）',
    },
    {
      id: 'mock_izakaya_robata',
      name: '旬魚と炭火 炉端バル みなとや',
      category: '居酒屋',
      description: '賑やかで気軽に入れる炭火焼き居酒屋。名物のお刺身とレモンサワーで友達との2軒目にも最適。',
      dLat: 0.0019,
      dLng: -0.0025,
      budgetText: '2,500円〜3,500円',
      openHoursText: '17:00〜24:00（L.O.23:30）',
      tags: ['food_drink', 'izakaya', 'lively', 'friends', 'couple', 'budget_3000', 'midnight'],
      address: '現在地周辺エリア（サンプル）',
    },
    {
      id: 'mock_bistro_meal',
      name: 'ビストロ＆ワイン食堂 KOMA',
      category: 'イタリアン・ビストロ',
      description: 'しっかり食事も軽く一杯も叶うカジュアルビストロ。半個室テーブルもありデートにも好評。',
      dLat: -0.0021,
      dLng: -0.0038,
      budgetText: '3,000円〜4,500円',
      openHoursText: '11:30〜22:30（L.O.22:00）',
      tags: ['food_drink', 'meal', 'quiet', 'private_room', 'couple', 'friends', 'budget_5000'],
      address: '現在地周辺エリア（サンプル）',
    },
    {
      id: 'mock_cafe_sweets',
      name: '自家製チーズケーキと紅茶の店 ルーチェ',
      category: 'カフェ・スイーツ',
      description: '明るい窓際席と濃厚バスクチーズケーキが自慢。ふらっと立ち寄って甘いものでリフレッシュ。',
      dLat: 0.0035,
      dLng: -0.0014,
      budgetText: '1,200円〜1,800円',
      openHoursText: '10:30〜21:00（L.O.20:30）',
      tags: ['food_drink', 'cafe', 'lively', 'couple', 'friends', 'solo', 'budget_1500'],
      address: '現在地周辺エリア（サンプル）',
    },
    {
      id: 'mock_izakaya_private',
      name: '和モダン個室居酒屋 雫（しずく）',
      category: '居酒屋・和食',
      description: '全席個室で周りを気にせずゆっくり語れる隠れ家和食。日本酒と出汁おでんが評判。',
      dLat: 0.0051,
      dLng: 0.0029,
      budgetText: '3,500円〜4,800円',
      openHoursText: '17:00〜23:30（L.O.23:00）',
      tags: ['food_drink', 'izakaya', 'meal', 'quiet', 'hidden', 'private_room', 'couple', 'friends', 'budget_5000'],
      address: '現在地周辺エリア（サンプル）',
    },
    {
      id: 'mock_ramen_meal',
      name: '鶏白湯とクラフトビール 麺酒場 琥珀',
      category: 'ラーメン・しっかり食事',
      description: 'ひとりでも入りやすいカウンター席が充実。〆の一杯からがっつり夜ごはんまで気軽に楽しめる。',
      dLat: -0.0015,
      dLng: 0.0022,
      budgetText: '1,000円〜1,500円',
      openHoursText: '11:30〜翌1:00',
      tags: ['food_drink', 'meal', 'lively', 'solo', 'friends', 'budget_1500', 'midnight'],
      address: '現在地周辺エリア（サンプル）',
    },
    {
      id: 'mock_bar_stand',
      name: 'ワイン＆タパス スタンド VINO',
      category: 'ワインバー・バル',
      description: 'グラスワイン1杯からサクッと楽しめる開放的バル。ごはんの後にもう少しだけ飲みたい夜に。',
      dLat: 0.0024,
      dLng: 0.0044,
      budgetText: '2,000円〜3,000円',
      openHoursText: '17:30〜24:00',
      tags: ['food_drink', 'bar', 'lively', 'couple', 'friends', 'budget_3000', 'midnight'],
      address: '現在地周辺エリア（サンプル）',
    },
  ];

  return mockTemplates.map((item) => {
    const lat = Number((baseLat + item.dLat).toFixed(6));
    const lng = Number((baseLng + item.dLng).toFixed(6));
    const distanceMeters = calcDistanceMeters(baseLat, baseLng, lat, lng);
    return {
      id: item.id,
      source: 'hotpepper',
      name: item.name,
      category: item.category,
      description: item.description,
      imageUrl: null,
      lat,
      lng,
      distanceMeters,
      walkingMinutes: estimateWalkMinutes(distanceMeters),
      budgetText: item.budgetText,
      openHoursText: item.openHoursText,
      isClosingSoon: detectClosingSoon(item.openHoursText, hour),
      tags: item.tags,
      externalUrl: 'https://www.hotpepper.jp/',
      address: item.address,
    };
  });
}

export async function handleRecommendRequest(body: RecommendRequest): Promise<RecommendResponse> {
  const apiKey = process.env.HOTPEPPER_API_KEY;
  const affiliateBaseUrl = process.env.AFFILIATE_BASE_URL;

  if (!apiKey || apiKey === 'your_recruit_api_key_here') {
    return {
      places: buildMockFoodPlaces(body),
      source: 'mock_fallback',
      fallbackUsed: true,
      message: 'HOTPEPPER_API_KEY is not configured; returning mock data.',
    };
  }

  try {
    const params = buildHotPepperParams(body, apiKey, {
      includePrivateRoom: true,
      includeMidnight: true,
      includeKeyword: true,
    });

    const firstRes = await fetch(`${HOTPEPPER_ENDPOINT}?${params.toString()}`);
    if (!firstRes.ok) {
      throw new Error(`HotPepper API status ${firstRes.status}`);
    }
    const firstJson = (await firstRes.json()) as HotPepperApiResponse;
    let shops = firstJson.results?.shop ?? [];
    let fallbackUsed = false;

    let conditionNote: string | undefined;

    // 3건 미만일 경우 keyword / private_room / midnight 조건 완화 후 1회 폴백 재조회
    if (
      shops.length < 3 &&
      (params.has('keyword') || params.has('private_room') || params.has('midnight'))
    ) {
      fallbackUsed = true;
      if (body.selectedTags?.includes('outlet')) {
        conditionNote = '※電源・コンセントの有無は店舗ページまたは現地でご確認ください';
      } else if (params.has('keyword')) {
        conditionNote = '※一部こだわり条件を緩和して周辺のおすすめを表示しています';
      }
      const relaxedParams = buildHotPepperParams(body, apiKey, {
        includePrivateRoom: false,
        includeMidnight: false,
        includeKeyword: false,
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

    if (shops.length === 0) {
      return {
        places: buildMockFoodPlaces(body),
        source: 'mock_fallback',
        fallbackUsed: true,
        message: 'No HotPepper shops found in radius; returning mock fallback.',
      };
    }

    const normalized = shops.map((shop) =>
      normalizeHotPepperShop(
        shop,
        body.lat,
        body.lng,
        body.currentHour,
        affiliateBaseUrl,
        conditionNote
      )
    );

    return {
      places: normalized,
      source: 'hotpepper',
      fallbackUsed,
    };
  } catch (err) {
    return {
      places: buildMockFoodPlaces(body),
      source: 'mock_fallback',
      fallbackUsed: true,
      message: err instanceof Error ? err.message : 'HotPepper request failed',
    };
  }
}

async function readJsonBody(req: IncomingMessage): Promise<RecommendRequest> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf-8');
  return raw ? (JSON.parse(raw) as RecommendRequest) : ({
    lat: 35.4658,
    lng: 139.6223,
    selectedTags: [],
    rangeCode: 3,
    currentHour: new Date().getHours(),
  });
}

// Vercel Serverless Function / Node HTTP compatible default handler
export default async function handler(
  req: IncomingMessage & { body?: RecommendRequest; method?: string },
  res: ServerResponse & { status?: (code: number) => { json: (data: unknown) => void } }
): Promise<void> {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    return;
  }

  try {
    const body = req.body && typeof req.body === 'object' ? req.body : await readJsonBody(req);
    const result = await handleRecommendRequest(body);
    res.statusCode = 200;
    res.end(JSON.stringify(result));
  } catch {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Invalid request payload' }));
  }
}
