import type { PlaceItem } from '../types/place';
import type { Locale } from './i18n';

/** 밸류커머스 MyLink (사이트 ID 3793064). 이 주소를 거쳐 들어가면 예약 시 보수가 집계된다. */
const VC_SID = '3793064';
const VC_PID: Record<PartnerLink['id'], string> = {
  klook: '892778539',
  kkday: '892778542',
  asoview: '892778544',
};

function viaValueCommerce(id: PartnerLink['id'], url: string): string {
  return `https://ck.jp.ap.valuecommerce.com/servlet/referral?sid=${VC_SID}&pid=${VC_PID[id]}&vc_url=${encodeURIComponent(url)}`;
}

export interface PartnerLink {
  id: 'asoview' | 'klook' | 'kkday';
  label: string;
  url: string;
}

/** 티켓·체험 예약이 의미 있는 곳: 온천, 놀거리, 전시·수족관, 유료 전망대 등 */
const TICKET_TAGS = [
  'relax',
  'game',
  'culture',
  'game_board',
  'game_active',
  'culture_aquarium',
  'culture_art',
];
const TICKET_CATEGORY =
  /温泉|スパ|水族館|動物園|プラネタリウム|展望|美術館|博物館|謎解き|脱出|体験|アクティビティ|エンタメ|テーマパーク|ボウリング/;

export function isTicketable(place: PlaceItem): boolean {
  if (place.source === 'hotpepper') return false; // 음식점은 핫페퍼 상세가 있다
  if (/^無料$|^Free$|^무료$/.test(place.budgetText)) return false; // 무료 장소에 예약 링크는 어색하다
  return place.tags.some((t) => TICKET_TAGS.includes(t)) || TICKET_CATEGORY.test(place.category);
}

/**
 * 언어별 제휴 예약 사이트 검색 링크.
 * 일본어: 아소뷰(국내 레저), 한국어·영어: Klook·KKday(외국인 여행자용)
 * query는 그 언어로 보이는 이름을 쓴다 (각 사이트가 그 언어 이름으로 검색된다).
 */
export function getPartnerLinks(...args: Parameters<typeof buildPartnerLinks>): PartnerLink[] {
  return buildPartnerLinks(...args).map((link) => ({
    ...link,
    url: viaValueCommerce(link.id, link.url),
  }));
}

function buildPartnerLinks(place: PlaceItem, locale: Locale, query: string): PartnerLink[] {
  if (!isTicketable(place)) return [];
  const q = encodeURIComponent(query.replace(/[（(].*?[)）]/g, '').trim());
  if (locale === 'ja') {
    return [
      {
        id: 'asoview',
        label: 'アソビュー！で探す',
        url: `https://www.asoview.com/search/?q=${q}`,
      },
    ];
  }
  if (locale === 'ko') {
    return [
      {
        id: 'klook',
        label: 'Klook에서 찾기',
        url: `https://www.klook.com/ko/search/result/?query=${q}`,
      },
      {
        id: 'kkday',
        label: 'KKday에서 찾기',
        url: `https://www.kkday.com/ko/product/productlist?keyword=${q}`,
      },
    ];
  }
  return [
    {
      id: 'klook',
      label: 'Search on Klook',
      url: `https://www.klook.com/en-US/search/result/?query=${q}`,
    },
    {
      id: 'kkday',
      label: 'Search on KKday',
      url: `https://www.kkday.com/en/product/productlist?keyword=${q}`,
    },
  ];
}
