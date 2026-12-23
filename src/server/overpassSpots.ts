import type { PlaceItem } from '../types/place';
import { osmHoursToJapanese } from '../utils/openingHours';
import { matchesSelectedGenre } from '../utils/scoring';
import snapshotData from '../data/osmSpots.json';
import presetsData from '../data/presets.json';
import {
  POSTPASS_URL,
  buildSpotByIdSql,
  buildSpotsSql,
  parsePostpass,
  type RawOsmSpot,
} from './osmFilters';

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

/** scripts/fetch-osm-spots.mjs 가 미리 받아 둔 주요 지역 데이터 */
interface SnapshotSpot {
  id: string;
  name: string;
  lat: number;
  lng: number;
  tags: Record<string, string>;
}
const snapshotSpots = snapshotData as unknown as SnapshotSpot[];
/** 미리 받아 둔 데이터가 덮는 범위: 프리셋 지역 중심에서 이 거리(m) 안 */
const SNAPSHOT_RADIUS = 3000;
const insideSnapshot = (lat: number, lng: number, radius: number) =>
  presetsData.some(
    (p) => calcDistanceMeters(lat, lng, p.lat, p.lng) + Math.min(radius, 1500) <= SNAPSHOT_RADIUS
  );

interface OverpassJson {
  elements?: OsmElement[];
}

