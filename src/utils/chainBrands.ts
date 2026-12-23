/**
 * 전국 체인점 목록. 핫페퍼에는 이런 가게가 거의 없어 OpenStreetMap에서 찾는다.
 * 예산은 한 끼 기준의 대략적인 값이고, 화면에는 '目安'(정도)를 붙여 보여 준다.
 */
interface Kind {
  genre: 'meal' | 'cafe' | 'izakaya';
  category: string;
  styles: string[]; // 고른 음식 종류와 맞춰 볼 태그
  maxYen: number;
  budget: string;
}

const kind = (
  genre: Kind['genre'],
  category: string,
  styles: string[],
  maxYen: number,
  budget: string
): Kind => ({ genre, category, styles, maxYen, budget });

const YAKINIKU = ['cuisine_korean_yakiniku', 'yakiniku_only'];
const KINDS = {
  burger: kind('meal', 'ハンバーガー', ['burger'], 1500, '〜1,000円目安'),
  chicken: kind('meal', 'フライドチキン', ['burger'], 1500, '〜1,000円目安'),
  sandwich: kind('meal', 'サンドイッチ', ['burger'], 1500, '〜1,000円目安'),
  gyudon: kind('meal', '牛丼・定食', ['cuisine_japanese'], 1500, '〜1,000円目安'),
  teishoku: kind('meal', '定食', ['cuisine_japanese'], 1500, '〜1,500円目安'),
  katsu: kind('meal', 'とんかつ・定食', ['cuisine_japanese'], 1500, '〜1,000円目安'),
  noodles: kind('meal', 'うどん・そば', ['cuisine_japanese'], 1500, '〜1,000円目安'),
  curry: kind('meal', 'カレー', ['curry'], 1500, '〜1,500円目安'),
  sushi: kind('meal', '回転寿司', ['cuisine_japanese'], 3000, '1,500円〜目安'),
  shabu: kind('meal', 'しゃぶしゃぶ', ['cuisine_japanese', 'tabehodai'], 3000, '2,000円〜目安'),
  shabuDinner: kind(
    'meal',
    'しゃぶしゃぶ',
    ['cuisine_japanese', 'tabehodai'],
    5000,
    '3,000円〜目安'
  ),
  ramen: kind('meal', 'ラーメン', ['cuisine_chinese_ramen'], 1500, '〜1,500円目安'),
  chinese: kind('meal', '中華', ['cuisine_chinese_ramen'], 1500, '〜1,500円目安'),
  family: kind('meal', 'ファミレス', ['cuisine_italian'], 1500, '〜1,500円目安'),
  familyPlus: kind('meal', 'ファミレス', ['cuisine_italian'], 3000, '1,500円〜目安'),
  pasta: kind('meal', 'パスタ', ['cuisine_italian'], 3000, '1,000円〜目安'),
  yakinikuSolo: kind('meal', '焼肉', YAKINIKU, 3000, '1,000円〜目安'),
  yakiniku: kind('meal', '焼肉', YAKINIKU, 5000, '3,000円〜目安'),
  yakinikuBuffet: kind('meal', '焼肉', [...YAKINIKU, 'tabehodai'], 5000, '3,000円〜目安'),
  yakitori: kind('izakaya', '居酒屋', ['izakaya_beer'], 3000, '2,000円〜目安'),
  coffee: kind('cafe', 'カフェ', ['cafe_coffee'], 1500, '〜1,000円目安'),
  donut: kind('cafe', 'ドーナツ・カフェ', ['cafe_sweets'], 1500, '〜1,000円目安'),
} satisfies Record<string, Kind>;

export interface ChainBrand {
  id: string;
  kind: Kind;
  ja: string;
  ko: string;
  en: string;
  /** 지도에 적힌 이름을 알아보는 규칙 */
  match: string;
  /** 사용자가 직접 적을 때 쓰는 다른 이름 */
  alias?: string;
}

const row = (
  id: string,
  kindId: keyof typeof KINDS,
  ja: string,
  ko: string,
  en: string,
  match = ja,
  alias?: string
): ChainBrand => ({ id, kind: KINDS[kindId], ja, ko, en, match, alias });

