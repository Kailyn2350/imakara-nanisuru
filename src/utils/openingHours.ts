/**
 * 영업시간 텍스트(핫페퍼 / 큐레이션 DB / OpenStreetMap)를 해석해 "지금 영업 중인지" 판정한다.
 * 해석할 수 없으면 추측하지 않고 'unknown'을 반환한다.
 */
export interface JstNow {
  year: number;
  month: number; // 1-12
  day: number;
  weekday: number; // 0=일 ... 6=토
  minutes: number; // 0시부터 지난 분
}

export interface OpenStatus {
  state: 'open' | 'closed' | 'unknown';
  minutesLeft?: number; // 영업 종료까지 남은 분 (24시간 영업이면 없음)
  closesAt?: string; // 예: "22:00", "翌5:00"
}

interface TimeRange {
  start: number;
  end: number; // 익일 종료면 1440 초과
}

interface DayRule {
  days: Set<string> | null; // null = 매일
  ranges: TimeRange[];
}

const DAY = 1440;
const WEEK = ['日', '月', '火', '水', '木', '金', '土'];
const TILDE = '[~〜～\\-‐–—−ー]';
const DAY_TOKEN = '(?:祝前日|祝日|祝|[月火水木金土日](?:曜日?)?)';
const DAY_SPEC = new RegExp(
  `${DAY_TOKEN}(?:\\s*(?:${TILDE}|[、,，・/])\\s*${DAY_TOKEN})*\\s*[:：]\\s*(?=翌?\\d|24時間)`,
  'g'
);
const TIME_RANGE = new RegExp(
  `(\\d{1,2})[:：](\\d{2})\\s*${TILDE}\\s*(翌)?\\s*(\\d{1,2})[:：](\\d{2})`,
  'g'
);

/** 서비스 대상이 일본뿐이므로 서버(UTC)·기기 시간대와 무관하게 일본 시각을 쓴다. */
export function getJstNow(date: Date = new Date()): JstNow {
  const d = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    weekday: d.getUTCDay(),
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
  };
}

function shiftDay(now: JstNow, delta: number): JstNow {
  const d = new Date(Date.UTC(now.year, now.month - 1, now.day + delta));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    weekday: d.getUTCDay(),
    minutes: now.minutes,
  };
}

function isBaseHoliday({ year, month, day, weekday }: JstNow): boolean {
  const nthMonday = (n: number) => weekday === 1 && Math.ceil(day / 7) === n;
  const equinox = (base: number) =>
    Math.floor(base + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
  switch (month) {
    case 1:
      return day === 1 || nthMonday(2);
    case 2:
      return day === 11 || day === 23;
    case 3:
      return day === equinox(20.8431);
    case 4:
      return day === 29;
    case 5:
      return day >= 3 && day <= 5;
    case 7:
      return nthMonday(3);
    case 8:
      return day === 11;
    case 9:
      return day === equinox(23.2488) || nthMonday(3);
    case 10:
      return nthMonday(2);
    case 11:
      return day === 3 || day === 23;
    default:
      return false;
  }
}

export function isJapaneseHoliday(date: JstNow): boolean {
  if (isBaseHoliday(date)) return true;
  if (date.weekday === 0) return false;
  // 振替休日: 일요일 공휴일 이후 첫 평일
  let prev = shiftDay(date, -1);
  while (isBaseHoliday(prev)) {
    if (prev.weekday === 0) return true;
    prev = shiftDay(prev, -1);
  }
  // 国民の休日: 공휴일 사이에 낀 평일
  return isBaseHoliday(shiftDay(date, -1)) && isBaseHoliday(shiftDay(date, 1));
}

function parseDays(spec: string): Set<string> {
  const days = new Set<string>();
  const tokens = spec.match(new RegExp(`${DAY_TOKEN}|${TILDE}`, 'g')) ?? [];
  let previous = -1;
  let isRange = false;
  for (const token of tokens) {
    if (new RegExp(`^${TILDE}$`).test(token)) {
      isRange = true;
      continue;
    }
    if (token.startsWith('祝')) {
      days.add(token === '祝前日' ? '祝前日' : '祝日');
      isRange = false;
      continue;
    }
    const index = WEEK.indexOf(token[0]);
    if (isRange && previous >= 0) {
      for (let i = previous; i !== index; i = (i + 1) % 7) days.add(WEEK[i]);
    }
    days.add(WEEK[index]);
    previous = index;
    isRange = false;
  }
  return days;
}

function parseRanges(text: string): TimeRange[] {
  if (/24時間/.test(text)) return [{ start: 0, end: DAY }];
  return [...text.matchAll(TIME_RANGE)].map((m) => {
    const start = Number(m[1]) * 60 + Number(m[2]);
    let end = Number(m[4]) * 60 + Number(m[5]);
    if (m[3] || end <= start) end += DAY;
    return { start, end };
  });
}

function parseJapaneseRules(text: string): DayRule[] {
  // 괄호 안은 L.O.·층별 시간 등 부가 정보이므로 제외
  const body = text.replace(/[（(][^）)]*[）)]/g, ' ');
  const specs = [...body.matchAll(DAY_SPEC)];
  if (specs.length === 0) {
    const ranges = parseRanges(body);
    return ranges.length > 0 ? [{ days: null, ranges }] : [];
  }
  return specs.map((m, i) => {
    const from = m.index + m[0].length;
    const to = specs[i + 1]?.index ?? body.length;
    return { days: parseDays(m[0]), ranges: parseRanges(body.slice(from, to)) };
  });
}

