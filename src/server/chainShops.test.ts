import { describe, expect, it } from 'vitest';
import photos from '../data/chainPhotos.json';
import { brandInText, brandOf, CHAIN_BRANDS } from '../utils/chainBrands';
import { getJstNow } from '../utils/openingHours';
import { rankPlaces } from '../utils/scoring';
import { toPlans } from './aiGuide';
import { findChains, lookupChainShop } from './chainShops';
import { lookupPlace } from './placeLookup';

const noon = getJstNow(new Date('2026-12-22T03:30:00Z')); // 화요일 12:30
const late = getJstNow(new Date('2026-12-22T15:00:00Z')); // 0:00
const find = (tags: string[], now = noon, at = { lat: 35.658, lng: 139.7016 }) =>
  findChains({ ...at, selectedTags: ['food_drink', ...tags], rangeCode: 3 }, now);

describe('체인점', () => {
  it('이름으로 브랜드를 알아본다', () => {
    expect(brandOf('Burger King')?.id).toBe('burgerking');
    expect(brandOf('松屋 渋谷店')?.id).toBe('matsuya');
    expect(brandOf('カレーハウスＣｏＣｏ壱番屋')?.id).toBe('cocoichi');
    expect(brandOf('Bistro Gastro')).toBeUndefined();
    expect(brandOf('小松屋')).toBeUndefined();
    expect(brandInText('버거킹 먹고 싶어')?.id).toBe('burgerking');
    expect(brandInText('ココイチ行きたい')?.id).toBe('cocoichi');
    expect(brandInText('배부르게 먹고 싶어')).toBeUndefined();
  });

  it('고른 음식·예산에 맞는 체인만, 브랜드마다 한 곳씩 찾는다', async () => {
    const burgers = await find(['meal', 'burger', 'chain']);
    expect(burgers.length).toBeGreaterThan(2);
    expect(burgers.every((p) => p.tags.includes('burger') && p.distanceMeters <= 1000)).toBe(true);
    const brands = burgers.map((p) => p.nameEn);
    expect(new Set(brands).size).toBe(brands.length);
    const cheap = await find(['meal', 'budget_1500']);
    expect(cheap.length).toBeGreaterThan(4);
    expect(cheap.every((p) => p.tags.includes('budget_1500') && p.tags.includes('meal'))).toBe(
      true
    );
    const yakiniku = await find(['meal', 'yakiniku_only', 'cuisine_korean_yakiniku', 'chain']);
    expect(yakiniku.every((p) => p.category === '焼肉')).toBe(true);
  });

  it('데이트나 숨은 가게를 찾을 때는 넣지 않는다', async () => {
    expect(await find(['meal', 'couple'])).toEqual([]);
    expect(await find(['meal', 'local_shop'])).toEqual([]);
    expect(await find(['bar'])).toEqual([]);
    expect((await find(['meal', 'friends'])).length).toBe(5);
  });

  it('친구끼리면 체인점을 네 곳에 한 곳쯤 섞는다', async () => {
    const chains = await find(['meal', 'friends']);
    const others = Array.from({ length: 30 }, (_, i) => ({
      ...chains[0],
      id: `hp_${i}`,
      name: `お店${i}`,
      source: 'hotpepper' as const,
      tags: ['food_drink', 'meal', 'friends'],
    }));
    const ranked = rankPlaces([...chains, ...others], {
      selectedTags: ['food_drink', 'meal', 'friends'],
      now: noon,
    });
    const at = ranked.flatMap((p, i) => (p.id.startsWith('chain_') ? [i] : []));
    expect(at).toEqual([2, 6, 10, 14, 18]);
  });

  it('밤에는 영업시간을 아는 가게만 권한다', async () => {
    const places = await find(['meal', 'chain'], late);
    expect(places.length).toBeGreaterThan(0);
    expect(places.every((p) => !p.openHoursText.includes('ご確認ください'))).toBe(true);
  });

  it('가게 이름을 직접 적으면 그 체인을 찾는다', async () => {
    const [plan] = toPlans({ plans: [{ genre: 'meal', extras: ['local_shop'] }] }, [
      { question: '', answer: '버거킹 가고 싶어' },
    ]);
    expect(plan.tags).toEqual(['food_drink', 'meal', 'burger', 'chain', 'brand_burgerking']);
    const places = await find(plan.tags.slice(1));
    expect(places.length).toBeGreaterThan(0);
    expect(places.every((p) => p.nameKo === '버거킹')).toBe(true);
  });

  it('요리를 콕 집으면 그 요리만 찾는다', async () => {
    const plans = (answer: string) =>
      toPlans(
        {
          plans: [
            {
              genre: 'meal',
              style: 'cuisine_japanese',
              extras: ['chain', 'budget_1500'],
            },
          ],
        },
        [{ question: '', answer }]
      )[0].tags;
    expect(plans('手軽な回転寿司チェーン')).toContain('dish_sushi');
    expect(plans('お寿司や和食')).not.toContain('dish_sushi');
    const places = await find(plans('회전초밥 먹고 싶어').slice(1));
    expect(places.length).toBeGreaterThan(0);
    expect(places.every((p) => p.category === '回転寿司')).toBe(true);
  });

  it('사진은 아는 브랜드에만, 작가와 라이선스를 함께 붙인다', async () => {
    const ids = new Set(CHAIN_BRANDS.map((b) => b.id));
    for (const [id, photo] of Object.entries(photos)) {
      expect(ids.has(id)).toBe(true);
      expect(photo.url).toMatch(/^https:\/\/(thumb|upload)\.wikimedia\.org\//);
      expect(photo.credit).toMatch(/ \/ (CC0|CC BY|Public domain)/);
      expect(photo.page).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    }
    const [burgerKing] = await find(['meal', 'burger', 'chain', 'brand_burgerking']);
    expect(burgerKing.imageUrl).toBe(photos.burgerking.url);
  });

  it('공유 링크로 다시 찾는다', async () => {
    const [place] = await find(['meal', 'chain']);
    const id = place.id.replace('chain_', '');
    expect((await lookupChainShop(id))?.name).toBe(place.name);
    expect(await lookupPlace(new URLSearchParams(`chain=${id}`), {})).toMatchObject({
      shared: true,
    });
  });
});
