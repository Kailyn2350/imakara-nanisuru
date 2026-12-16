// 주요 지역의 놀거리·공원을 OpenStreetMap에서 받아 src/data/osmSpots.json 으로 저장한다.
// 공개 Overpass 서버는 자주 과부하가 걸리므로, 프리셋 지역은 이 파일을 먼저 쓴다.
// 사용법: node scripts/fetch-osm-spots.mjs  (몇 달에 한 번 다시 실행해 갱신)
import fs from 'node:fs/promises';

const SERVER = 'https://postpass.geofabrik.de/api/interpreter';
const OUT = 'src/data/osmSpots.json';
const RADIUS = 1500;
const MIN_PARK_AREA = 4000; // ㎡. 동네 놀이터는 뺀다
const KEEP = ['leisure', 'amenity', 'shop', 'tourism', 'opening_hours', 'website', 'fee'];

// 성인 시설과 사행성 업소
const ADULT = /ストリップ|パチンコ|スロット|アダルト|DVD|個室ビデオ|雀荘|麻雀|信長書店|光音座|駅前パレス|駅前ロマン|サントロペ|日活|シネロマン|国際劇場|^有料拝観エリア$/;
// 지도에는 남아 있지만 문을 닫았거나 이름이 바뀐 곳
const CLOSED =
  /スカイガーデン|オービィ横浜|横浜ニューテアトル|^Cinemarise|^Uplink|シネマカリテ|丸の内TOEI|クラブセガ|アドアーズ|ビックロ|天神コア|名鉄百貨店|仙台フォーラス|心斎橋(?:オーパ|OPA)|とらのあな 横浜/i;
// 태그가 잘못 붙기 쉬운 종류는 이름까지 확인한다
const NAME_RULES = {
  amusement_arcade: /タイトー|GiGO|ナムコ|namco|ラウンドワン|ROUND1|ゲーセン|ゲーム|Game|Silver Ball|射的|Sports Land|ハイテクランド|モーリー|UFO|ME TOKYO/i,
  museum: /美術館|博物館|ミュージアム|MUSEUM|科学館|記念館|資料館|水族館|未来館|工場|技術館|トリックアート|マダム・タッソー|時計台/i,
  viewpoint: /展望|タワー|空中庭園|ヴィーナスブリッジ|渋谷スカイ|observatory/i,
  department_store: /^(?!.*(?:Can ?Do|肉横丁|ディスクユニオン|Keith|K-Star))/i,
};
const NOT_PUBLIC = /大学|研究所|画廊|ギャラリー|Gallery|宝物館/i;

const presets = JSON.parse(await fs.readFile('src/data/presets.json', 'utf-8'));
const spots = new Map();

for (const { id, lat, lng } of presets) {
  const dLat = RADIUS / 111_000;
  const dLng = dLat / Math.cos((lat * Math.PI) / 180);
  const sql = `SELECT osm_type, osm_id, tags, ST_PointOnSurface(geom) AS geom
    FROM postpass_pointpolygon
    WHERE geom && ST_MakeEnvelope(${lng - dLng},${lat - dLat},${lng + dLng},${lat + dLat},4326)
      AND tags ? 'name'
      AND (tags->>'leisure' IN ('amusement_arcade','bowling_alley','escape_game','trampoline_park')
        OR tags->>'amenity' IN ('karaoke_box','cinema')
        OR tags->>'tourism' IN ('museum','aquarium','viewpoint')
        OR tags->>'shop' IN ('books','mall','department_store')
        OR (tags->>'leisure' IN ('park','garden') AND ST_Area(geom::geography) > ${MIN_PARK_AREA}))`;
  const res = await fetch(SERVER, {
    method: 'POST',
    headers: { 'User-Agent': 'ImakaraNanisuruApp/1.0' },
    body: new URLSearchParams({ data: sql }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(`${id}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  const { features } = await res.json();

  for (const { geometry, properties } of features) {
    const tags = typeof properties.tags === 'string' ? JSON.parse(properties.tags) : properties.tags;
    const base = (tags['name:ja'] || tags.name).trim();
    const name = tags.branch && !base.includes(tags.branch) ? `${base} ${tags.branch}` : base;
    const closed = tags.disused || tags.abandoned || /^(closed|off)$/.test(tags.opening_hours ?? '');
    if (closed || tags.access === 'private' || tags.min_age === '18') continue;
    if (ADULT.test(name) || CLOSED.test(name)) continue;
    const kind = tags.leisure ?? tags.tourism ?? tags.amenity ?? tags.shop;
    if (NAME_RULES[kind] && !NAME_RULES[kind].test(name)) continue;
    if (kind === 'museum' && NOT_PUBLIC.test(name)) continue;
    if (['dentist', 'restaurant', 'cafe'].includes(tags.amenity)) continue;
    const key = `${properties.osm_type.toLowerCase()}${properties.osm_id}`;
    spots.set(key, {
      id: key,
      name,
      lat: +geometry.coordinates[1].toFixed(5),
      lng: +geometry.coordinates[0].toFixed(5),
      tags: Object.fromEntries(KEEP.filter((k) => tags[k]).map((k) => [k, tags[k]])),
    });
  }
  console.log(`${id}: ${features.length}건`);
  await new Promise((r) => setTimeout(r, 1500));
}

const lines = [...spots.values()].map((s) => JSON.stringify(s));
await fs.writeFile(OUT, `[\n${lines.join(',\n')}\n]\n`, 'utf-8');
console.log(`저장: ${lines.length}건`);