export const CHAIN_BRANDS: ChainBrand[] = [
  row(
    'burgerking',
    'burger',
    'バーガーキング',
    '버거킹',
    'Burger King',
    'バーガーキング|Burger King'
  ),
  row(
    'mcdonalds',
    'burger',
    'マクドナルド',
    '맥도날드',
    "McDonald's",
    "マクドナルド|McDonald'?s",
    'マック|マクド|맥날|mcdonalds'
  ),
  row('mos', 'burger', 'モスバーガー', '모스버거', 'MOS Burger', 'モスバーガー|MOS Burger'),
  row('lotteria', 'burger', 'ロッテリア', '롯데리아', 'Lotteria', 'ロッテリア|Lotteria'),
  row('zetteria', 'burger', 'ゼッテリア', '젯테리아', 'Zetteria', 'ゼッテリア|Zetteria'),
  row(
    'freshness',
    'burger',
    'フレッシュネスバーガー',
    '프레쉬니스 버거',
    'Freshness Burger',
    'フレッシュネス'
  ),
  row('firstkitchen', 'burger', 'ファーストキッチン', '퍼스트 키친', 'First Kitchen'),
  row(
    'kfc',
    'chicken',
    'ケンタッキーフライドチキン',
    'KFC',
    'KFC',
    'ケンタッキー|^KFC',
    '켄터키|ケンタ'
  ),
  row('subway', 'sandwich', 'サブウェイ', '써브웨이', 'Subway', 'サブウェイ|^Subway', '서브웨이'),
  row('matsuya', 'gyudon', '松屋', '마츠야', 'Matsuya', '^松屋', '마쓰야'),
  row('yoshinoya', 'gyudon', '吉野家', '요시노야', 'Yoshinoya'),
  row('sukiya', 'gyudon', 'すき家', '스키야', 'Sukiya'),
  row('nakau', 'gyudon', 'なか卯', '나카우', 'Nakau'),
  row('matsunoya', 'katsu', '松のや', '마츠노야', 'Matsunoya'),
  row('katsuya', 'katsu', 'かつや', '카츠야', 'Katsuya', '^(とんかつ)?かつや'),
  row('fujisoba', 'noodles', '名代 富士そば', '후지소바', 'Fuji Soba', '富士そば'),
  row('yudetaro', 'noodles', 'ゆで太郎', '유데타로', 'Yudetaro'),
  row('hanamaru', 'noodles', 'はなまるうどん', '하나마루 우동', 'Hanamaru Udon'),
  row('marugame', 'noodles', '丸亀製麺', '마루가메 제면', 'Marugame Seimen'),
  row(
    'cocoichi',
    'curry',
    'CoCo壱番屋',
    '코코이치방야',
    'CoCo Ichibanya',
    '壱番屋',
    '코코이치|ココイチ|coco ?ichi'
  ),
  row('gogocurry', 'curry', 'ゴーゴーカレー', '고고카레', 'Go! Go! Curry'),
  row('ootoya', 'teishoku', '大戸屋', '오토야', 'Ootoya'),
  row('yayoiken', 'teishoku', 'やよい軒', '야요이켄', 'Yayoiken'),
  row('shabuyo', 'shabu', 'しゃぶ葉', '샤부요', 'Shabuyo', 'しゃぶ葉', '샤브요|샤부샤부요'),
  row('onyasai', 'shabuDinner', 'しゃぶしゃぶ温野菜', '온야사이', 'On-Yasai', '温野菜'),
  row('sushiro', 'sushi', 'スシロー', '스시로', 'Sushiro'),
  row('kurasushi', 'sushi', 'くら寿司', '쿠라스시', 'Kura Sushi'),
  row('hamazushi', 'sushi', 'はま寿司', '하마스시', 'Hamazushi'),
  row('kappasushi', 'sushi', 'かっぱ寿司', '갓파스시', 'Kappa Sushi'),
  row('uobei', 'sushi', '魚べい', '우오베이', 'Uobei'),
  row('ichiran', 'ramen', '一蘭', '이치란', 'Ichiran', '^(天然とんこつラーメン(専門店)?)?\\s*一蘭'),
  row('ippudo', 'ramen', '一風堂', '잇푸도', 'Ippudo'),
  row('tenkaippin', 'ramen', '天下一品', '텐카잇핀', 'Tenkaippin'),
  row('korakuen', 'ramen', '幸楽苑', '코라쿠엔 라멘', 'Korakuen Ramen'),
  row('ringerhut', 'ramen', 'リンガーハット', '링거헛', 'Ringer Hut'),
  row('hidakaya', 'chinese', '日高屋', '히다카야', 'Hidakaya'),
  row('ohsho', 'chinese', '餃子の王将', '교자노오쇼', 'Gyoza no Ohsho'),
  row('osakaohsho', 'chinese', '大阪王将', '오사카오쇼', 'Osaka Ohsho'),
  row('bamiyan', 'chinese', 'バーミヤン', '바미얀', 'Bamiyan'),
  row(
    'saizeriya',
    'family',
    'サイゼリヤ',
    '사이제리야',
    'Saizeriya',
    'サイゼリヤ',
    'サイゼ|사이제'
  ),
  row('gusto', 'family', 'ガスト', '가스토', 'Gusto', '(^|\\s)ガスト'),
  row('jonathans', 'family', 'ジョナサン', '조나단', "Jonathan's"),
  row('dennys', 'family', 'デニーズ', '데니즈', "Denny's"),
  row('cocos', 'family', 'ココス', '코코스', "COCO'S", '^ココス'),
  row('donkey', 'family', 'びっくりドンキー', '빗쿠리 동키', 'Bikkuri Donkey'),
  row('royalhost', 'familyPlus', 'ロイヤルホスト', '로얄호스트', 'Royal Host'),
  row('jollypasta', 'pasta', 'ジョリーパスタ', '졸리파스타', 'Jolly Pasta'),
  row('capricciosa', 'pasta', 'カプリチョーザ', '카프리초자', 'Capricciosa'),
  row('yakinikulike', 'yakinikuSolo', '焼肉ライク', '야키니쿠 라이크', 'Yakiniku Like'),
  row('gyukaku', 'yakiniku', '牛角', '규카쿠', 'Gyu-Kaku', '^(炭火焼肉(酒家)?)?\\s*牛角'),
  row('anrakutei', 'yakiniku', '安楽亭', '안라쿠테이', 'Anrakutei'),
  row('yakinikuking', 'yakinikuBuffet', '焼肉きんぐ', '야키니쿠 킹', 'Yakiniku King'),
  row('torikizoku', 'yakitori', '鳥貴族', '토리키조쿠', 'Torikizoku'),
  row(
    'starbucks',
    'coffee',
    'スターバックス',
    '스타벅스',
    'Starbucks',
    'スターバックス|Starbucks',
    'スタバ|스벅'
  ),
  row('doutor', 'coffee', 'ドトールコーヒーショップ', '도토루', 'Doutor', 'ドトール'),
  row('tullys', 'coffee', 'タリーズコーヒー', '털리스 커피', "Tully's Coffee", "タリーズ|Tully'?s"),
  row('komeda', 'coffee', 'コメダ珈琲店', '코메다 커피', "Komeda's Coffee", 'コメダ'),
  row('stmarc', 'coffee', 'サンマルクカフェ', '생마르크 카페', 'St. Marc Café'),
  row('veloce', 'coffee', 'カフェ・ベローチェ', '카페 벨로체', 'Caffè Veloce', 'ベローチェ'),
  row(
    'crie',
    'coffee',
    'カフェ・ド・クリエ',
    '카페 드 크리에',
    'Café de Crié',
    'カフェ・?ド・?クリエ'
  ),
  row('hoshino', 'coffee', '星乃珈琲店', '호시노 커피', 'Hoshino Coffee', '星乃珈琲'),
  row('ueshima', 'coffee', '上島珈琲店', '우에시마 커피', 'Ueshima Coffee', '上島珈琲'),
  row('renoir', 'coffee', '喫茶室ルノアール', '카페 르누아르', 'Café Renoir', 'ルノアール'),
  row(
    'mister',
    'donut',
    'ミスタードーナツ',
    '미스터도넛',
    'Mister Donut',
    'ミスタードーナツ|Mister Donut',
    'ミスド|미스도'
  ),
];

