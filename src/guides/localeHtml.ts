const SITE = 'https://imakarago.com';

const META = {
  ja: {
    lang: 'ja',
    path: '/',
    ogLocale: 'ja_JP',
    title: '今から何する？ | 気分と現在地からぴったりの場所を提案',
    description:
      '日本全国で「今から何する？」を4〜5問のタップで即決。今いる場所と時間から、ぴったりのスポットやお店を1件ずつ提案します。',
    ogTitle: '今から何する？ | 今すぐ行ける場所を即決',
    ogDescription: '4〜5問タップするだけ。今営業中のお店・スポットを1件ずつ提案します。',
  },
  ko: {
    lang: 'ko',
    path: '/ko/',
    ogLocale: 'ko_KR',
    title: '지금 뭐 하지? | 일본 여행 중 지금 갈 곳을 1곳만 추천',
    description:
      '일본 여행 중 "지금 뭐 하지?" 고민될 때, 4~5번 탭하면 현재 위치와 시간에 맞춰 지금 영업 중인 맛집·카페·야경·온천을 1곳씩 추천해요. 한국어로 일본 전국 지원.',
    ogTitle: '지금 뭐 하지? | 일본에서 지금 갈 곳 바로 추천',
    ogDescription: '4~5번 탭하면 끝. 지금 영업 중인 가게·명소를 1곳씩 추천해요.',
  },
  en: {
    lang: 'en',
    path: '/en/',
    ogLocale: 'en_US',
    title: 'Imakara — What to do right now in Japan, picked in 5 taps',
    description:
      "Can't decide what to do in Japan? Answer 4–5 quick taps and get one place that's open right now near you — food, cafés, night views, onsen and more. Works across Japan.",
    ogTitle: 'Imakara — One place to go right now in Japan',
    ogDescription: "Tap 4–5 times. Get a place that's open now, one at a time.",
  },
} as const;

export type HtmlLocale = keyof typeof META;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** index.html 머리말을 언어별로 바꾸고, 세 언어 주소를 서로 알려 준다 (hreflang) */
export function localizeHtml(html: string, locale: HtmlLocale): string {
  const m = META[locale];
  const url = SITE + m.path;
  const alternates = (Object.keys(META) as HtmlLocale[])
    .map((l) => `<link rel="alternate" hreflang="${l}" href="${SITE}${META[l].path}" />`)
    .concat(`<link rel="alternate" hreflang="x-default" href="${SITE}/" />`)
    .join('\n    ');
  return html
    .replace(/<html lang="[^"]*">/, `<html lang="${m.lang}">`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/>/,
      `<meta name="description" content="${esc(m.description)}" />`,
    )
    .replace(
      /<link rel="canonical" href="[^"]*" \/>/,
      `<link rel="canonical" href="${url}" />\n    ${alternates}`,
    )
    .replace(
      /<meta property="og:title" content="[^"]*" \/>/,
      `<meta property="og:title" content="${esc(m.ogTitle)}" />`,
    )
    .replace(
      /<meta property="og:description" content="[^"]*" \/>/,
      `<meta property="og:description" content="${esc(m.ogDescription)}" />`,
    )
    .replace(
      /<meta property="og:url" content="[^"]*" \/>/,
      `<meta property="og:url" content="${url}" />`,
    )
    .replace(
      /<meta property="og:locale" content="[^"]*" \/>/,
      `<meta property="og:locale" content="${m.ogLocale}" />`,
    )
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(m.title)}</title>`);
}
