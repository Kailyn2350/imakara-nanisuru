import type { PlaceItem } from '../types/place';

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
const EARTH_RADIUS_METERS = 6371000;
const WALKING_METERS_PER_MINUTE = 80;

export interface OverpassSpotsRequest {
  lat: number;
  lng: number;
  selectedTags: string[];
  radiusMeters?: number;
}

export interface OverpassSpotsResponse {
  places: PlaceItem[];
  source: 'osm_overpass';
}

interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

interface OverpassJson {
  elements?: OsmElement[];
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

function buildOverpassQuery(lat: number, lng: number, radius: number, selectedTags: string[]): string {
  const tagSet = new Set(selectedTags);
  const isIndoor = tagSet.has('indoor_play');

  const filters: string[] = [];

  if (isIndoor) {
    if (tagSet.has('game')) {
      filters.push(
        `nwr["leisure"~"amusement_arcade|bowling_alley|escape_game"]["name"](around:${radius},${lat},${lng});`,
        `nwr["amenity"="karaoke_box"]["name"](around:${radius},${lat},${lng});`
      );
    } else if (tagSet.has('culture')) {
      filters.push(
        `nwr["amenity"~"cinema|theatre|karaoke_box"]["name"](around:${radius},${lat},${lng});`,
        `nwr["tourism"~"museum|gallery|aquarium"]["name"](around:${radius},${lat},${lng});`
      );
    } else if (tagSet.has('browse')) {
      filters.push(
        `nwr["shop"~"books|mall|department_store|variety_store"]["name"](around:${radius},${lat},${lng});`
      );
    } else {
      filters.push(
        `nwr["amenity"~"cinema|karaoke_box"]["name"](around:${radius},${lat},${lng});`,
        `nwr["tourism"~"museum|gallery|aquarium"]["name"](around:${radius},${lat},${lng});`,
        `nwr["shop"~"books|mall|department_store"]["name"](around:${radius},${lat},${lng});`,
        `nwr["leisure"~"amusement_arcade|bowling_alley"]["name"](around:${radius},${lat},${lng});`
      );
    }
  } else {
    // walk_view
    if (tagSet.has('night_view')) {
      filters.push(
        `nwr["tourism"~"viewpoint|attraction"]["name"](around:${radius},${lat},${lng});`,
        `nwr["man_made"="tower"]["name"](around:${radius},${lat},${lng});`,
        `nwr["leisure"="park"]["name"](around:${radius},${lat},${lng});`
      );
    } else if (tagSet.has('waterside')) {
      filters.push(
        `nwr["natural"="beach"]["name"](around:${radius},${lat},${lng});`,
        `nwr["leisure"~"park|marina"]["name"](around:${radius},${lat},${lng});`,
        `nwr["tourism"="viewpoint"]["name"](around:${radius},${lat},${lng});`
      );
    } else if (tagSet.has('park_bench')) {
      filters.push(
        `nwr["leisure"~"park|garden"]["name"](around:${radius},${lat},${lng});`
      );
    } else {
      filters.push(
        `nwr["leisure"~"park|garden"]["name"](around:${radius},${lat},${lng});`,
        `nwr["tourism"~"viewpoint|attraction"]["name"](around:${radius},${lat},${lng});`,
        `nwr["amenity"="marketplace"]["name"](around:${radius},${lat},${lng});`
      );
    }
  }

  return `[out:json][timeout:10];(${filters.join('')});out center 45;`;
}

function classifyOsmElement(osmTags: Record<string, string>): {
  category: string;
  description: string;
  budgetText: string;
  openHoursText: string;
  tags: string[];
} {
  const leisure = osmTags.leisure ?? '';
  const tourism = osmTags.tourism ?? '';
  const amenity = osmTags.amenity ?? '';
  const shop = osmTags.shop ?? '';
  const natural = osmTags.natural ?? '';
  const openHoursText = osmTags.opening_hours || '営業時間・開放時間は現地または公式情報をご確認ください';

  if (tourism === 'viewpoint' || osmTags.man_made === 'tower') {
    return {
      category: '展望・景色スポット',
      description: '周囲の景色を見渡せる展望スポット。気分転換や夕暮れ〜夜の散策におすすめ。',
      budgetText: osmTags.fee === 'yes' ? '入場料あり' : '無料〜',
      openHoursText,
      tags: ['walk_view', 'night_view', 'popular', 'couple', 'friends', 'solo', 'outdoor'],
    };
  }
  if (natural === 'beach' || leisure === 'marina') {
    return {
      category: '海辺・水辺スポット',
      description: '水辺の風を感じながらゆったり散歩やリフレッシュができる開放的なエリア。',
      budgetText: '無料',
      openHoursText: osmTags.opening_hours || '24時間開放',
      tags: ['walk_view', 'waterside', 'less_crowded', 'couple', 'friends', 'solo', 'free', 'budget_free'],
    };
  }
  if (leisure === 'park' || leisure === 'garden') {
    return {
      category: '公園・自然散歩',
      description: '緑やベンチでのんびり過ごせる身近な公園。食後の散歩やひと休みにぴったり。',
      budgetText: osmTags.fee === 'yes' ? '入園料あり' : '無料',
      openHoursText: osmTags.opening_hours || '24時間開放（一部施設除く）',
      tags: ['walk_view', 'park_bench', 'stroll', 'less_crowded', 'couple', 'friends', 'solo', 'free', 'budget_free', 'bench'],
    };
  }
  if (amenity === 'cinema' || amenity === 'theatre') {
    return {
      category: '映画館・シアター',
      description: '思い立って作品の世界に浸れる室内スポット。雨の日や夜の過ごし方にも最適。',
      budgetText: '1,500円〜2,000円',
      openHoursText,
      tags: ['indoor_play', 'culture', 'popular', 'couple', 'friends', 'solo', 'budget_2000', 'budget_any', 'indoor'],
    };
  }
  if (tourism === 'museum' || tourism === 'gallery' || tourism === 'aquarium') {
    return {
      category: tourism === 'aquarium' ? '水族館・展示' : '美術館・博物館',
      description: '落ち着いた空間でアートや展示を楽しめる知的な室内スポット。',
      budgetText: osmTags.fee === 'no' ? '無料' : '〜2,000円目安',
      openHoursText,
      tags: ['indoor_play', 'culture', 'less_crowded', 'couple', 'solo', 'friends', 'budget_2000', 'indoor'],
    };
  }
  if (leisure === 'amusement_arcade' || leisure === 'bowling_alley' || leisure === 'escape_game' || amenity === 'karaoke_box') {
    return {
      category: amenity === 'karaoke_box' ? 'カラオケ' : 'ゲーム・エンタメ',
      description: '友達や恋人と気軽に盛り上がれる室内エンタメスポット。2軒目代わりにも人気。',
      budgetText: '〜2,000円目安',
      openHoursText,
      tags: ['indoor_play', 'game', 'culture', 'popular', 'friends', 'couple', 'budget_2000', 'budget_any', 'indoor'],
    };
  }
  if (shop === 'books') {
    return {
      category: '書店・ブックストア',
      description: '気になる本や雑誌をゆっくり眺めながら、知的なひとときを過ごせる書店。',
      budgetText: '無料〜',
      openHoursText,
      tags: ['indoor_play', 'browse', 'less_crowded', 'solo', 'couple', 'free', 'budget_free', 'budget_2000', 'indoor'],
    };
  }
  if (shop === 'mall' || shop === 'department_store' || shop === 'variety_store') {
    return {
      category: 'ショッピング・商業施設',
      description: '雑貨やファッションを眺めながら天気に関係なくブラブラできる商業スポット。',
      budgetText: '無料〜',
      openHoursText,
      tags: ['indoor_play', 'browse', 'walk_view', 'stroll', 'popular', 'couple', 'friends', 'solo', 'free', 'budget_free', 'indoor'],
    };
  }

  return {
    category: '周辺スポット・散策',
    description: '周辺で立ち寄りやすいおすすめスポット。街歩きの途中にふらっと訪れるのにぴったり。',
    budgetText: '無料〜',
    openHoursText,
    tags: ['walk_view', 'stroll', 'popular', 'couple', 'friends', 'solo', 'free', 'budget_free'],
  };
}

async function fetchWikiThumbnails(jaTitles: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (jaTitles.length === 0) return result;

  const uniqueTitles = Array.from(new Set(jaTitles)).slice(0, 20);
  const url =
    `https://ja.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(uniqueTitles.join('|'))}` +
    `&prop=pageimages&format=json&pithumbsize=800&redirects=1`;

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'ImakaraNanisuruApp/1.0' },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return result;
    const data = (await res.json()) as {
      query?: {
        redirects?: Array<{ from: string; to: string }>;
        pages?: Record<string, { title?: string; thumbnail?: { source?: string } }>;
      };
    };

