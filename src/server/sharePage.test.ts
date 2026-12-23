import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PlaceItem } from '../types/place';
import { shareQuery, shareUrl } from '../utils/share';
import { buildSpotByIdSql } from './osmFilters';
import { lookupPlace } from './placeLookup';
import { isPreviewBot, isSharePath, shareHtml } from './sharePage';

const html = fs.readFileSync('index.html', 'utf8');
const place = (id: string, name = '店') => ({ id, name }) as PlaceItem;
const meta = (out: string, property: string) =>
  out.match(new RegExp(`<meta property="${property}" content="([^"]*)"`))?.[1];

describe('공유 링크', () => {
  it('장소 번호만 주소에 담는다', () => {
    expect(shareUrl(place('hp_J001234567'), 'ko')).toBe('https://imakarago.com/ko/s?hp=J001234567');
    expect(shareUrl(place('wiki_12'), 'ja')).toBe('https://imakarago.com/s?wiki=12');
    expect(shareQuery(place('spot_yokohama_rinko_park'))).toBe('spot=spot_yokohama_rinko_park');
    expect(shareQuery(place('osm_n123'))).toBe('osm=n123');
    expect(shareQuery(place('osm_relation_123'))).toBe('osm=r123');
    expect(shareQuery(place('unknown'))).toBeNull();
  });

  it('공유 주소만 골라낸다', () => {
    for (const path of ['/s', '/ko/s', '/en/s/']) expect(isSharePath(path)).toBe(true);
    for (const path of ['/', '/shibuya/', '/ja/s', '/ko/', '/s/x']) expect(isSharePath(path)).toBe(false);
  });

  it('미리보기 요청과 메신저 안에서 연 사람을 구분한다', () => {
    expect(isPreviewBot('facebookexternalhit/1.1;line-poker/1.0')).toBe(true);
    expect(isPreviewBot('facebookexternalhit/1.1; kakaotalk-scrap/1.0;')).toBe(true);
    expect(isPreviewBot('WhatsApp/2.23.20.0')).toBe(true);
    expect(isPreviewBot('Mozilla/5.0 (iPhone) Safari/604.1 Line/14.0.0')).toBe(false);
    expect(isPreviewBot('Mozilla/5.0 (Linux; Android 14) KAKAOTALK/10.4.5')).toBe(false);
    expect(isPreviewBot(null)).toBe(false);
  });

  it('언어에 맞는 제목·그림을 넣고 특수 문자를 막는다', () => {
    const url = new URL('https://imakarago.com/ko/s?hp=J001234567');
    const out = shareHtml(html, url, place('hp_J001234567', '"><script>$&'));
    expect(meta(out, 'og:title')).toBe('&quot;&quot;&gt;&lt;script&gt;$&amp;&quot; 어때?');
    expect(meta(out, 'og:image')).toBe('https://imakarago.com/share-ko.png');
    expect(meta(out, 'og:url')).toBe('https://imakarago.com/ko/s?hp=J001234567');
    expect(out).not.toContain('<script>$');
    expect(meta(shareHtml(html, new URL('https://x/s'), null), 'og:title')).toBe('今から、ここどう？');
  });

  it('번호로 장소를 찾고, 이상한 번호는 거른다', async () => {
    const find = (query: string) => lookupPlace(new URLSearchParams(query), {});
    const spot = await find('spot=spot_yokohama_rinko_park');
    expect(spot).toMatchObject({ name: '臨港パーク', shared: true, distanceMeters: 0 });
    expect(await find('osm=n3494267182')).toMatchObject({ name: '反町浴場' });
    expect(await find('spot=spot_none')).toBeNull();
    expect(await find("osm=n1' OR 1=1")).toBeNull();
    expect(await find('hp=../../x')).toBeNull();
    expect(await find('')).toBeNull();
    expect(() => buildSpotByIdSql("n1'")).toThrow();
  });
});
