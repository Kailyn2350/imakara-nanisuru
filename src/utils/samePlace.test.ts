import { expect, it } from 'vitest';
import spots from '../data/spots.json';
import osm from '../data/osmSpots.json';
import { isSamePlace } from './samePlace';

const curated = (id: string) => spots.find((s) => s.name.startsWith(id))!;
const osmNear = (id: string) =>
  osm.filter((o) => isSamePlace(curated(id), o)).map((o) => o.name);

it('표기가 달라도 같은 장소면 중복으로 본다', () => {
  expect(osmNear('東京都庁')).toEqual(
    expect.arrayContaining(['東京都庁展望室 南', '東京都庁展望室 北'])
  );
  expect(osmNear('代官山 蔦屋書店')).toEqual(['蔦屋書店 代官山']);
  expect(osmNear('SHIBUYA SKY')).toEqual(['渋谷スカイ']);
  expect(osmNear('横浜ブルク13')).toEqual(['横浜ブルク13']);
});

it('큰 공원은 중심 좌표가 떨어져 있어도 같은 곳으로 본다', () => {
  expect(osmNear('代々木公園')).toEqual(
    expect.arrayContaining(['YOYOGI Park 都立代々木公園', '代々木公園'])
  );
});

it('가까이 있는 다른 장소는 남긴다', () => {
  expect(osmNear('サンシャイン60')).toEqual([]);
  expect(osmNear('ジュンク堂書店')).toEqual(['ジュンク堂書店 池袋本店']);
});

it('이름이 같아도 멀리 있으면 다른 곳이다', () => {
  const a = { name: '中央公園', lat: 35.69, lng: 139.69 };
  expect(isSamePlace(a, { ...a, lat: 35.7 })).toBe(false);
});
