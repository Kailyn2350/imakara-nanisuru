import type { PlaceItem } from '../types/place';
import type { Locale } from './i18n';
import presets from '../data/presets.json';
import { calculateDistanceMeters } from './location';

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

/** 아소뷰는 주소로 검색어를 받지 않아 도도부현 페이지로 보낸다 */
const PREFECTURES: Record<string, [name: string, code: string]> = {
  yokohama: ['神奈川', '14'],
  minatomirai: ['神奈川', '14'],
  osaka_umeda: ['大阪', '27'],
  osaka_namba: ['大阪', '27'],
  kyoto: ['京都', '26'],
  kobe_sannomiya: ['兵庫', '28'],
  nagoya: ['愛知', '23'],
  fukuoka_hakata: ['福岡', '40'],
  sapporo: ['北海道', '01'],
  sendai: ['宮城', '04'],
};

function asoviewArea(at: { lat: number; lng: number }): {
  area: string | null;
  url: string;
} {
  const near = presets
    .map((p) => ({
      id: p.id,
      meters: calculateDistanceMeters(at.lat, at.lng, p.lat, p.lng),
    }))
    .sort((a, b) => a.meters - b.meters)[0];
  if (near.meters > 10_000) return { area: null, url: 'https://www.asoview.com/' };
  const [area, code] = PREFECTURES[near.id] ?? ['東京', '13'];
  return { area, url: `https://www.asoview.com/location/prf${code}0000/` };
}

/** 결과 화면 아래 배너: 근처 체험·티켓 찾기 (일본어는 아소뷰, 한국어·영어는 Klook) */
export function getAreaBanner(
  locale: Locale,
  areaName: string | null,
  at: { lat: number; lng: number }
): {
  id: PartnerLink['id'];
  partner: string;
  area: string | null;
  url: string;
} {
  if (locale === 'ja') {
    const { area, url } = asoviewArea(at);
    return {
      id: 'asoview',
      partner: 'アソビュー！',
      area,
      url: viaValueCommerce('asoview', url),
    };
  }
  const area =
    areaName
      ?.split(/[・·/]/)[0]
      .replace(/(駅|역| Station)$/, '')
      .trim() || null;
  const q = area && encodeURIComponent(area);
  const base = `https://www.klook.com/${locale === 'ko' ? 'ko' : 'en-US'}/`;
  const url = q ? `${base}search/result/?query=${q}` : base;
  return {
    id: 'klook',
    partner: 'Klook',
    area,
    url: viaValueCommerce('klook', url),
  };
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
 * 일본어: 아소뷰(국내 레저, 지역 페이지), 한국어·영어: Klook·KKday(외국인 여행자용)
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
    const { area, url } = asoviewArea(place);
    return [
      {
        id: 'asoview',
        label: area ? `アソビュー！で${area}の体験を探す` : 'アソビュー！で探す',
        url,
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
