import type { PlaceItem, QuestionNode, StationPreset } from '../types/place';
import contentKo from '../locales/content.ko.json';
import contentEn from '../locales/content.en.json';
import { getLocale } from './i18n';

type Pair = string[];
interface LocaleContent {
  questions: Record<string, [string, string, Record<string, Pair>]>;
  presets: Record<string, Pair>;
  spots: Record<string, Pair>; // [name, description, budget, hours]
  words: Record<string, string>;
  descriptions: [string, string][];
  foodDescription: string;
  fallbackDescription: string;
  chainDescription: string;
  highlights: Record<string, string>;
  notes: { outlet: string; relaxed: string; relaxedRoom: string; relaxedBudget: string };
}

const CONTENT: Record<string, LocaleContent> = {
  ko: contentKo as unknown as LocaleContent,
  en: contentEn as unknown as LocaleContent,
};

function content(): LocaleContent | null {
  return CONTENT[getLocale()] ?? null;
}

export function localizeQuestions<
  T extends { questions: QuestionNode[] | Record<string, QuestionNode> },
>(data: T): T {
  const c = content();
  if (!c) return data;
  const tr = (node: QuestionNode): QuestionNode => {
    const q = c.questions[node.id];
    if (!q) return node;
    const [title, subtitle, opts] = q;
    return {
      ...node,
      title,
      subtitle: node.subtitle ? subtitle : node.subtitle,
      options: node.options.map((o) => {
        const p = opts[o.id];
        return p
          ? {
              ...o,
              label: p[0],
              subLabel: o.subLabel ? (p[1] ?? o.subLabel) : o.subLabel,
            }
          : o;
      }),
    };
  };
  const qs = data.questions;
  return {
    ...data,
    questions: Array.isArray(qs)
      ? qs.map(tr)
      : Object.fromEntries(Object.entries(qs).map(([k, v]) => [k, tr(v)])),
  };
}

/** 지역 프리셋: 화면 이름은 번역하고, 검색용으로 일본어 이름도 남긴다 */
export function localizePresets(
  presets: StationPreset[],
): (StationPreset & { searchText: string })[] {
  const c = content();
  return presets.map((p) => {
    const tr = c?.presets[p.id];
    const name = tr?.[0] ?? p.name;
    const subLabel = tr?.[1] ?? p.subLabel;
    return {
      ...p,
      name,
      subLabel,
      searchText: `${name} ${subLabel} ${p.name} ${p.subLabel} ${p.id}`.toLowerCase(),
    };
  });
}

export function localizeCategory(category: string): string {
  const c = content();
  if (!c || !category) return category;
  return category
    .split(/[・/]/)
    .map((w) => c.words[w.trim()] ?? w.trim())
    .join(' · ');
}

const JP_TEXT = /[぀-ヿ一-鿿]/;

function localizeBudget(text: string): string {
  const locale = getLocale();
  if (locale === 'ja' || !text) return text;
  const ko = locale === 'ko';
  let s = text
    .replace(/予算情報なし/, ko ? '예산 정보 없음' : 'No budget info')
    .replace(
      /有料（料金は公式サイトで確認）/,
      ko ? '유료 (요금은 공식 사이트 확인)' : 'Paid (see official site)',
    )
    .replace(/[（(][^）)]*[\u3040-\u30ff\u4e00-\u9fff][^）)]*[）)]/g, '') // 일본어 보충 설명은 뺀다
    .replace(/入場料あり/, ko ? '입장료 있음' : 'Admission fee')
    .replace(/入園料あり/, ko ? '입장료 있음' : 'Admission fee')
    .replace(/通常平均[:：]?\s*/, ko ? '평균 ' : 'avg. ')
    .replace(/無料/g, ko ? '무료' : 'Free')
    .replace(/目安/g, ko ? ' 정도' : ' (approx.)');
  s = ko
    ? s.replace(/([\d,]+)円/g, '$1엔').replace(/[〜～]/g, '~')
    : s
        .replace(/([\d,]+)円/g, '¥$1')
        .replace(/[〜～]$/, '+')
        .replace(/^[〜～]/, 'up to ')
        .replace(/[〜～]/g, '–');
  return s.trim();
}