interface WikiGeoPage {
  pageid: number;
  title: string;
  extract?: string;
  coordinates?: Array<{ lat: number; lon: number }>;
  thumbnail?: { source?: string };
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

function buildOverpassQuery(
  lat: number,
  lng: number,
  radius: number,
  selectedTags: string[]
): string {
  const tagSet = new Set(selectedTags);
  const isStudy = tagSet.has('study_work') || tagSet.has('study_free');
  const isIndoor = tagSet.has('indoor_play');
  const r = Math.min(radius, 2000);
  const filters: string[] = [];

  if (isStudy) {
    filters.push(
      `node["amenity"="library"]["name"](around:${r},${lat},${lng});`,
      `way["amenity"="library"]["name"](around:${r},${lat},${lng});`,
      `node["amenity"="community_centre"]["name"](around:${r},${lat},${lng});`
    );
  } else if (isIndoor) {
    if (tagSet.has('game')) {
      filters.push(
        `nwr["leisure"="amusement_arcade"]["name"](around:${r},${lat},${lng});`,
        `nwr["leisure"="bowling_alley"]["name"](around:${r},${lat},${lng});`,
        `nwr["amenity"="karaoke_box"]["name"](around:${r},${lat},${lng});`
      );
    } else if (tagSet.has('culture')) {
      filters.push(
        `nwr["amenity"="cinema"]["name"](around:${r},${lat},${lng});`,
        `node["tourism"="museum"]["name"](around:${r},${lat},${lng});`,
        `way["tourism"="museum"]["name"](around:${r},${lat},${lng});`
      );
    } else {
      filters.push(
        `node["shop"="books"]["name"](around:${r},${lat},${lng});`,
        `way["shop"="mall"]["name"](around:${r},${lat},${lng});`,
        `nwr["amenity"="cinema"]["name"](around:${r},${lat},${lng});`
      );
    }
  } else {
    filters.push(
      `way["leisure"="park"]["name"](around:${r},${lat},${lng});`,
      `node["tourism"="viewpoint"]["name"](around:${r},${lat},${lng});`,
      `node["tourism"="attraction"]["name"](around:${r},${lat},${lng});`
    );
  }

  return `[out:json][timeout:6];(${filters.join('')});out center 25;`;
}

function classifyOsmElement(
  osmTags: Record<string, string>,
  name = osmTags.name ?? ''
): {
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
  const parsedHours = osmTags.opening_hours ? osmHoursToJapanese(osmTags.opening_hours) : null;
  const openHoursText = parsedHours ?? '営業時間・開放時間は現地または公式情報をご確認ください';

  if (amenity === 'public_bath' || leisure === 'sauna' || leisure === 'water_park') {
    const isSpa =
      leisure === 'water_park' ||
      /スパ|SPA|Spa|温泉|倶楽部|万葉|テルマー|ラクーア|岩盤|健康ランド|湯けむり|天然/.test(name);
    return {
      category: isSpa ? '温泉・スパ' : '銭湯・サウナ',
      description: isSpa
        ? '大きなお風呂や休憩スペースで、天気を気にせずのんびり過ごせる温浴施設。'
        : '地元の人に親しまれるお風呂屋さん。さっと汗を流してリフレッシュできる。',
      budgetText: isSpa ? '2,000円〜目安' : '〜1,000円目安',
      openHoursText,
      tags: [
        'indoor_play',
        'relax',
        isSpa ? 'relax_spa' : 'relax_sento',
        'less_crowded',
        'solo',
        'friends',
        ...(isSpa ? ['couple', 'budget_any'] : ['budget_2000']),
        'indoor',
      ],
    };
  }
  if (
    leisure === 'escape_game' ||
    leisure === 'trampoline_park' ||
    leisure === 'ice_rink' ||
    leisure === 'miniature_golf' ||
    tourism === 'theme_park'
  ) {
    return {
      category: leisure === 'escape_game' ? '謎解き・脱出ゲーム' : '体験・アクティビティ',
      description: 'いつもと違う体験で盛り上がれる遊びスポット。友達やデートにも。',
      budgetText: '2,000円〜目安',
      openHoursText,
      tags: ['indoor_play', 'game', 'game_board', 'popular', 'friends', 'couple', 'budget_any', 'indoor'],
    };
  }
  if (tourism === 'zoo' || amenity === 'planetarium') {
    return {
      category: amenity === 'planetarium' ? 'プラネタリウム' : '動物園',
      description:
        amenity === 'planetarium'
          ? '満天の星を座ってゆったり眺められる、非日常の室内スポット。'
          : '動物たちをのんびり眺めながら歩ける、気分転換にぴったりの場所。',
      budgetText: '〜2,000円目安',
      openHoursText,
      tags: ['indoor_play', 'culture', 'culture_aquarium', 'popular', 'couple', 'friends', 'solo', 'budget_2000'],
    };
  }
  if (tourism === 'viewpoint') {
    return {
      category: '展望・景色スポット',
      description: '周囲の景色を見渡せる展望スポット。気分転換や夕暮れ〜夜の散策におすすめ。',
      budgetText: osmTags.fee === 'yes' ? '入場料あり' : '無料〜',
      openHoursText,
      tags: ['walk_view', 'night_view', 'popular', 'couple', 'friends', 'solo', 'outdoor'],
    };
  }
  if (leisure === 'park' || leisure === 'garden') {
    return {
      category: '公園・自然散歩',
      description: '緑やベンチでのんびり過ごせる身近な公園。食後の散歩やひと休みにぴったり。',
      budgetText: osmTags.fee === 'yes' ? '入園料あり' : '無料',
      openHoursText: osmTags.opening_hours ? openHoursText : '24時間開放（一部施設除く）',
      tags: [
        'walk_view',
        'park_bench',
        'stroll',
        'less_crowded',
        'couple',
        'friends',
        'solo',
        'free',
        'budget_free',
        'bench',
      ],
    };
  }
  if (amenity === 'library' || amenity === 'community_centre') {
    return {
      category: '図書館・無料学習スペース',
      description: '静かに集中して勉強・読書・作業ができる公共の無料スポット。',
      budgetText: '無料',
      openHoursText,
      tags: [
        'study_work',
        'study_free',
        'study_focus',
        'quiet',
        'solo',
        'free',
        'budget_free',
        'indoor',
      ],
    };
  }
  if (amenity === 'cinema') {
    return {
      category: '映画館・シアター',
      description: '思い立って作品の世界に浸れる室内スポット。雨の日や夜の過ごし方にも最適。',
      budgetText: '1,500円〜2,000円',
      openHoursText,
      tags: [
        'indoor_play',
        'culture',
        'culture_movie',
        'popular',
        'couple',
        'friends',
        'solo',
        'budget_2000',
        'budget_any',
        'indoor',
      ],
    };
  }
  if (tourism === 'aquarium') {
    return {
      category: '水族館',
      description: '水槽の前でゆっくり過ごせる、天気を気にしなくていい室内スポット。',
      budgetText: '有料（料金は公式サイトで確認）',
      openHoursText,
      tags: ['indoor_play', 'culture', 'culture_aquarium', 'popular', 'couple', 'friends', 'indoor'],
    };
  }
  if (tourism === 'museum' || tourism === 'gallery') {
    return {
      category: '美術館・博物館',
      description: '落ち着いた空間でアートや展示を楽しめる知的な室内スポット。',
      budgetText: osmTags.fee === 'no' ? '無料' : '〜2,000円目安',
      openHoursText,
      tags: [
        'indoor_play',
        'culture',
        'culture_art',
        'less_crowded',
        'couple',
        'solo',
        'friends',
        'budget_2000',
        'indoor',
      ],
    };
  }
  if (leisure === 'amusement_arcade' || leisure === 'bowling_alley' || amenity === 'karaoke_box') {
    return {
      category: amenity === 'karaoke_box' ? 'カラオケ' : 'ゲーム・エンタメ',
      description: '友達や恋人と気軽に盛り上がれる室内エンタメスポット。2軒目代わりにも人気。',
      budgetText: '〜2,000円目安',
      openHoursText,
      tags: [
        'indoor_play',
        'game',
        amenity === 'karaoke_box'
          ? 'game_karaoke'
          : leisure === 'bowling_alley'
            ? 'game_active'
            : 'game_arcade',
        'popular',
        'friends',
        'couple',
        'budget_2000',
        'budget_any',
        'indoor',
      ],
    };
  }
  if (shop === 'books') {
    return {
      category: '書店・ブックストア',
      description: '気になる本や雑誌をゆっくり眺めながら、知的なひとときを過ごせる書店。',
      budgetText: '無料〜',
      openHoursText,
      tags: [
        'indoor_play',
        'browse',
        'browse_books',
        'less_crowded',
        'solo',
        'couple',
        'free',
        'budget_free',
        'budget_2000',
        'indoor',
      ],
    };
  }
  if (shop === 'mall' || shop === 'department_store') {
    return {
      category: 'ショッピング・商業施設',
      description: '雑貨やファッションを眺めながら天気に関係なくブラブラできる商業スポット。',
      budgetText: '無料〜',
      openHoursText,
      tags: [
        'indoor_play',
        'browse',
        'browse_mall',
        'popular',
        'couple',
        'friends',
        'solo',
        'free',
        'budget_free',
        'indoor',
      ],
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

// 놀러 갈 곳이 아닌 문서(학교·병원·관공서·회사·역·목록 등)와 성인 시설
const EXCLUDE_WIKI_PATTERN =
  /郵便局|病院|クリニック|学校|学園|学院|高校|大学|幼稚園|保育園|警察|消防署|裁判所|税務署|市役所|区役所|銀行|証券|株式会社|本社|放送局|新聞社|ホテル|マンション|インターチェンジ|ジャンクション|停留場|一覧|温泉|歩道橋|跨線橋|陸橋|駅$|線$|通り$|交差点/;
const ADULT_WIKI_PATTERN = /ストリップ|成人映画|ポルノ|ピンク映画|風俗店|ラブホテル|パチンコ|場外(?:馬券|車券|舟券)/;

// 폐업·철거됐거나 아직 열지 않은 시설 (위키백과 도입문 기준)
const DEFUNCT_WIKI_PATTERN =
  /(?:営業|運営|経営|展開|開業)していた|にあった|閉館|閉店|閉園|存在した|存在していた|所在した|かつて[^。]*(?:あった|いた)|(?:施設|百貨店|デパート|ビル|館|店舗?|公園|遊園地|劇場|ホール)(?:で(?:あった|した)|だった)|廃止された|解体された|跡地|建設中|開業予定|開業する予定/;

// 방문할 수 없는 회사·사무용 빌딩
const OFFICE_WIKI_PATTERN =
  /^[^。]*(?:株式会社|ホールディングス)[^、。]*は、|オフィスビル|販売会社|運営会社|持株会社/;

export function isDefunctSpot(extract: string): boolean {
  return DEFUNCT_WIKI_PATTERN.test(extract);
}

export function classifyWikiSpot(
  title: string,
  extract: string
): {
  category: string;
  budgetText: string;
  tags: string[];
  isRelevant: boolean;
} {
  const combined = `${title} ${extract}`;
  if (
    EXCLUDE_WIKI_PATTERN.test(title) ||
    ADULT_WIKI_PATTERN.test(combined) ||
    /(?:教育|学習|研究)(?:校|施設|機関)(?:である|。)/.test(extract) ||
    isDefunctSpot(extract) ||
    OFFICE_WIKI_PATTERN.test(extract)
  ) {
    return { category: '', budgetText: '', tags: [], isRelevant: false };
  }

  if (/図書館|ライブラリー|学習センター|生涯学習/.test(combined)) {
    return {
      category: '図書館・無料学習スペース',
      budgetText: '無料',
      tags: ['study_work', 'study_free', 'study_focus', 'quiet', 'solo', 'free', 'budget_free'],
      isRelevant: true,
    };
  }
  if (/公園|庭園|緑地|広場|植物園/.test(title) || /(?:公園|庭園|緑地)(?:である|。)/.test(extract)) {
    return {
      category: '公園・庭園',
      budgetText: '無料〜',
      tags: [
        'walk_view',
        'park_bench',
        'stroll',
        'less_crowded',
        'couple',
        'friends',
        'solo',
        'free',
        'budget_free',
        'bench',
      ],
      isRelevant: true,
    };
  }
  if (/展望|観覧車|夜景/.test(combined) || /電波塔|(?:都|道|府|県|市|区)にある塔/.test(extract)) {
    return {
      category: '展望・ランドマーク',
      budgetText: '無料〜2,000円',
      tags: [
        'walk_view',
        'night_view',
        'popular',
        'couple',
        'friends',
        'solo',
      ],
      isRelevant: true,
    };
  }
  // 설명문에는 神奈川県·港区·茨城県 같은 주소가 섞이므로 제목으로만 판정
  if (/(?:川|運河|橋|港|海岸|埠頭|桟橋|ボードウォーク)$/.test(title)) {
    return {
      category: '水辺・散歩スポット',
      budgetText: '無料',
      tags: [
        'walk_view',
        'waterside',
        'stroll',
        'night_view',
        'couple',
        'friends',
        'solo',
        'free',
        'budget_free',
      ],
      isRelevant: true,
    };
  }
  if (
    /美術館|博物館|記念館|資料館|科学館|ミュージアム|水族館|動物園|シネマ|映画館/.test(title)
  ) {
    return {
      category: '美術館・カルチャー',
      budgetText: '無料〜2,000円',
      tags: [
        'indoor_play',
        'culture',
        /シネマ|映画館/.test(title)
          ? 'culture_movie'
          : /水族館/.test(title)
            ? 'culture_aquarium'
            : 'culture_art',
        'less_crowded',
        'couple',
        'friends',
        'solo',
        'budget_2000',
        'budget_any',
      ],
      isRelevant: true,
    };
  }
  if (
    /百貨店|デパート|ショッピング(?:モール|センター|ビル)|商業施設|商業ビル|ファッションビル|駅ビル|書店|商店街|横丁|アーケード/.test(
      combined
    )
  ) {
    return {
      category: 'ショッピング・街ブラ',
      budgetText: '無料〜',
      tags: [
        ...(/商店街|横丁/.test(title)
          ? ['walk_view', 'stroll']
          : ['indoor_play', 'browse', 'browse_mall']),
        'popular',
        'couple',
        'friends',
        'solo',
        'free',
        'budget_free',
      ],
      isRelevant: true,
    };
  }
  if (/(?:神社|天満宮|寺|城|城跡|史跡|旧居留地)$|赤レンガ/.test(title)) {
    return {
      category: '歴史・街歩きスポット',
      budgetText: '無料〜',
      tags: [
        'walk_view',
        'stroll',
        'less_crowded',
        'couple',
        'friends',
        'solo',
        'free',
        'budget_free',
      ],
      isRelevant: true,
    };
  }

  return { category: '', budgetText: '', tags: [], isRelevant: false };
}

interface WikiResponse {
  query?: { pages?: Record<string, WikiGeoPage> };
  continue?: Record<string, string | number>;
}

/** 설명문은 한 번에 20건까지만 오므로 continue를 따라가며 같은 페이지에 합친다. */
async function fetchWikiPages(url: string): Promise<WikiGeoPage[]> {
  const pages = new Map<string, WikiGeoPage>();
  const signal = AbortSignal.timeout(5000);
  let next = '';
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url + next, {
        headers: { 'User-Agent': 'ImakaraNanisuruApp/1.0' },
        signal,
      });
      if (!res.ok) break;
      const data = (await res.json()) as WikiResponse;
      for (const [id, page] of Object.entries(data.query?.pages ?? {})) {
        pages.set(id, { ...pages.get(id), ...page });
      }
      if (!data.continue) break;
      next = Object.entries(data.continue)
        .map(([key, value]) => `&${key}=${encodeURIComponent(value)}`)
        .join('');
    } catch {
      break; // 이미 받은 만큼만 사용
    }
  }
  return [...pages.values()];
}

/** 위키미디어 공용의 사진만 쓰고, 작가와 라이선스를 볼 수 있는 파일 페이지를 함께 넘긴다. */
export function wikiImage(
  source: string | undefined
): Pick<PlaceItem, 'imageUrl' | 'imageCreditUrl'> {
  const file = source?.match(
    /\/wikipedia\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?]+)/
  )?.[1];
  if (!source || !file) return { imageUrl: null };
  return { imageUrl: source, imageCreditUrl: `https://commons.wikimedia.org/wiki/File:${file}` };
}

