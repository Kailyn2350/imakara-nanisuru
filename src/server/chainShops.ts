import type { PlaceItem, RecommendRequest } from '../types/place';
import presets from '../data/presets.json';
import photos from '../data/chainPhotos.json';
import snapshot from '../data/chainShops.json';
import {
  brandOf,
  brandTag,
  DISHES,
  buildChainsSql,
  parseChains,
  type ChainBrand,
  type ChainRow,
} from '../utils/chainBrands';
import { calculateDistanceMeters, estimateWalkingMinutes } from '../utils/location';
import { canVisitNow, getJstNow, getOpenStatus, osmHoursToJapanese } from '../utils/openingHours';
import { POSTPASS_URL, buildSpotByIdSql } from './osmFilters';

const rows = snapshot as unknown as ChainRow[];
/** 미리 받아 둔 데이터가 덮는 범위 (scripts/fetch-chain-shops.mjs 와 같게) */
const SNAPSHOT_RADIUS = 3000;
const RANGE_METERS: Record<number, number> = {
  2: 500,
  3: 1000,
  4: 2000,
  5: 3000,
};

/** 체인점으로는 채울 수 없거나, 충족하는지 알 수 없는 조건 */
const NOT_FOR_CHAINS = [
  'local_shop',
  'hidden',
  'quiet',
  'less_crowded',
  'private_room',
  'nomihodai',
  'izakaya_sake',
  'cafe_night',
  'outlet',
  'wifi',
  'card_ok',
  'smoking_ok',
  'study_work',
  'bar',
];
const GENRES = ['meal', 'cafe', 'izakaya'];
const isStyle = (tag: string) =>
  tag.startsWith('cuisine_') || ['burger', 'curry', 'tabehodai', 'cafe_sweets'].includes(tag);

function fits(brand: ChainBrand, tags: string[]): boolean {
  const { genre, styles, maxYen } = brand.kind;
  const wantedGenre = GENRES.find((g) => tags.includes(g));
  if (wantedGenre && wantedGenre !== genre) return false;
  if (tags.includes('yakiniku_only') && !styles.includes('yakiniku_only')) return false;
  // 요리를 콕 집었으면 예산보다 요리를 먼저 맞춘다 (초밥·샤부샤부는 1,500엔을 조금 넘는다)
  const dish = DISHES.find(({ tag }) => tags.includes(tag));
  if (dish) return dish.category.test(brand.kind.category);
  const wantedStyles = tags.filter(isStyle);
  if (wantedStyles.length > 0 && !wantedStyles.some((tag) => styles.includes(tag))) return false;
  if (tags.includes('tabehodai') && !styles.includes('tabehodai')) return false;
  const budget = tags.find((tag) => tag.startsWith('budget_'))?.slice(7);
  return !Number(budget) || maxYen <= Number(budget);
}

/** 몇 곳까지 섞을지: 체인점·저렴한 곳을 원하면 넉넉히, 데이트면 넣지 않는다 */
function howMany(tags: string[]): number {
  if (tags.includes('chain') || tags.includes('budget_1500')) return 8;
  if (tags.includes('couple')) return 0;
  return ['friends', 'group', 'solo'].some((tag) => tags.includes(tag)) ? 5 : 3;
}

function toPlace(row: ChainRow, brand: ChainBrand, lat: number, lng: number): PlaceItem {
  const [id, name, placeLat, placeLng, hours] = row;
  const { kind } = brand;
  // 브랜드마다 한 장씩 고른 위키미디어 사진 (다른 지점이나 메뉴일 수 있어 화면에 밝힌다)
  const photo = (photos as Record<string, { url: string; credit: string; page: string }>)[brand.id];
  const distanceMeters = calculateDistanceMeters(lat, lng, placeLat, placeLng);
  return {
    id: `chain_${id}`,
    source: 'osm_overpass',
    name,
    nameKo: brand.ko,
    nameEn: brand.en,
    category: kind.category,
    description: '全国にあるおなじみのチェーン店。ひとりでも友達とでも気軽に入れます。',
    imageUrl: photo?.url ?? null,
    imageCredit: photo?.credit,
    imageCreditUrl: photo?.page,
    lat: placeLat,
    lng: placeLng,
    distanceMeters,
    walkingMinutes: estimateWalkingMinutes(distanceMeters),
    budgetText: kind.budget,
    openHoursText:
      (hours && osmHoursToJapanese(hours)?.replace('24時間開放', '24時間営業')) ||
      '営業時間はお店にご確認ください',
    tags: [
      'food_drink',
      kind.genre,
      'chain',
      brandTag(brand),
      ...DISHES.filter((d) => d.category.test(kind.category)).map((d) => d.tag),
      ...kind.styles,
      ...[1500, 3000, 5000]
        .filter((limit) => kind.maxYen <= limit)
        .map((limit) => `budget_${limit}`),
    ],
  };
}

