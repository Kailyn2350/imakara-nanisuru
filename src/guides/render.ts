import { AREA_GUIDES, GUIDE_UPDATED, STATIONS, type AreaGuide, type GuideSpot } from './areas';
import { ABOUT_BODY, ABOUT_UPDATED } from './about';

export const SITE_URL = 'https://imakarago.com';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 직선거리에 1.3배를 곱해 분속 80m로 나눈 도보 시간(어림값) */
export function walkMinutes(spot: GuideSpot): number {
  const [lat, lng] = STATIONS[spot.station];
  const y = (spot.lat - lat) * 111_000;
  const x = (spot.lng - lng) * 111_000 * Math.cos((lat * Math.PI) / 180);
  return Math.max(1, Math.round((Math.hypot(x, y) * 1.3) / 80));
}

const CSS = `
:root{--bg:#f8fafc;--card:#fff;--ink:#0f172a;--sub:#475569;--line:#e2e8f0;--accent:#4f46e5;--soft:#eef2ff}
@media(prefers-color-scheme:dark){:root{--bg:#0b1120;--card:#131c31;--ink:#f1f5f9;--sub:#b6c2d4;--line:#26324a;--accent:#818cf8;--soft:#1c2545}.btn{color:#0b1120!important}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Segoe UI",sans-serif;line-height:1.8;font-size:16px}
a{color:var(--accent)}
header{border-bottom:1px solid var(--line)}
.w{max-width:720px;margin:0 auto;padding:0 20px}
header a{display:inline-flex;align-items:center;gap:8px;min-height:56px;font-weight:800;color:var(--ink);text-decoration:none}
header img{width:30px;height:30px;border-radius:8px}
h1{font-size:clamp(24px,5.6vw,34px);line-height:1.4;margin:32px 0 8px;text-wrap:balance;word-break:auto-phrase}
h2{font-size:21px;line-height:1.5;margin:44px 0 12px}
h3{font-size:18px;line-height:1.5;margin:0}
.meta{color:var(--sub);font-size:13px;margin:0 0 20px}
table{width:100%;border-collapse:collapse;font-size:15px}
th,td{text-align:left;padding:10px 0;border-bottom:1px solid var(--line);vertical-align:top}
th{font-weight:500;color:var(--sub);width:50%;padding-right:12px}
td{font-weight:700}
.spot{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;margin:0 0 16px}
.spot p{margin:10px 0 0}
.scene{color:var(--accent);font-size:13px;font-weight:700;margin:0 0 2px!important}
dl{display:grid;grid-template-columns:5em 1fr;gap:4px 10px;margin:12px 0 0;font-size:14px}
dt{color:var(--sub)}dd{margin:0}
.note{font-size:14px;color:var(--sub)}
.links{display:flex;flex-wrap:wrap;gap:4px 20px;font-size:14px}
.links a{display:inline-block;padding:8px 0}
.cta{background:var(--soft);border-radius:16px;padding:22px 20px;margin:32px 0;text-align:center}
.cta p{margin:0 0 14px;text-wrap:balance;word-break:auto-phrase}
.btn{display:inline-block;background:var(--accent);color:#fff;font-weight:700;text-decoration:none;border-radius:12px;padding:13px 22px}
.faq h3{font-size:16px;margin-top:20px}.faq p{margin:4px 0 0}
.areas{display:flex;flex-wrap:wrap;gap:8px;padding:0;list-style:none}
.areas a{display:block;border:1px solid var(--line);background:var(--card);border-radius:10px;padding:9px 14px;text-decoration:none;font-size:14px;font-weight:600}
footer{border-top:1px solid var(--line);margin-top:48px;padding:20px 0 36px;color:var(--sub);font-size:13px}
`;

function renderSpot(spot: GuideSpot, index: number): string {
  const map = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(spot.name)}`;
  const links = [
    `<a href="${esc(map)}" target="_blank" rel="noopener">地図で見る</a>`,
    spot.url ? `<a href="${esc(spot.url)}" target="_blank" rel="noopener">公式サイト</a>` : '',
  ].join('');
  return `<article class="spot">