function toWikiPlace(page: WikiGeoPage, lat?: number, lng?: number): PlaceItem | null {
  const coord = page.coordinates?.[0];
  if (!coord || !page.title) return null;
  const extract = (page.extract || '').trim();
  const classified = classifyWikiSpot(page.title, extract);
  if (!classified.isRelevant) return null;

  const distanceMeters = calcDistanceMeters(lat ?? coord.lat, lng ?? coord.lon, coord.lat, coord.lon);
  const walkingMinutes = estimateWalkMinutes(distanceMeters);
  const cleanDescription =
    extract.length > 10
      ? extract.slice(0, 110) + (extract.length > 110 ? '…' : '')
      : `${page.title}周辺で気軽に立ち寄れるおすすめスポットです。`;

  return {
    id: `wiki_${page.pageid}`,
    source: 'osm_overpass',
    name: page.title,
    category: classified.category,
    description: cleanDescription,
    ...wikiImage(page.thumbnail?.source),
    lat: coord.lat,
    lng: coord.lon,
    distanceMeters,
    walkingMinutes,
    budgetText: classified.budgetText,
    openHoursText: '営業時間・開放時間は公式情報をご確認ください',
    tags: classified.tags,
    externalUrl: `https://ja.wikipedia.org/wiki/${encodeURIComponent(page.title)}`,
  };
}

