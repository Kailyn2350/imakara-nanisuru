/**
 * 한 접속 주소가 하루에 AI를 부를 수 있는 횟수를 센다 (봇이 무료 한도를 다 쓰지 못하게).
 * 휴대폰은 여러 사람이 한 주소를 함께 쓰므로 넉넉하게 두고, 한 사람의 하루 5번 제한은 브라우저에서 한다.
 */
export const DAILY_AI_CALLS = 150; // 추천 한 번에 5~6회
/** 구글 사진은 한 달 1,000장까지 무료라, 그 전에 멈춘다 */
export const MONTHLY_GOOGLE_PHOTOS = 900;
/** 하루에 몰려도 멈추게 한다. 31일 내내 다 써도 930장이라 무료 한도 안이다. */
export const DAILY_GOOGLE_PHOTOS = 30;
const KEEP_MS = 36 * 60 * 60 * 1000;

interface QuotaStub {
  fetch(url: string): Promise<Response>;
}
export interface QuotaNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): QuotaStub;
}
interface QuotaState {
  storage: {
    get<T>(key: string): Promise<T | undefined>;
    put(key: string, value: unknown): Promise<void>;
    setAlarm(time: number): Promise<void>;
    deleteAll(): Promise<void>;
  };
}

const jstDay = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

/** 구글의 무료 한도는 미국 태평양 시간의 달을 기준으로 다시 시작한다 (YYYY-MM-DD) */
const pacificDay = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

/** IPv6는 한 집이 /64를 통째로 쓰므로 앞 네 묶음까지만 같은 주소로 본다 */
export function quotaKey(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::');
  const front = head ? head.split(':') : [];
  const back = tail ? tail.split(':') : [];
  const missing = tail === undefined ? 0 : Math.max(0, 8 - front.length - back.length);
  return [...front, ...Array<string>(missing).fill('0'), ...back].slice(0, 4).join(':');
}

/** 주소는 그대로 저장하지 않고 변환한 값과 횟수만 이틀 안에 지워지게 둔다 */
export class AiQuota {
  constructor(private state: QuotaState) {}

  async fetch(request: Request | string): Promise<Response> {
    const url = typeof request === 'string' ? request : request.url;
    if (new URL(url).pathname === '/photos') return this.takePhoto();
    const day = jstDay();
    const saved = await this.state.storage.get<{ day: string; count: number }>('use');
    const count = saved?.day === day ? saved.count + 1 : 1;
    if (count <= DAILY_AI_CALLS) await this.state.storage.put('use', { day, count });
    if (count === 1) await this.state.storage.setAlarm(Date.now() + KEEP_MS);
    return Response.json({ ok: count <= DAILY_AI_CALLS });
  }

  /** 사이트 전체가 쓴 구글 사진 수. 오늘 몫과 이번 달 몫이 모두 남아야 허락한다. */
  private async takePhoto(): Promise<Response> {
    const day = pacificDay();
    const saved = await this.state.storage.get<{ day: string; today: number; month: number }>(
      'photos'
    );
    const today = saved?.day === day ? saved.today : 0;
    const month = saved?.day.slice(0, 7) === day.slice(0, 7) ? saved.month : 0;
    if (today >= DAILY_GOOGLE_PHOTOS || month >= MONTHLY_GOOGLE_PHOTOS)
      return Response.json({ ok: false });
    await this.state.storage.put('photos', { day, today: today + 1, month: month + 1 });
    return Response.json({ ok: true });
  }

  async alarm(): Promise<void> {
    await this.state.storage.deleteAll();
  }
}

/** 횟수가 남았으면 true. 세는 데 실패하면 이용을 막지 않는다. */
export async function takeQuota(quota: QuotaNamespace | undefined, ip: string): Promise<boolean> {
  if (!quota) return true;
  try {
    const bytes = new TextEncoder().encode(`imakara:${quotaKey(ip)}`);
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const name = [...hash].map((b) => b.toString(16).padStart(2, '0')).join('');
    const res = await quota.get(quota.idFromName(name)).fetch('https://quota/');
    return ((await res.json()) as { ok: boolean }).ok;
  } catch (err) {
    console.error('AI quota failed', err instanceof Error ? err.message : err);
    return true;
  }
}
