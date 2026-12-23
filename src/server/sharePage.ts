import type { PlaceItem } from '../types/place';
import { localeFromPath, type Locale } from '../utils/i18n';

const SITE = 'https://imakarago.com';

/** 공유 링크 주소인지: /s, /ko/s, /en/s */
export const isSharePath = (pathname: string): boolean => /^\/(?:(?:ko|en)\/)?s\/?$/.test(pathname);

/** 메신저가 링크 미리보기를 만들 때 보내는 요청. 사람이 연 화면은 기다리게 하지 않는다. */
const PREVIEW_BOT =
  /facebookexternalhit|line-poker|kakaotalk-scrap|whatsapp|twitterbot|telegrambot|slackbot|discordbot|skypeuripreview|bot\b/i;
export const isPreviewBot = (userAgent: string | null): boolean => PREVIEW_BOT.test(userAgent ?? '');

const TEXT: Record<Locale, { title: string; named: string; description: string }> = {
  ja: {
    title: '今から、ここどう？',
    named: '「{{name}}」はどう？',
    description: 'いっしょに行く人からの提案です。タップして場所と営業時間をチェック。',
  },
  ko: {
    title: '지금 여기 어때?',
    named: '"{{name}}" 어때?',
    description: '같이 가자고 보낸 후보예요. 눌러서 위치와 영업시간을 확인해 보세요.',
  },
  en: {
    title: 'How about here?',
    named: 'How about “{{name}}”?',
    description: 'Someone picked this for you to go together. Tap to see where it is and the hours.',
  },
};

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** 첫 화면 HTML의 제목·설명·그림을 공유용으로 바꾼다 */
export function shareHtml(html: string, url: URL, place: PlaceItem | null): string {
  const locale = localeFromPath(url.pathname);
  const text = TEXT[locale];
  const name =
    (locale === 'ko' && (place?.nameKo ?? place?.nameEn)) ||
    (locale === 'en' && place?.nameEn) ||
    place?.name;
  // 함수로 바꿔 넣어, 이름에 든 $가 치환 기호로 읽히지 않게 한다
  const title = name ? text.named.replace('{{name}}', () => name) : text.title;
  const meta: Record<string, string> = {
    'og:title': title,
    'og:description': text.description,
    'og:url': SITE + url.pathname + url.search,
    'og:image': `${SITE}/share-${locale}.png`,
  };
  let out = html.replace(/<title>[^<]*<\/title>/, () => `<title>${esc(title)}</title>`);
  for (const [property, content] of Object.entries(meta)) {
    out = out.replace(
      new RegExp(`<meta property="${property}" content="[^"]*" />`),
      () => `<meta property="${property}" content="${esc(content)}" />`
    );
  }
  return out;
}
