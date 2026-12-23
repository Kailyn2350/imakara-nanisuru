import type { PlaceItem } from '../types/place';
import { localeHome, type Locale } from './i18n';

const SITE = 'https://imakarago.com';

/** 장소 번호만 담은 공유 조건. 번호로 다시 찾을 수 없는 장소면 null */
export function shareQuery(place: PlaceItem): string | null {
  const [, kind, id] = place.id.match(/^(hp|wiki|osm|spot|chain)_(.+)$/) ?? [];
  if (kind === 'hp') return `hp=${id}`;
  if (kind === 'chain') return `chain=${id}`;
  if (kind === 'wiki') return `wiki=${id}`;
  if (kind === 'spot') return `spot=${place.id}`;
  // 검색 서버에 따라 n123 또는 node_123 으로 온다
  if (kind === 'osm') return `osm=${id.replace(/^([nwr])[a-z]*_?/, '$1')}`;
  return null;
}

export function shareUrl(place: PlaceItem, locale: Locale): string | null {
  const query = shareQuery(place);
  return query && `${SITE}${localeHome(locale)}s?${query}`;
}

/** 지금 주소가 공유 링크면 그 조건 */
export function openedShareQuery(): string | null {
  const { pathname, search } = window.location;
  return /^\/(?:(?:ko|en)\/)?s\/?$/.test(pathname) && search.length > 1 ? search : null;
}

/** 언어를 바꿀 주소. 공유받은 장소를 보는 중이면 그 장소를 유지한다 */
export function localeUrl(locale: Locale): string {
  const query = openedShareQuery();
  return query ? `${localeHome(locale)}s${query}` : localeHome(locale);
}
