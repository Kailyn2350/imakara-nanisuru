import { describe, expect, it } from 'vitest';
import type { PlaceItem, RecommendRequest } from '../types/place';
import { getJstNow } from '../utils/openingHours';
import { isAffiliateLink } from '../utils/affiliate';
import { matchesSelectedGenre, rankPlaces } from '../utils/scoring';
import { buildHotPepperParams, normalizeHotPepperShop, type HotPepperShop } from './hotpepper';
import snapshot from '../data/osmSpots.json';
import { classifyWikiSpot, isDefunctSpot, wikiImage } from './overpassSpots';

const shop = (overrides: Partial<HotPepperShop>): PlaceItem =>
  normalizeHotPepperShop(
    {
      id: 'x',
      name: 'テスト',
      lat: 35.658,
      lng: 139.7016,
      genre: { name: 'カフェ・スイーツ' },
      open: '月～日、祝日、祝前日: 00:00～翌0:00',
      ...overrides,
    },
    35.658,
    139.7016
  );

describe('normalizeHotPepperShop', () => {
  it('"営業していない"를 심야 영업으로 오인하지 않는다', () => {
    expect(shop({ midnight: '営業していない' }).tags).not.toContain('midnight');
    expect(shop({ midnight: '営業している' }).tags).toContain('midnight');
  });

  it('"なし ：…あり" 비고를 있음으로 오인하지 않는다', () => {
    const place = shop({ free_food: 'なし ：コース利用あり◎', non_smoking: '禁煙席なし' });
    expect(place.tags).not.toContain('tabehodai');
    expect(place.highlights).toBeUndefined();
  });

  it('예산 상한 이하인 가게에만 예산 태그를 붙인다', () => {
    expect(shop({ budget: { code: 'B010' } }).tags).toContain('budget_1500');
    expect(shop({ budget: { code: 'B001' } }).tags).not.toContain('budget_1500');
    expect(shop({ budget: { code: 'B001' } }).tags).toContain('budget_3000');
  });
});

it('심야 조건을 고르면 낮에도 심야 영업 가게만 요청한다', () => {
  const req: RecommendRequest = { lat: 1, lng: 1, selectedTags: ['midnight'], rangeCode: 3 };
  const options = { includeKeyword: true, includePrivateRoom: true };
  expect(buildHotPepperParams(req, 'k', 720, options).get('midnight')).toBe('1');
  expect(
    buildHotPepperParams({ ...req, selectedTags: [] }, 'k', 720, options).has('midnight')
  ).toBe(false);
});

it('닫힌 곳은 빼고, 카페를 고르면 시샤·PC방은 뒤로 보낸다', () => {
  const now = getJstNow(new Date('2026-12-16T12:51:00+09:00'));
  const ranked = rankPlaces(
    [
      shop({ id: 'closed', open: '月～金: 15:00～翌5:00' }),
      shop({ id: 'shisha', name: 'Shisha Cafe', private_room: 'あり', wifi: 'あり' }),
      shop({ id: 'cafe' }),
    ],
    { selectedTags: ['food_drink', 'cafe', 'private_room', 'wifi'], now }
  );
  expect(ranked.map((p) => p.id)).toEqual(['hp_cafe', 'hp_shisha']);
});

it('폐업·개업 전 시설을 위키백과 설명으로 걸러낸다', () => {
  expect(isDefunctSpot('札幌エスタは、北海道札幌市で営業していた複合商業施設である。')).toBe(true);
  expect(isDefunctSpot('渋谷区にある建設中の超高層ビル。')).toBe(true);
  expect(isDefunctSpot('北海道札幌市北区にあった複合商業施設。')).toBe(true);
  expect(isDefunctSpot('相鉄本多劇場（1988年12月開館 - 2014年11月30日閉館）は、')).toBe(true);
  expect(isDefunctSpot('JRタワーは、札幌駅の駅ビル型超高層複合商業ビル。')).toBe(false);
});

it('제휴 주소가 있으면 예약 링크를 감싸고 광고로 표시한다', () => {
  const raw = { id: 'x', name: 'x', lat: 1, lng: 1, urls: { pc: 'https://www.hotpepper.jp/strJ1/?vos=a' } };
  const base = 'https://ck.example.com/referral?sid=1&pid=2&vc_url=';
  const wrapped = normalizeHotPepperShop(raw as HotPepperShop, 1, 1, base);
  expect(wrapped.externalUrl).toBe(base + encodeURIComponent(raw.urls.pc));
  expect(isAffiliateLink(wrapped)).toBe(true);
  expect(isAffiliateLink(normalizeHotPepperShop(raw as HotPepperShop, 1, 1))).toBe(false);
});

