import fs from 'node:fs/promises';
import path from 'node:path';

const SPOTS_PATH = path.resolve(process.cwd(), 'src/data/spots.json');

// 스팟 ID별 정확한 일본어 위키피디아 문서명 매핑
const WIKI_TITLES = {
  spot_yokohama_rinko_park: '臨港パーク',
  spot_yokohama_osanbashi: '大さん橋',
  spot_yokohama_zounohana: '象の鼻パーク',
  spot_yokohama_akarenga: '横浜赤レンガ倉庫',
  spot_yokohama_yamashita_park: '山下公園',
  spot_yokohama_minatonomieru: '港の見える丘公園',
  spot_yokohama_kishamichi: '汽車道',
  spot_yokohama_bayquarter_deck: '横浜ベイクォーター',
  spot_yokohama_skygarden: '横浜ランドマークタワー',
  spot_yokohama_motomachi: '元町_(横浜市)',
  spot_yokohama_noge_stroll: '野毛町',
  spot_yokohama_asobuild: 'アソビル',
  spot_yokohama_world_porters: '横浜ワールドポーターズ',
  spot_yokohama_burg13: 'コレットマーレ',
  spot_yokohama_markis: 'MARK_IS_みなとみらい',
  spot_yokohama_museum: '横浜美術館',
  spot_yokohama_newoman_roof: 'JR横浜タワー',
  spot_yokohama_round1_west: '横浜駅',
  spot_tokyo_miyashita_park: 'MIYASHITA_PARK',
  spot_tokyo_yoyogi_park: '代々木公園',
  spot_tokyo_okushibu_stroll: '神山町_(渋谷区)',
  spot_tokyo_daikanyama_tsutaya: '代官山T-SITE',
  spot_tokyo_shibuya_parco: '渋谷パルコ',
  spot_tokyo_shibuya_sky: '渋谷スクランブルスクエア',
  spot_tokyo_tocho_observatory: '東京都庁舎',
  spot_tokyo_shinjuku_gyoen: '新宿御苑',
  spot_tokyo_shinjuku_wald9: '新宿バルト9',
  spot_tokyo_kabukicho_tower: '東急歌舞伎町タワー',
  spot_tokyo_minami_ikebukuro_park: '南池袋公園',
  spot_tokyo_sunshine_tenbou: 'サンシャイン60',
  spot_tokyo_ikebukuro_junku: 'ジュンク堂書店',
  spot_tokyo_odaiba_beach: 'お台場海浜公園',
  spot_tokyo_toyosu_gururi: '豊洲ぐるり公園',
  spot_tokyo_divercity_round1: 'ダイバーシティ東京',
  spot_tokyo_kitte_garden: 'JPタワー',
  spot_tokyo_maruzen_oazo: '丸の内オアゾ',
};

async function fetchWikiImage(title) {
  const url =
    `https://ja.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}` +
    `&prop=pageimages&format=json&pithumbsize=960&redirects=1`;

  const res = await fetch(url, {
    headers: { 'User-Agent': 'ImakaraNanisuruMVP/1.0 (https://example.com)' },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const pages = data?.query?.pages;
  if (!pages) return null;
  const firstPage = Object.values(pages)[0];
  return firstPage?.thumbnail?.source ?? null;
}

async function main() {
  const raw = await fs.readFile(SPOTS_PATH, 'utf-8');
  const spots = JSON.parse(raw);

  let updated = 0;
  for (const spot of spots) {
    const title = WIKI_TITLES[spot.id] ?? spot.name;
    try {
      const imgUrl = await fetchWikiImage(title);
      if (imgUrl) {
        spot.imageUrl = imgUrl;
        updated++;
        console.log(`OK   ${spot.id} -> ${imgUrl}`);
      } else {
        console.log(`NONE ${spot.id} (${title})`);
      }
    } catch (err) {
      console.log(`ERR  ${spot.id}: ${err.message}`);
    }
  }

  await fs.writeFile(SPOTS_PATH, JSON.stringify(spots, null, 2) + '\n', 'utf-8');
  console.log(`\nDone! Updated ${updated}/${spots.length} spots with Wikipedia images.`);
}

main();