async function fetchWikipediaGeoSpots(
  lat: number,
  lng: number,
  radiusMeters: number
): Promise<PlaceItem[]> {
  const radius = Math.min(Math.max(radiusMeters, 1000), 5000);
  const url =
    `https://ja.wikipedia.org/w/api.php?action=query&generator=geosearch` +
    `&ggscoord=${lat}|${lng}&ggsradius=${radius}&ggslimit=40` +
    `&prop=coordinates|pageimages|extracts&exintro=1&explaintext=1&exsentences=1&pithumbsize=800` +
    `&colimit=max&exlimit=max&pilimit=max&format=json`;

  try {
    const pages = await fetchWikiPages(url);

    return pages.flatMap((page) => toWikiPlace(page, lat, lng) ?? []);
  } catch {
    return [];
  }
}

/** Geofabrik의 Postpass에서 놀거리·공원을 실시간으로 받는다. 실패하면 빈 배열 */
async function queryPostpass(sql: string): Promise<RawOsmSpot[]> {
  try {
    const res = await fetch(POSTPASS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'User-Agent': 'ImakaraNanisuruApp/1.0 (https://imakarago.com)',
      },
      body: new URLSearchParams({ data: sql }),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    return parsePostpass(await res.json());
  } catch {
    return [];
  }
}