it('놀러 갈 곳이 아닌 위키백과 문서는 추천하지 않는다', () => {
  const ok = (title: string, extract: string) => classifyWikiSpot(title, extract).isRelevant;
  expect(ok('池袋ミカド劇場', '東京都豊島区東池袋にあるストリップ劇場。')).toBe(false);
  expect(ok('西武の店舗一覧', '株式会社そごう・西武が運営する百貨店の店舗について解説する。')).toBe(false);
  expect(ok('港区立お台場学園', '東京都港区台場にある小中一貫教育校。')).toBe(false);
  expect(ok('新宿跨線橋', '東京都新宿区にある国道20号の跨線橋である。')).toBe(false);
  expect(ok('天橋立温泉', '京都府宮津市にある温泉。')).toBe(false);
  expect(ok('キャンパスプラザ京都', '京都市の学習施設。')).toBe(false);
  expect(ok('天神コア', '福岡市中央区天神において西日本鉄道が運営していたファッションビル。')).toBe(false);
  expect(ok('京都タワー', '京都府京都市下京区にある塔である。')).toBe(true);
  expect(ok('潮風公園', '東京都品川区東八潮にある都立公園。')).toBe(true);
  expect(ok('福岡三越', '福岡県福岡市中央区天神にある百貨店。')).toBe(true);
});

it('고른 장르와 다른 곳으로 억지로 채우지 않는다', () => {
  const park = { ...shop({}), tags: ['walk_view', 'park_bench'] };
  expect(matchesSelectedGenre(park, ['friends', 'indoor_play', 'game'])).toBe(false);
  expect(matchesSelectedGenre(park, ['walk_view', 'park_bench'])).toBe(true);
  expect(matchesSelectedGenre(park, ['walk_view'])).toBe(true);
});

it('영업시간을 모르는 상업시설은 밤에 추천하지 않는다', () => {
  const mall: PlaceItem = {
    ...shop({}),
    source: 'osm_overpass',
    tags: ['indoor_play', 'browse'],
    openHoursText: '営業時間・開放時間は公式情報をご確認ください',
  };
  const at = (time: string) =>
    rankPlaces([mall], {
      selectedTags: ['indoor_play', 'browse'],
      now: getJstNow(new Date(`2026-12-16T${time}:00+09:00`)),
    }).length;
  expect(at('14:00')).toBe(1);
  expect(at('22:00')).toBe(0);
});

it('위키미디어 공용 사진만 쓰고 파일 페이지를 함께 준다', () => {
  expect(
    wikiImage('https://upload.wikimedia.org/wikipedia/commons/thumb/0/0a/A_01.jpg/800px-A_01.jpg')
      .imageCreditUrl
  ).toBe('https://commons.wikimedia.org/wiki/File:A_01.jpg');
  expect(wikiImage('https://upload.wikimedia.org/wikipedia/ja/1/1a/B.jpg').imageUrl).toBeNull();
});

it('저장해 둔 지도 데이터에 성인·폐업 시설이 없다', () => {
  const bad = /ストリップ|パチンコ|光音座|駅前ロマン|スカイガーデン|天神コア/;
  expect(snapshot.filter((s) => bad.test(s.name))).toEqual([]);
  expect(snapshot.length).toBeGreaterThan(500);
});

it('대형 온천과 동네 목욕탕을 구분하고, 폐업·숙박객 전용 시설은 뺀다', async () => {
  const { toRawSpot } = await import('./osmFilters');
  expect(toRawSpot('node', 1, 35, 139, { name: '横浜みなとみらい;万葉倶楽部', amenity: 'public_bath' })?.name).toBe(
    '横浜みなとみらい 万葉倶楽部'
  );
  expect(toRawSpot('node', 2, 35, 139, { name: '銀泉湯(廃業)', amenity: 'public_bath' })).toBeNull();
  expect(toRawSpot('node', 3, 35, 139, { name: '〇〇ホテル宿泊客専用大浴場', amenity: 'public_bath' })).toBeNull();
  expect(toRawSpot('node', 4, 35, 139, { name: 'ホテルジム', leisure: 'sauna' })).toBeNull();
});
