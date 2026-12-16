// src/data/spots.json 의 위키미디어 사진마다 작가와 라이선스를 받아 적는다.
// 사진을 바꾼 뒤(fetch-wiki-images.mjs) 다시 실행한다.
import fs from 'node:fs/promises';

const PATH = 'src/data/spots.json';
const spots = JSON.parse(await fs.readFile(PATH, 'utf-8'));
const fileOf = (url) =>
  url?.match(/\/wikipedia\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?]+)/)?.[1];
const plain = (html = '') =>
  html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();

const files = spots.map((spot) => fileOf(spot.imageUrl));
const titles = files.filter(Boolean).map((file) => `File:${decodeURIComponent(file)}`);
const res = await fetch('https://commons.wikimedia.org/w/api.php', {
  method: 'POST',
  headers: { 'User-Agent': 'ImakaraNanisuruApp/1.0' },
  body: new URLSearchParams({
    action: 'query',
    format: 'json',
    prop: 'imageinfo',
    iiprop: 'extmetadata|url',
    titles: titles.join('|'), // 한 번에 50장까지
  }),
});
if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
const { query } = await res.json();
const normalized = new Map((query.normalized ?? []).map(({ from, to }) => [from, to]));
const pages = new Map(Object.values(query.pages).map((page) => [page.title, page]));

spots.forEach((spot, i) => {
  if (!files[i]) {
    if (spot.imageUrl) console.log(`확인 필요: ${spot.name} ${spot.imageUrl}`);
    return;
  }
  const title = `File:${decodeURIComponent(files[i])}`;
  const info = pages.get(normalized.get(title) ?? title)?.imageinfo?.[0];
  if (!info) return console.log(`없음: ${spot.name} ${title}`);
  const meta = info.extmetadata;
  const author = plain(meta.Attribution?.value || meta.Artist?.value) || '作者不明';
  spot.imageCredit = `${author} / ${plain(meta.LicenseShortName?.value)}`;
  spot.imageCreditUrl = info.descriptionurl;
  console.log(spot.name, '|', spot.imageCredit);
});
await fs.writeFile(PATH, JSON.stringify(spots, null, 2) + '\n', 'utf-8');
