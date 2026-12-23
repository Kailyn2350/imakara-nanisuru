/**
 * OpenStreetMap에서 "놀러 갈 만한 곳"을 고르는 규칙.
 * 미리 받아 두는 스크립트(scripts/fetch-osm-spots.mjs)와 실시간 검색(overpassSpots.ts)이 함께 쓴다.
 */

export const POSTPASS_URL = 'https://postpass.geofabrik.de/api/interpreter';

/** 이 넓이(㎡)보다 작은 공원은 동네 놀이터로 보고 뺀다 */
const MIN_PARK_AREA = 4000;

/** 받아 둘 OSM 태그 */
export const KEEP_TAGS = [
  'leisure',
  'amenity',
  'shop',
  'tourism',
  'opening_hours',
  'website',
  'fee',
  'name:en',
  'name:ko',
];

/** Postpass(PostGIS)에 보낼 SQL. 반경 안에서 이름이 있는 놀거리·공원만 고른다. */
export function buildSpotsSql(lat: number, lng: number, radiusMeters: number, limit = 400): string {
  const la = Number(lat).toFixed(6);
  const ln = Number(lng).toFixed(6);
  const r = Math.round(radiusMeters);
  return `SELECT osm_type, osm_id, tags, ST_PointOnSurface(geom) AS geom
    FROM postpass_pointpolygon
    WHERE geom && ST_Expand(ST_SetSRID(ST_MakePoint(${ln}, ${la}), 4326), ${(r / 90000).toFixed(4)})
      AND ST_DWithin(geom::geography, ST_SetSRID(ST_MakePoint(${ln}, ${la}), 4326)::geography, ${r})
      AND tags ? 'name'
      AND (tags->>'leisure' IN ('amusement_arcade','bowling_alley','escape_game','trampoline_park','water_park','ice_rink','sauna','miniature_golf')
        OR tags->>'amenity' IN ('karaoke_box','cinema','public_bath','planetarium')
        OR tags->>'tourism' IN ('museum','aquarium','viewpoint','zoo','theme_park')
        OR tags->>'shop' IN ('books','mall','department_store')
        OR (tags->>'leisure' IN ('park','garden') AND ST_Area(geom::geography) > ${MIN_PARK_AREA}))
    LIMIT ${limit}`;
}

/** 번호(n123, w123, r123)로 하나만 찾는 SQL */
export function buildSpotByIdSql(id: string): string {
  if (!/^[nwr]\d{1,12}$/.test(id)) throw new Error('Invalid OSM id');
  return `SELECT osm_type, osm_id, tags, ST_PointOnSurface(geom) AS geom
    FROM postpass_pointpolygon
    WHERE osm_type = '${id[0].toUpperCase()}' AND osm_id = ${id.slice(1)} LIMIT 1`;
}

// 성인 시설과 사행성 업소
const ADULT =
  /ストリップ|パチンコ|スロット|アダルト|DVD|個室ビデオ|雀荘|麻雀|信長書店|光音座|駅前パレス|駅前ロマン|サントロペ|日活|シネロマン|国際劇場|ソープ|ヘルス|ラブホ|^有料拝観エリア$/;
// 이름에 폐업·터·숙박객 전용이라고 적힌 곳
const GONE = /廃業|閉店|閉館|[（(]跡[)）]|跡地|宿泊(?:客|者)専用|会員制/;
// 지도에는 남아 있지만 문을 닫았거나 이름이 바뀐 곳
const CLOSED =
  /スカイガーデン|オービィ横浜|横浜ニューテアトル|^Cinemarise|^Uplink|シネマカリテ|丸の内TOEI|クラブセガ|アドアーズ|ビックロ|天神コア|名鉄百貨店|仙台フォーラス|心斎橋(?:オーパ|OPA)|とらのあな 横浜/i;
// 태그가 잘못 붙기 쉬운 종류는 이름까지 확인한다
const NAME_RULES: Record<string, RegExp> = {
  amusement_arcade:
    /タイトー|GiGO|ナムコ|namco|ラウンドワン|ROUND1|ゲーセン|ゲーム|Game|Silver Ball|射的|Sports Land|ハイテクランド|モーリー|UFO|ME TOKYO/i,
  museum:
    /美術館|博物館|ミュージアム|MUSEUM|科学館|記念館|資料館|水族館|未来館|工場|技術館|トリックアート|マダム・タッソー|時計台/i,
  viewpoint: /展望|タワー|空中庭園|ヴィーナスブリッジ|渋谷スカイ|observatory/i,
  department_store: /^(?!.*(?:Can ?Do|肉横丁|ディスクユニオン|Keith|K-Star))/i,
  // 숙박 손님 전용 사우나나 헬스장 안의 사우나는 뺀다
  sauna: /湯|サウナ|SAUNA|スパ|SPA|温泉|浴場/i,
};
const NOT_PUBLIC = /大学|研究所|画廊|ギャラリー|Gallery|宝物館/i;

export interface RawOsmSpot {
  id: string;
  name: string;
  lat: number;
  lng: number;
  tags: Record<string, string>;
}

/** OSM 요소 하나를 받아, 추천할 만하면 정리해서 돌려주고 아니면 null */
export function toRawSpot(
  osmType: string,
  osmId: number | string,
  lat: number,
  lng: number,
  tags: Record<string, string>
): RawOsmSpot | null {
  const base = (tags['name:ja'] || tags.name || '').replace(/;/g, ' ').trim();
  if (base.length < 2) return null;
  const name = tags.branch && !base.includes(tags.branch) ? `${base} ${tags.branch}` : base;
  const closed =
    tags.disused || tags.abandoned || /^(closed|off)$/.test(tags.opening_hours ?? '');
  if (closed || tags.access === 'private' || tags.access === 'customers' || tags.min_age === '18')
    return null;
  if (ADULT.test(name) || CLOSED.test(name) || GONE.test(name)) return null;
  const kind = tags.leisure ?? tags.tourism ?? tags.amenity ?? tags.shop ?? '';
  if (NAME_RULES[kind] && !NAME_RULES[kind].test(name)) return null;
  if (kind === 'museum' && NOT_PUBLIC.test(name)) return null;
  if (['dentist', 'restaurant', 'cafe', 'parking'].includes(tags.amenity ?? '')) return null;

  const id = `${osmType.toLowerCase().charAt(0)}${osmId}`;
  return {
    id,
    name,
    lat: +lat.toFixed(5),
    lng: +lng.toFixed(5),
    tags: Object.fromEntries(KEEP_TAGS.filter((k) => tags[k]).map((k) => [k, tags[k]])),
  };
}

interface PostpassFeature {
  geometry: { coordinates: [number, number] };
  properties: { osm_type: string; osm_id: number; tags: Record<string, string> | string };
}

/** Postpass 응답(GeoJSON)을 정리된 장소 목록으로 바꾼다 */
export function parsePostpass(json: { features?: PostpassFeature[] }): RawOsmSpot[] {
  const spots: RawOsmSpot[] = [];
  for (const { geometry, properties } of json.features ?? []) {
    const tags =
      typeof properties.tags === 'string' ? JSON.parse(properties.tags) : properties.tags;
    const spot = toRawSpot(
      properties.osm_type,
      properties.osm_id,
      geometry.coordinates[1],
      geometry.coordinates[0],
      tags ?? {}
    );
    if (spot) spots.push(spot);
  }
  return spots;
}
