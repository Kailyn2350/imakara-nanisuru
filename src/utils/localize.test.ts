import { describe, expect, it, vi } from 'vitest';

async function load(locale: 'ko' | 'en') {
  vi.resetModules();
  vi.doMock('./i18n', async (orig) => ({
    ...(await orig<typeof import('./i18n')>()),
    getLocale: () => locale,
  }));
  return import('./localize');
}

const base = {
  source: 'osm_overpass' as const,
  imageUrl: null,
  lat: 35,
  lng: 139,
  distanceMeters: 300,
  walkingMinutes: 4,
  tags: ['relax'],
};

describe('localizePlace', () => {
  it('지도 데이터 장소: 카테고리·설명·가격을 번역하고 일본어 이름을 남긴다', async () => {
    const { localizePlace } = await load('en');
    const p = localizePlace({
      ...base,
      id: 'osm_x',
      name: 'テスト湯',
      nameEn: 'Test Bath',
      category: '銭湯・サウナ',
      description: '地元の人に親しまれるお風呂屋さん。',
      budgetText: '〜1,000円目安',
      openHoursText: '15:00〜23:00',
    });
    expect(p.name).toBe('Test Bath');
    expect(p.originalName).toBe('テスト湯');
    expect(p.category).toBe('Sento (bathhouse) · Sauna');
    expect(p.description).toMatch(/bathhouse/);
    expect(p.budgetText).toBe('up to ¥1,000 (approx.)');
  });

  it('직접 고른 장소는 준비한 번역을 쓴다 (한국어)', async () => {
    const { localizePlace, localizeHours } = await load('ko');
    const p = localizePlace({
      ...base,
      source: 'curated_spot',
      id: 'spot_minatomirai_manyo',
      name: '横浜みなとみらい 万葉倶楽部',
      category: '温泉・スパ',
      description: '…',
      budgetText: '大人3,500円',
      openHoursText: '24時間営業',
    });
    expect(p.name).toBe('요코하마 미나토미라이 만요쿠라부');
    expect(p.hoursLabel).toMatch(/24시간/);
    expect(localizeHours('月〜金: 17:00〜翌2:00（定休日：日）')).toBe(
      '월~금: 17:00~익일 2:00 (정기 휴일:일)',
    );
  });

  it('핫페퍼 가격의 일본어 보충 설명은 뺀다', async () => {
    const { localizePlace } = await load('en');
    const p = localizePlace({
      ...base,
      source: 'hotpepper',
      id: 'hp_1',
      name: '鳥ごころ',
      category: '居酒屋',
      description: '焼き鳥食べ放題！',
      budgetText: '2480円（全席半個室で焼き鳥食べ放題）',
      openHoursText: '',
      highlights: ['飲み放題あり'],
    });
    expect(p.budgetText).toBe('¥2480');
    expect(p.description).toBe('Izakaya nearby. See the details page for the menu and booking.');
    expect(p.highlights).toEqual(['All-you-can-drink']);
  });
});