async function queryChains(sql: string, timeoutMs: number): Promise<ChainRow[]> {
  const res = await fetch(POSTPASS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'User-Agent': 'ImakaraNanisuruApp/1.0 (https://imakarago.com)',
    },
    body: new URLSearchParams({ data: sql }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Postpass status ${res.status}`);
  return parseChains(await res.json());
}

/** 조건에 맞고 지금 갈 수 있는 체인점. 브랜드마다 한 곳씩, 못 찾으면 빈 배열 */
export async function findChains(req: RecommendRequest, now = getJstNow()): Promise<PlaceItem[]> {
  const tags = req.selectedTags;
  const wantedBrand = tags.find((tag) => tag.startsWith('brand_'));
  const max = howMany(tags);
  if (!tags.includes('food_drink') || max === 0) return [];
  if (!wantedBrand && NOT_FOR_CHAINS.some((tag) => tags.includes(tag))) return [];

  // 가게를 콕 집었으면 조금 멀어도 찾아 준다
  const radius = wantedBrand ? 3000 : (RANGE_METERS[req.rangeCode] ?? 1000);
  const covered = presets.some(
    (p) =>
      calculateDistanceMeters(req.lat, req.lng, p.lat, p.lng) + Math.min(radius, 1500) <=
      SNAPSHOT_RADIUS
  );
  const shops = covered
    ? rows
    : await queryChains(buildChainsSql(req.lat, req.lng, radius, 600), 3500).catch(
        (): ChainRow[] => []
      );

  const found: { place: PlaceItem; brand: ChainBrand; order: number }[] = [];
  for (const shop of shops) {
    // 멀리 있는 곳은 이름을 살펴보기 전에 거른다
    if (Math.abs(shop[2] - req.lat) > 0.03 || Math.abs(shop[3] - req.lng) > 0.04) continue;
    const brand = brandOf(shop[1]);
    if (!brand) continue;
    if (wantedBrand ? brandTag(brand) !== wantedBrand : !fits(brand, tags)) continue;
    const place = toPlace(shop, brand, req.lat, req.lng);
    if (place.distanceMeters > radius) continue;
    const status = getOpenStatus(place.openHoursText, now);
    if (!canVisitNow(status, place.walkingMinutes)) continue;
    // 영업시간을 모르는 가게는 이른 아침과 늦은 밤에는 권하지 않는다
    const hour = Math.floor(now.minutes / 60);
    if (status.state === 'unknown' && (tags.includes('midnight') || hour < 11 || hour >= 21))
      continue;
    // 영업시간을 아는 곳을 먼저, 늘 같은 순서가 되지 않게 조금 섞는다
    const order = place.distanceMeters + (status.state === 'unknown' ? 400 : 0);
    found.push({ place, brand, order });
  }
  found.sort((a, b) => a.order - b.order);
  if (wantedBrand) {
    const close = found.filter((f) => f.place.distanceMeters <= 1500);
    return (close.length > 0 ? close : found).slice(0, 4).map((f) => f.place);
  }

  const nearest = found.filter((f, i) => found.findIndex((o) => o.brand === f.brand) === i);
  return nearest
    .map((f) => ({ ...f, order: f.order + Math.random() * 400 }))
    .sort((a, b) => a.order - b.order)
    .slice(0, max)
    .map((f) => f.place);
}

/** 공유 링크의 번호(n123 등)로 체인점 하나를 찾는다 */
export async function lookupChainShop(id: string): Promise<PlaceItem | null> {
  const shop = rows.find((r) => r[0] === id) ?? (await queryChains(buildSpotByIdSql(id), 6000))[0];
  const brand = shop && brandOf(shop[1]);
  return brand ? toPlace(shop, brand, shop[2], shop[3]) : null;
}