    const pages = data.query?.pages ?? {};
    const titleToImg = new Map<string, string>();
    for (const page of Object.values(pages)) {
      if (page.title && page.thumbnail?.source) {
        titleToImg.set(page.title, page.thumbnail.source);
      }
    }

    // 리다이렉트 역매핑
    for (const redir of data.query?.redirects ?? []) {
      const img = titleToImg.get(redir.to);
      if (img) titleToImg.set(redir.from, img);
    }

    for (const title of uniqueTitles) {
      const img = titleToImg.get(title);
      if (img) result.set(title, img);
    }
  } catch {
    // 썸네일 조회 실패 시 그라데이션 폴백 사용
  }

  return result;
}

export async function fetchOverpassSpots(req: OverpassSpotsRequest): Promise<OverpassSpotsResponse> {
  const radius = Math.min(Math.max(req.radiusMeters ?? 2000, 500), 5000);
  const query = buildOverpassQuery(req.lat, req.lng, radius, req.selectedTags || []);

  let elements: OsmElement[] = [];

  for (const endpoint of OVERPASS_MIRRORS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'User-Agent': 'ImakaraNanisuruApp/1.0',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as OverpassJson;
      elements = json.elements ?? [];
      if (elements.length > 0) break;
    } catch {
      // 다음 미러 서버로 폴백
    }
  }

  const seenNames = new Set<string>();
  const wikiTitles: string[] = [];
  const rawItems: Array<{ place: PlaceItem; wikiTitle?: string }> = [];

  for (const el of elements) {
    const tags = el.tags ?? {};
    const name = (tags['name:ja'] || tags.name || '').trim();
    if (!name || name.length < 2 || seenNames.has(name)) continue;

    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (lat === undefined || lng === undefined) continue;

    seenNames.add(name);
    const distanceMeters = calcDistanceMeters(req.lat, req.lng, lat, lng);
    const walkingMinutes = estimateWalkMinutes(distanceMeters);
    const info = classifyOsmElement(tags);

    let wikiTitle: string | undefined;
    if (tags.wikipedia && tags.wikipedia.startsWith('ja:')) {
      wikiTitle = tags.wikipedia.slice(3);
      wikiTitles.push(wikiTitle);
    }

    const addressParts = [tags['addr:province'], tags['addr:city'], tags['addr:suburb'], tags['addr:quarter'], tags['addr:housenumber']].filter(Boolean);

    rawItems.push({
      wikiTitle,
      place: {
        id: `osm_${el.type}_${el.id}`,
        source: 'osm_overpass',
        name,
        category: info.category,
        description: tags.description || info.description,
        imageUrl: null,
        lat,
        lng,
        distanceMeters,
        walkingMinutes,
        budgetText: info.budgetText,
        openHoursText: info.openHoursText,
        isClosingSoon: false,
        tags: info.tags,
        externalUrl: tags.website || tags['contact:website'] || undefined,
        address: addressParts.length > 0 ? addressParts.join('') : undefined,
      },
    });
  }

  // 가까운 순으로 상위 25개 추린 뒤 위키피디아 썸네일 일괄 보강
  rawItems.sort((a, b) => a.place.distanceMeters - b.place.distanceMeters);
  const topItems = rawItems.slice(0, 25);

  const wikiMap = await fetchWikiThumbnails(
    topItems.map((i) => i.wikiTitle).filter((t): t is string => Boolean(t))
  );

  const places = topItems.map(({ place, wikiTitle }) => {
    if (wikiTitle && wikiMap.has(wikiTitle)) {
      return { ...place, imageUrl: wikiMap.get(wikiTitle) ?? null };
    }
    return place;
  });

  return {
    places,
    source: 'osm_overpass',
  };
}