const HOURS_KO: [RegExp, string][] = [
  [/24時間営業/g, '24시간 영업'],
  [/24時間開放/g, '24시간 개방'],
  [/24時間/g, '24시간'],
  [/年中無休/g, '연중무휴'],
  [/定休日/g, '정기 휴일'],
  [/祝前日/g, '공휴일 전날'],
  [/祝日/g, '공휴일'],
  [/毎日/g, '매일'],
  [/休館|休園|休業|休み/g, '휴무'],
  [/翌/g, '익일 '],
  [/頃/g, '쯤'],
  [/料理L\.?O\.?/g, '음식 L.O.'],
  [/ドリンクL\.?O\.?/g, '음료 L.O.'],
  [/散策自由|通行自由/g, '산책 자유'],
  [
    /営業時間・開放時間は(?:現地または)?公式情報をご確認ください/g,
    '영업시간은 공식 정보를 확인해 주세요',
  ],
  [/営業時間はお店にご確認ください/g, '영업시간은 가게에 확인해 주세요'],
];
const HOURS_EN: [RegExp, string][] = [
  [/24時間営業/g, 'Open 24h'],
  [/24時間開放/g, 'Open 24h'],
  [/24時間/g, '24h'],
  [/年中無休/g, 'open every day'],
  [/定休日/g, 'closed'],
  [/祝前日/g, 'day before holidays'],
  [/祝日/g, 'holidays'],
  [/毎日/g, 'daily'],
  [/休館|休園|休業|休み/g, 'closed'],
  [/翌/g, ''],
  [/頃/g, ''],
  [/料理L\.?O\.?/g, 'food L.O.'],
  [/ドリンクL\.?O\.?/g, 'drinks L.O.'],
  [/散策自由|通行自由/g, 'always open'],
  [/営業時間・開放時間は(?:現地または)?公式情報をご確認ください/g, 'Check official info for hours'],
  [/営業時間はお店にご確認ください/g, 'Check hours with the shop'],
];
const DAYS: Record<string, [string, string]> = {
  月: ['월', 'Mon'],
  火: ['화', 'Tue'],
  水: ['수', 'Wed'],
  木: ['목', 'Thu'],
  金: ['금', 'Fri'],
  土: ['토', 'Sat'],
  日: ['일', 'Sun'],
};

/** 화면에 보이는 영업시간 문구만 번역한다 (영업 중 판정은 원문으로 한다) */
export function localizeHours(text: string): string {
  const locale = getLocale();
  if (locale === 'ja' || !text) return text;
  const ko = locale === 'ko';
  let s = text;
  for (const [re, to] of ko ? HOURS_KO : HOURS_EN) s = s.replace(re, to);
  s = s.replace(/([月火水木金土日])(?:曜日?)?/g, (_, d: string) => DAYS[d][ko ? 0 : 1]);
  s = s
    .replace(/[〜～]/g, ko ? '~' : '–')
    .replace(/：/g, ':')
    .replace(/、/g, ', ')
    .replace(/（/g, ' (')
    .replace(/）/g, ')');
  return s;
}

function localizeNote(note: string | undefined, c: LocaleContent): string | undefined {
  if (!note) return note;
  if (/電源/.test(note) && /確認/.test(note)) return c.notes.outlet;
  const kw = note.match(/「(.+?)」の条件をゆるめて/);
  if (kw) return c.notes.relaxed.replace('{{keyword}}', localizeCategory(kw[1]));
  if (/予算を少し広げて/.test(note)) return c.notes.relaxedBudget;
  if (/条件をゆるめて/.test(note)) return c.notes.relaxedRoom;
  return note;
}

export interface DisplayPlace extends PlaceItem {
  hoursLabel?: string;
  originalName?: string;
}

/** 결과 카드에 보여 줄 문구를 현재 언어로 바꾼다. 영업 판정용 openHoursText는 그대로 둔다. */
export function localizePlace(place: DisplayPlace): DisplayPlace {
  const c = content();
  if (!c) return place;
  const locale = getLocale();
  const curated = c.spots[place.id];
  const altName = locale === 'ko' ? (place.nameKo ?? place.nameEn) : place.nameEn;
  const name = curated?.[0] ?? (altName && altName !== place.name ? altName : place.name);
  const category = localizeCategory(place.category);

  let description = curated?.[1] ?? place.description;
  if (!curated && JP_TEXT.test(description)) {
    if (place.id.startsWith('chain_')) {
      description = c.chainDescription;
    } else if (place.source === 'hotpepper') {
      description = c.foodDescription.replace('{{category}}', category);
    } else {
      const hit = c.descriptions.find(([re]) => new RegExp(re).test(place.category));
      description = hit?.[1] ?? c.fallbackDescription;
    }
  }

  return {
    ...place,
    name,
    originalName: name !== place.name ? place.name : place.originalName,
    category,
    description,
    budgetText: curated?.[2] ?? localizeBudget(place.budgetText),
    hoursLabel: curated?.[3] ?? place.hoursLabel,
    highlights: place.highlights?.map((h) => c.highlights[h] ?? h),
    conditionNote: localizeNote(place.conditionNote, c),
  };
}

/** 예약 사이트 검색어: Klook·KKday는 영어 이름일 때 가장 잘 찾는다 */
export function partnerSearchName(place: PlaceItem): string {
  if (getLocale() === 'ja') return place.name;
  return CONTENT.en.spots[place.id]?.[0] ?? place.nameEn ?? localizePlace(place).name;
}

export function localizeClosingTime(time: string): string {
  const locale = getLocale();
  if (locale === 'ja') return time;
  return time.replace(/^翌/, locale === 'ko' ? '익일 ' : '');
}
