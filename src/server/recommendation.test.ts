import { describe, expect, it } from 'vitest';
import type { PlaceItem, RecommendRequest } from '../types/place';
import { getJstNow } from '../utils/openingHours';
import { isAffiliateLink } from '../utils/affiliate';
import { rankPlaces } from '../utils/scoring';
import { buildHotPepperParams, normalizeHotPepperShop, type HotPepperShop } from './hotpepper';
import { isDefunctSpot } from './overpassSpots';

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