async function fetchOsmRawSpots(
  lat: number,
  lng: number,
  radiusMeters: number,
  selectedTags: string[]
): Promise<PlaceItem[]> {
  const query = buildOverpassQuery(lat, lng, radiusMeters, selectedTags);
  const controller = new AbortController();

  const request = async (endpoint: string, delayMs: number): Promise<OsmElement[]> => {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'User-Agent': 'ImakaraNanisuruApp/1.0',
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(4500)]),
    });
    if (!res.ok) throw new Error(`Overpass status ${res.status}`);
    // 서버 장애 시 HTTP 200에 XML 오류가 오며, 이때는 json()이 실패해 다음 서버로 넘어간다
    return ((await res.json()) as OverpassJson).elements ?? [];
  };

  // 첫 서버가 1.2초 안에 답하지 않으면 예비 서버에도 물어 먼저 온 응답을 쓴다
  const elements = await Promise.any(
    OVERPASS_MIRRORS.map((endpoint, i) => request(endpoint, i * 1200))
  ).catch((): OsmElement[] => []);
  controller.abort();

  const items: PlaceItem[] = [];
  for (const el of elements) {
    const tags = el.tags ?? {};
    const name = (tags['name:ja'] || tags.name || '').trim();
    const elLat = el.lat ?? el.center?.lat;
    const elLng = el.lon ?? el.center?.lon;
    if (name.length < 2 || elLat === undefined || elLng === undefined) continue;
    items.push(toOsmPlace(`${el.type}_${el.id}`, name, elLat, elLng, tags, lat, lng));
  }
  return items;
}