/** OSM opening_hours 중 단순한 형식만 지원. 월·주차·일출 등의 복잡한 규칙은 null. */
const OSM_DAYS: Record<string, string> = {
  Mo: '月',
  Tu: '火',
  We: '水',
  Th: '木',
  Fr: '金',
  Sa: '土',
  Su: '日',
  PH: '祝日',
};

export function osmHoursToJapanese(raw: string): string | null {
  const value = raw.trim();
  if (value === '24/7') return '24時間開放';
  const regular: string[] = [];
  const off: string[] = [];
  for (const part of value
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean)) {
    const m = part.match(/^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)[\s,-]*)*)(.*)$/);
    if (!m) return null;
    const days = m[1]
      .trim()
      .replace(/Mo|Tu|We|Th|Fr|Sa|Su|PH/g, (d) => OSM_DAYS[d])
      .replace(/-/g, '～')
      .replace(/\s*,\s*/g, '、');
    const time = m[2].trim();
    if (/^(off|closed)$/i.test(time) && days) {
      off.push(days);
    } else if (/^\d{1,2}:\d{2}-\d{1,2}:\d{2}(\s*,\s*\d{1,2}:\d{2}-\d{1,2}:\d{2})*$/.test(time)) {
      regular.push(
        `${days ? `${days}: ` : ''}${time.replace(/-/g, '～').replace(/\s*,\s*/g, '、')}`
      );
    } else {
      return null;
    }
  }
  if (regular.length === 0) return null;
  return regular.join(' ') + (off.length > 0 ? `（${off.join('、')}休み）` : '');
}

function rangesForDay(rules: DayRule[], date: JstNow): TimeRange[] | null {
  const mentions = (key: string) => rules.some((r) => r.days?.has(key));
  let key = WEEK[date.weekday];
  if (isJapaneseHoliday(date)) {
    if (mentions('祝日')) key = '祝日';
    else if (rules.some((r) => r.days)) return null; // 공휴일 영업 여부가 적혀 있지 않음
  } else if (isJapaneseHoliday(shiftDay(date, 1)) && mentions('祝前日')) {
    key = '祝前日';
  }
  // 같은 요일을 여러 번 적은 경우 뒤의 규칙이 우선
  const specific = rules.filter((r) => r.days?.has(key));
  if (specific.length > 0) return specific[specific.length - 1].ranges;
  return rules.filter((r) => r.days === null).flatMap((r) => r.ranges);
}

function isClosedDay(text: string, date: JstNow): boolean {
  const spec = new RegExp(
    `(${DAY_TOKEN}(?:\\s*(?:${TILDE}|[、,，・/])\\s*${DAY_TOKEN})*)\\s*(?:定休|休館|休園|休業|休み)`
  );
  for (const note of text.match(/[（(][^）)]*[）)]/g) ?? []) {
    const days = note.match(spec);
    if (!days) continue;
    const closed = parseDays(days[1]);
    const holiday = isJapaneseHoliday(date);
    if (holiday ? closed.has('祝日') : closed.has(WEEK[date.weekday])) return true;
  }
  return false;
}

function formatClock(minutes: number): string {
  const inDay = minutes % DAY;
  const label = `${Math.floor(inDay / 60)}:${String(inDay % 60).padStart(2, '0')}`;
  return minutes >= DAY ? `翌${label}` : label;
}

export function getOpenStatus(text: string | undefined, now: JstNow): OpenStatus {
  if (!text) return { state: 'unknown' };
  if (/散策自由|通行自由/.test(text)) return { state: 'open' };

  const rules = parseJapaneseRules(text);
  if (rules.length === 0 || rules.every((r) => r.ranges.length === 0)) {
    return { state: 'unknown' };
  }

  const yesterday = shiftDay(now, -1);
  let isUnknown = false;

  // 어제 시작해 자정을 넘긴 영업(예: 17:00〜翌5:00)도 함께 확인
  for (const [date, offset] of [
    [now, 0],
    [yesterday, DAY],
  ] as const) {
    if (isClosedDay(text, date)) continue;
    const ranges = rangesForDay(rules, date);
    if (ranges === null) {
      if (offset === 0) isUnknown = true;
      continue;
    }
    for (const range of ranges) {
      const at = now.minutes + offset;
      if (at < range.start || at >= range.end) continue;
      if (range.end - range.start >= DAY) return { state: 'open' };
      const end = range.end - offset;
      return { state: 'open', minutesLeft: range.end - at, closesAt: formatClock(end) };
    }
  }
  return { state: isUnknown ? 'unknown' : 'closed' };
}

/** 도착해서 잠시라도 머물 수 있어야 "지금 갈 수 있는 곳"으로 본다. */
const MIN_STAY_MINUTES = 15;

export function canVisitNow(status: OpenStatus, walkingMinutes: number): boolean {
  if (status.state === 'closed') return false;
  if (status.minutesLeft === undefined) return true;
  return status.minutesLeft >= walkingMinutes + MIN_STAY_MINUTES;
}

/** 요일 묶음마다 줄바꿈하고 붙어 있는 시간대를 띄워 읽기 쉽게 만든다. */
export function formatOpenHours(text: string): string {
  return text
    .replace(/(\d{1,2}:\d{2})(?=\d{1,2}:\d{2})/g, '$1 / ')
    .replace(/[）)](?=\d{1,2}:\d{2})/g, '） / ')
    .replace(DAY_SPEC, (m, offset: number) => (offset > 0 ? `\n${m}` : m))
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}