const MATCHERS = CHAIN_BRANDS.map((brand) => ({
  brand,
  re: new RegExp(brand.match, 'i'),
}));

/** 지도에 적힌 가게 이름이 어느 체인인지 */
export function brandOf(...names: (string | undefined)[]): ChainBrand | undefined {
  const texts = names.filter((n) => n !== undefined).map((n) => n.normalize('NFKC'));
  return MATCHERS.find(({ re }) => texts.some((text) => re.test(text)))?.brand;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const TYPED = CHAIN_BRANDS.map((brand) => ({
  brand,
  re: new RegExp(
    [brand.ja, brand.ko, brand.en]
      .map(escape)
      .concat(brand.alias ?? [])
      .join('|'),
    'i'
  ),
}));

/** 사용자가 직접 적은 말에 체인 이름이 있으면 찾는다 ("버거킹 가고 싶어") */
export const brandInText = (text: string): ChainBrand | undefined =>
  TYPED.find(({ re }) => re.test(text.normalize('NFKC')))?.brand;

export const brandTag = (brand: ChainBrand): string => `brand_${brand.id}`;

/** 요리를 콕 집은 답 ("회전초밥", "샤부샤부")을 검색에 그대로 반영하기 위한 표 */
export const DISHES = [
  {
    tag: 'dish_sushi',
    words: /초밥|스시|寿司|鮨|sushi/i,
    keyword: '寿司',
    category: /寿司/,
  },
  {
    tag: 'dish_shabu',
    words: /샤부|샤브|しゃぶ|shabu/i,
    keyword: 'しゃぶしゃぶ',
    category: /しゃぶ/,
  },
  {
    tag: 'dish_gyudon',
    words: /규동|소고기 ?덮밥|牛丼|beef bowl|gyudon/i,
    keyword: '牛丼',
    category: /牛丼/,
  },
  {
    tag: 'dish_katsu',
    words: /돈카츠|돈까스|とんかつ|トンカツ|tonkatsu/i,
    keyword: 'とんかつ',
    category: /とんかつ/,
  },
  {
    tag: 'dish_noodles',
    words: /우동|소바|うどん|蕎麦|そば屋|udon|soba/i,
    keyword: 'うどん',
    category: /うどん/,
  },
];

/** 요리 하나만 말했을 때만 고른다. "초밥이나 일식"처럼 넓게 말하면 좁히지 않는다. */
export function dishInText(text: string): string | undefined {
  if (/일식|해산물|정식|和食|海鮮|定食|魚介|japanese|seafood/i.test(text)) return undefined;
  const found = DISHES.filter(({ words }) => words.test(text));
  return found.length === 1 ? found[0].tag : undefined;
}

/** Postpass(PostGIS)에 보낼 SQL. 반경 안의 체인점만 고른다. */
export function buildChainsSql(
  lat: number,
  lng: number,
  radiusMeters: number,
  limit = 1500
): string {
  const point = `ST_SetSRID(ST_MakePoint(${Number(lng).toFixed(6)}, ${Number(lat).toFixed(6)}), 4326)`;
  const r = Math.round(radiusMeters);
  const pattern = CHAIN_BRANDS.map((b) => b.match)
    .join('|')
    .replace(/'/g, "''");
  return `SELECT osm_type, osm_id, tags, ST_PointOnSurface(geom) AS geom
    FROM postpass_pointpolygon
    WHERE geom && ST_Expand(${point}, ${(r / 90000).toFixed(4)})
      AND ST_DWithin(geom::geography, ${point}::geography, ${r})
      AND tags->>'amenity' IN ('restaurant','fast_food','cafe','bar','pub')
      AND (tags->>'name' ~* '${pattern}' OR tags->>'name:ja' ~* '${pattern}' OR tags->>'brand' ~* '${pattern}')
    LIMIT ${limit}`;
}

/** [번호, 이름, 위도, 경도, 영업시간(OSM 형식)] */
export type ChainRow = [string, string, number, number, string?];

interface Feature {
  geometry: { coordinates: [number, number] };
  properties: {
    osm_type: string;
    osm_id: number;
    tags: Record<string, string> | string;
  };
}

/** Postpass 응답을 가게 목록으로 바꾼다. 문을 닫았거나 아무나 들어갈 수 없는 곳은 뺀다. */
export function parseChains(json: { features?: Feature[] }): ChainRow[] {
  return (json.features ?? []).flatMap(({ geometry, properties }): ChainRow[] => {
    const tags: Record<string, string> =
      typeof properties.tags === 'string' ? JSON.parse(properties.tags) : properties.tags;
    const brand = brandOf(tags.name, tags['name:ja'], tags.brand);
    const hours = tags.opening_hours;
    if (/パーキングエリア|サービスエリア|スタジアム/.test(`${tags.name} ${tags.branch}`)) return [];
    if (!brand || !tags.amenity || tags.disused || tags.abandoned) return [];
    if (/^(private|customers|no)$/.test(tags.access ?? '') || /^(closed|off)$/.test(hours ?? ''))
      return [];
    const base = (tags['name:ja'] || tags.name || brand.ja).trim();
    // 이름이 지점명이나 로마자뿐이면 브랜드 이름을 앞에 붙인다
    const named = brandOf(base) && /[ぁ-んァ-ヶ一-鿿]/.test(base) ? base : brand.ja;
    const branch =
      tags.branch && !named.includes(tags.branch) && !brandOf(tags.branch) ? tags.branch : '';
    const name = `${named} ${branch}`.trim();
    const id = `${properties.osm_type.toLowerCase().charAt(0)}${properties.osm_id}`;
    const [lng, lat] = geometry.coordinates;
    return [[id, name, +lat.toFixed(5), +lng.toFixed(5), ...(hours ? [hours] : [])] as ChainRow];
  });
}