function toOsmPlace(
  id: string,
  name: string,
  placeLat: number,
  placeLng: number,
  tags: Record<string, string>,
  lat: number,
  lng: number
): PlaceItem {
  const distanceMeters = calcDistanceMeters(lat, lng, placeLat, placeLng);
  const info = classifyOsmElement(tags, name);
  return {
    id: `osm_${id}`,
    source: 'osm_overpass',
    name,
    nameEn: tags['name:en'] || undefined,
    nameKo: tags['name:ko'] || undefined,
    category: info.category,
    description: tags.description || info.description,
    imageUrl: null,
    lat: placeLat,
    lng: placeLng,
    distanceMeters,
    walkingMinutes: estimateWalkMinutes(distanceMeters),
    budgetText: info.budgetText,
    openHoursText: info.openHoursText,
    tags: info.tags,
    externalUrl: tags.website || tags['contact:website'] || undefined,
  };
}

/** 프리셋 지역 밖: Postpass로 찾고, 그 서버가 안 되면 Overpass로 */
async function fetchLivePlaces(
  lat: number,
  lng: number,
  radius: number,
  selectedTags: string[],
  fits: (place: PlaceItem) => boolean
): Promise<PlaceItem[]> {
  const raw = await queryPostpass(buildSpotsSql(lat, lng, Math.min(radius, 4500)));
  if (raw.length > 0) {
    return raw
      .map((s) => toOsmPlace(s.id, s.name, s.lat, s.lng, s.tags, lat, lng))
      .filter((place) => fits(place));
  }
  return fetchOsmRawSpots(lat, lng, radius, selectedTags);
}

