import type { QuotaNamespace } from './aiQuota';

/**
 * 사진이 없는 1순위 장소에만 쓰는 구글 지도 사진.
 * 장소 찾기와 사진 이름 조회는 무료 필드(IDs Only)만 요청한다. 필드를 하나라도 더하면 유료 구간이 되므로 바꾸지 말 것.
 * 유료인 사진 호출은 월 무료 한도(1,000장)보다 낮은 상한을 넘기지 않는다.
 */
const PLACES = 'https://places.googleapis.com/v1';
export const SEARCH_FIELDS = 'places.id';
export const DETAIL_FIELDS = 'id,photos';
/** 이름은 맞아도 다른 동네 지점일 수 있어 장소 둘레(약 150m)에서만 찾는다 */
const NEARBY_DEGREES = 0.0014;
const TIMEOUT_MS = 4000;

export interface PhotoTarget {
  name: string;
  lat: number;
  lng: number;
}
export interface GooglePhoto {
  url: string;
  author: string;
  authorUrl: string | null;
  mapsUrl: string | null;
}
export interface PhotoEnv {
  GOOGLE_MAPS_API_KEY?: string;
  AI_QUOTA?: QuotaNamespace;
}

interface PhotoInfo {
  name?: string;
  googleMapsUri?: string;
  authorAttributions?: { displayName?: string; uri?: string }[];
}

const httpsUrl = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const url = value.startsWith('//') ? `https:${value}` : value;
  return url.startsWith('https://') ? url : null;
};

export function isPhotoTarget(body: unknown): body is PhotoTarget {
  const { name, lat, lng } = (body ?? {}) as Record<string, unknown>;
  return (
    typeof name === 'string' &&
    name.trim().length > 0 &&
    name.length <= 100 &&
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    lat > 20 &&
    lat < 46 &&
    lng > 122 &&
    lng < 154
  );
}

/** 이번 달 몫이 남았으면 하나 쓰고 true. 세지 못하면 요금이 나올 수 있으므로 부르지 않는다. */
async function takeMonthlyPhoto(quota: QuotaNamespace | undefined): Promise<boolean> {
  if (!quota) return false;
  const res = await quota.get(quota.idFromName('google-photos')).fetch('https://quota/photos');
  return ((await res.json()) as { ok?: boolean }).ok === true;
}

async function call<T>(path: string, key: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${PLACES}/${path}`, {
    ...init,
    headers: { 'X-Goog-Api-Key': key, ...init.headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Google Places ${res.status}`);
  return (await res.json()) as T;
}

export async function findGooglePhoto(
  { name, lat, lng }: PhotoTarget,
  env: PhotoEnv
): Promise<GooglePhoto | null> {
  const key = env.GOOGLE_MAPS_API_KEY;
  if (!key) return null;

  const found = await call<{ places?: { id?: string }[] }>('places:searchText', key, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-FieldMask': SEARCH_FIELDS },
    body: JSON.stringify({
      textQuery: name,
      languageCode: 'ja',
      pageSize: 1,
      locationRestriction: {
        rectangle: {
          low: { latitude: lat - NEARBY_DEGREES, longitude: lng - NEARBY_DEGREES },
          high: { latitude: lat + NEARBY_DEGREES, longitude: lng + NEARBY_DEGREES },
        },
      },
    }),
  });
  const id = found.places?.[0]?.id;
  if (!id) return null;

  const detail = await call<{ photos?: PhotoInfo[] }>(`places/${encodeURIComponent(id)}`, key, {
    headers: { 'X-Goog-FieldMask': DETAIL_FIELDS },
  });
  // 작가 이름을 밝힐 수 없는 사진은 쓰지 않는다
  const photo = detail.photos?.find((p) => p.name && p.authorAttributions?.[0]?.displayName);
  if (!photo?.name) return null;

  // 여기부터 유료 호출
  if (!(await takeMonthlyPhoto(env.AI_QUOTA))) return null;
  const media = await call<{ photoUri?: string }>(
    `${photo.name}/media?maxWidthPx=960&skipHttpRedirect=true`,
    key
  );
  const url = httpsUrl(media.photoUri);
  const author = photo.authorAttributions![0];
  if (!url) return null;
  return {
    url,
    author: author.displayName!,
    authorUrl: httpsUrl(author.uri),
    mapsUrl: httpsUrl(photo.googleMapsUri),
  };
}