<p class="scene">${esc(spot.scene)}</p>
<h3>${index + 1}. ${esc(spot.name)}</h3>
<p>${esc(spot.text)}</p>
<dl><dt>料金</dt><dd>${esc(spot.price)}</dd><dt>時間</dt><dd>${esc(spot.hours)}</dd><dt>徒歩</dt><dd>${spot.station}から約${walkMinutes(spot)}分</dd></dl>
${spot.note ? `<p class="note">${esc(spot.note)}</p>` : ''}
<div class="links">${links}</div>
</article>`;
}

export function renderGuide(g: AreaGuide): string {
  const url = `${SITE_URL}/${g.slug}/`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: g.h1,
        description: g.description,
        dateModified: GUIDE_UPDATED,
        inLanguage: 'ja',
        image: `${SITE_URL}/og.png`,
        mainEntityOfPage: url,
        author: { '@type': 'Organization', name: '今から何する？', url: `${SITE_URL}/` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: '今から何する？', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: g.area, item: url },
        ],
      },
    ],
  };
  const others = AREA_GUIDES.filter((o) => o.slug !== g.slug)
    .map((o) => `<li><a href="/${o.slug}/">${esc(o.area)}</a></li>`)
    .join('');

  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(g.title)}</title>
<meta name="description" content="${esc(g.description)}" />
<link rel="canonical" href="${url}" />
<link rel="icon" type="image/svg+xml" href="/icons/icon.svg" />
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
<meta property="og:type" content="article" />
<meta property="og:site_name" content="今から何する？" />
<meta property="og:title" content="${esc(g.title)}" />
<meta property="og:description" content="${esc(g.description)}" />
<meta property="og:url" content="${url}" />
<meta property="og:image" content="${SITE_URL}/og.png" />
<meta property="og:locale" content="ja_JP" />
<meta name="twitter:card" content="summary_large_image" />
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
<style>${CSS}</style>
</head>
<body>
<header><div class="w"><a href="/"><img src="/icons/icon.svg" alt="" />今から何する？</a></div></header>
<main class="w">
<h1>${esc(g.h1)}</h1>
<p class="meta">更新日：<time datetime="${GUIDE_UPDATED}">${GUIDE_UPDATED.replace(/-0?(\d+)-0?(\d+)/, '年$1月$2日')}</time></p>
${g.intro.map((p) => `<p>${esc(p)}</p>`).join('\n')}
<h2>先に結論：気分別のおすすめ</h2>
<table><tbody>${g.picks.map((p) => `<tr><th scope="row">${esc(p.when)}</th><td>${esc(p.go)}</td></tr>`).join('')}</tbody></table>
<h2>${esc(g.area)}のおすすめスポット</h2>
${g.spots.map(renderSpot).join('\n')}
<h2>${esc(g.courseTitle)}</h2>
<ul>${g.course.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
<div class="cta"><p>まだ決まらないときは、質問に答えるだけで今の時間に合う場所やお店を1件ずつ提案します。</p><a class="btn" href="/?area=${g.presetId}">${esc(g.area)}で今行ける場所を探す</a></div>
<section class="faq"><h2>よくある質問</h2>
${g.faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('\n')}</section>
<h2>ほかのエリア</h2>
<ul class="areas">${others}</ul>
</main>
<footer><div class="w">料金・営業時間は変わることがあります。お出かけ前に公式サイトでご確認ください。徒歩時間は直線距離から計算した目安です。<br /><a href="/about/">このサイトについて・プライバシー</a><br />© 今から何する？</div></footer>
</body>
</html>
`;
}

export function renderAbout(): string {
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>このサイトについて・プライバシー | 今から何する？</title>
<meta name="description" content="「今から何する？」の運営、お問い合わせ、広告、位置情報の扱い、情報と写真の出典について。" />
<link rel="canonical" href="${SITE_URL}/about/" />
<link rel="icon" type="image/svg+xml" href="/icons/icon.svg" />
<style>${CSS}</style>
</head>
<body>
<header><div class="w"><a href="/"><img src="/icons/icon.svg" alt="" />今から何する？</a></div></header>
<main class="w">${ABOUT_BODY}</main>
<footer><div class="w">© 今から何する？</div></footer>
</body>
</html>
`;
}

export function renderSitemap(): string {
  const entries: [path: string, updated?: string][] = [
    [''],
    ['ko/'],
    ['en/'],
    ...AREA_GUIDES.map((g): [string, string] => [`${g.slug}/`, GUIDE_UPDATED]),
    ['about/', ABOUT_UPDATED],
  ];
  const urls = entries
    .map(([p, d]) => `  <url><loc>${SITE_URL}/${p}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}