export async function fetchOverpassSpots(
  req: OverpassSpotsRequest
): Promise<OverpassSpotsResponse> {
  const radius = Math.min(Math.max(req.radiusMeters ?? 2000, 500), 5000);

  const selectedTags = req.selectedTags || [];
  const fits = (place: PlaceItem) => matchesSelectedGenre(place, selectedTags);

  const snapshot = snapshotSpots
    .map((s) => toOsmPlace(s.id, s.name, s.lat, s.lng, s.tags, req.lat, req.lng))
    .filter((place) => place.distanceMeters <= radius && fits(place));

  // 주요 지역은 저장해 둔 데이터로 충분하고, 그 밖의 지역만 Overpass에 실시간으로 묻는다
  const [wikiPlaces, osmPlaces] = await Promise.all([
    fetchWikipediaGeoSpots(req.lat, req.lng, radius),
    insideSnapshot(req.lat, req.lng, radius)
      ? snapshot
      : fetchLivePlaces(req.lat, req.lng, radius, selectedTags, fits),
  ]);

  // 사진이 있는 위키피디아 결과를 우선 병합하고 이름 중복 제거
  const seenNames = new Set<string>();
  const merged: PlaceItem[] = [];

  const byDistance = (a: PlaceItem, b: PlaceItem) => a.distanceMeters - b.distanceMeters;
  for (const place of [...wikiPlaces, ...osmPlaces.sort(byDistance)]) {
    const key = place.name.toLowerCase().replace(/\s+/g, '');
    if (seenNames.has(key) || !fits(place)) continue;
    seenNames.add(key);
    merged.push(place);
  }

  // 세부 취향(게임센터·서점 등)까지 맞는 곳이 거리순 25곳에서 밀려나지 않게 먼저 둔다
  const fineMatches = (p: PlaceItem) => p.tags.filter((tag) => selectedTags.includes(tag)).length;
  merged.sort((a, b) => fineMatches(b) - fineMatches(a) || byDistance(a, b));

  return {
    places: merged.slice(0, 25),
    source: 'osm_overpass',
  };
}

/** 공유 링크의 위키피디아 문서 번호로 장소 하나를 찾는다 */
export async function lookupWikiSpot(pageId: string): Promise<PlaceItem | null> {
  const [page] = await fetchWikiPages(
    `https://ja.wikipedia.org/w/api.php?action=query&pageids=${pageId}` +
      `&prop=coordinates|pageimages|extracts&exintro=1&explaintext=1&exsentences=1&pithumbsize=800&format=json`
  );
  return page ? toWikiPlace(page) : null;
}

/** 공유 링크의 OpenStreetMap 번호(n123 등)로 장소 하나를 찾는다 */
export async function lookupOsmSpot(id: string): Promise<PlaceItem | null> {
  const spot =
    snapshotSpots.find((s) => s.id === id) ?? (await queryPostpass(buildSpotByIdSql(id)))[0];
  return spot
    ? toOsmPlace(spot.id, spot.name, spot.lat, spot.lng, spot.tags, spot.lat, spot.lng)
    : null;
}
