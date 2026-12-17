// 주요 지역의 놀거리·공원을 OpenStreetMap에서 받아 src/data/osmSpots.json 으로 저장한다.
// 걸러내는 규칙은 src/server/osmFilters.ts 와 같다.
// 사용법: node scripts/fetch-osm-spots.mjs  (Node 22.18 이상. 몇 달에 한 번 다시 실행해 갱신)
import fs from 'node:fs/promises';
import { POSTPASS_URL, buildSpotsSql, parsePostpass } from '../src/server/osmFilters.ts';

const OUT = 'src/data/osmSpots.json';
const RADIUS = 3000; // overpassSpots.ts 의 SNAPSHOT_RADIUS 와 같게
const presets = JSON.parse(await fs.readFile('src/data/presets.json', 'utf-8'));
const spots = new Map();

for (const { id, lat, lng } of presets) {
  const res = await fetch(POSTPASS_URL, {
    method: 'POST',
    headers: { 'User-Agent': 'ImakaraNanisuruApp/1.0 (https://imakarago.com)' },
    body: new URLSearchParams({ data: buildSpotsSql(lat, lng, RADIUS, 3000) }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`${id}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  const found = parsePostpass(await res.json());
  for (const spot of found) spots.set(spot.id, spot);
  console.log(`${id}: ${found.length}건`);
  await new Promise((r) => setTimeout(r, 1500));
}

const lines = [...spots.values()].map((s) => JSON.stringify(s));
await fs.writeFile(OUT, `[\n${lines.join(',\n')}\n]\n`, 'utf-8');
console.log(`저장: ${lines.length}건`);
