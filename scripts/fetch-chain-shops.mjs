// 주요 지역의 체인점을 OpenStreetMap에서 받아 src/data/chainShops.json 으로 저장한다.
// 사용법: node scripts/fetch-chain-shops.mjs  (Node 22.18 이상. 몇 달에 한 번 다시 실행해 갱신)
import fs from 'node:fs/promises';
import { buildChainsSql, parseChains } from '../src/utils/chainBrands.ts';

const presets = JSON.parse(await fs.readFile('src/data/presets.json', 'utf-8'));
const shops = new Map();
for (const { id, lat, lng } of presets) {
  const res = await fetch('https://postpass.geofabrik.de/api/interpreter', {
    method: 'POST',
    headers: { 'User-Agent': 'ImakaraNanisuruApp/1.0 (https://imakarago.com)' },
    body: new URLSearchParams({ data: buildChainsSql(lat, lng, 3000) }), // chainShops.ts 의 SNAPSHOT_RADIUS 와 같게
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`${id}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  const found = parseChains(await res.json());
  for (const shop of found) shops.set(shop[0], shop);
  console.log(`${id}: ${found.length}건`);
  await new Promise((r) => setTimeout(r, 1000));
}
const lines = [...shops.values()].map((s) => JSON.stringify(s));
await fs.writeFile('src/data/chainShops.json', `[\n${lines.join(',\n')}\n]\n`, 'utf-8');
console.log(`저장: ${lines.length}건`);
