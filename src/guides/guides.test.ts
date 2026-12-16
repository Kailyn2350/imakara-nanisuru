import { describe, expect, it } from 'vitest';
import presets from '../data/presets.json';
import { AREA_GUIDES } from './areas';
import { AREA_LINKS } from './links';
import { renderGuide, renderSitemap, walkMinutes } from './render';

describe('area guides', () => {
  it('제목·주소가 겹치지 않고 시작 지역이 실제로 있다', () => {
    expect(new Set(AREA_GUIDES.map((g) => g.slug)).size).toBe(AREA_GUIDES.length);
    expect(new Set(AREA_GUIDES.map((g) => g.title)).size).toBe(AREA_GUIDES.length);
    expect(AREA_LINKS).toEqual(AREA_GUIDES.map(({ slug, area }) => ({ slug, area })));
    const ids = presets.map((p) => p.id);
    for (const g of AREA_GUIDES) expect(ids).toContain(g.presetId);
  });

  it('페이지마다 자기 주소를 대표 주소로 쓰고 사이트맵에 들어간다', () => {
    const sitemap = renderSitemap();
    for (const g of AREA_GUIDES) {
      const url = `https://imakarago.com/${g.slug}/`;
      expect(renderGuide(g)).toContain(`<link rel="canonical" href="${url}" />`);
      expect(sitemap).toContain(`<loc>${url}</loc>`);
    }
  });

  it('역에서 걸어갈 수 있는 거리의 장소만 싣는다', () => {
    for (const s of AREA_GUIDES.flatMap((g) => g.spots)) {
      expect(walkMinutes(s), s.name).toBeLessThanOrEqual(30);
    }
  });
});
