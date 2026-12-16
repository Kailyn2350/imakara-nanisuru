import type { PlaceItem } from '../types/place';

/** 핫페퍼 가게인데 링크가 hotpepper.jp로 바로 가지 않으면 제휴 링크로 감싼 것이다. */
export function isAffiliateLink(place: Pick<PlaceItem, 'source' | 'externalUrl'>): boolean {
  if (place.source !== 'hotpepper' || !place.externalUrl) return false;
  try {
    const host = new URL(place.externalUrl).hostname;
    return host !== 'hotpepper.jp' && !host.endsWith('.hotpepper.jp');
  } catch {
    return false;
  }
}
