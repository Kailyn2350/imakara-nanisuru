import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiQuota, DAILY_GOOGLE_PHOTOS, MONTHLY_GOOGLE_PHOTOS, type QuotaNamespace } from './aiQuota';
import { DETAIL_FIELDS, findGooglePhoto, isPhotoTarget, SEARCH_FIELDS } from './googlePhoto';
import { onRequestPost } from '../../functions/api/photo';

const target = { name: '牛角 新宿店', lat: 35.69, lng: 139.7 };
const env = (quota?: QuotaNamespace) => ({ GOOGLE_MAPS_API_KEY: 'test-key', AI_QUOTA: quota });

function counter(): QuotaNamespace {
  const data = new Map<string, unknown>();
  const object = new AiQuota({
    storage: {
      get: async <T,>(key: string) => data.get(key) as T | undefined,
      put: async (key, value) => void data.set(key, value),
      setAlarm: async () => undefined,
      deleteAll: async () => data.clear(),
    },
  });
  return { idFromName: (name) => name, get: () => object };
}

function mockGoogle(photos: unknown[] = [{
  name: 'places/abc/photos/xyz',
  googleMapsUri: 'https://maps.google.com/photo',
  authorAttributions: [{ displayName: 'Taro', uri: '//maps.google.com/maps/contrib/1' }],
}]) {
  const google = vi.fn(async (url: string, _init?: RequestInit) => {
    if (url.endsWith('places:searchText')) return Response.json({ places: [{ id: 'abc' }] });
    if (url.includes('/media')) return Response.json({ photoUri: 'https://lh3.example/p.jpg' });
    return Response.json({ photos });
  });
  vi.stubGlobal('fetch', google);
  const media = () => google.mock.calls.filter(([url]) => url.includes('/media')).length;
  return { google, media };
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('구글 지도 사진', () => {
  it('무료 필드만 요청하고 작가와 출처를 함께 돌려준다', async () => {
    const { google } = mockGoogle();
    expect(await findGooglePhoto(target, env(counter()))).toEqual({
      url: 'https://lh3.example/p.jpg',
      author: 'Taro',
      authorUrl: 'https://maps.google.com/maps/contrib/1',
      mapsUrl: 'https://maps.google.com/photo',
    });
    const masks = google.mock.calls.map(
      ([, init]) => (init?.headers as Record<string, string>)['X-Goog-FieldMask']
    );
    expect(masks).toEqual(['places.id', 'id,photos', undefined]);
    expect([SEARCH_FIELDS, DETAIL_FIELDS]).toEqual(['places.id', 'id,photos']);
  });

  it('하루와 한 달 상한을 넘기면 유료 사진 호출을 하지 않는다', async () => {
    const { media } = mockGoogle();
    const quota = counter();
    vi.useFakeTimers({ toFake: ['Date'] });
    // 미국 태평양 시간으로 1월 1일부터 31일까지, 매일 상한보다 많이 찾는다
    for (let day = 1; day <= 31; day++) {
      vi.setSystemTime(new Date(Date.UTC(2027, 0, day, 20)));
      const before = media();
      for (let i = 0; i < DAILY_GOOGLE_PHOTOS + 3; i++) await findGooglePhoto(target, env(quota));
      expect(media() - before).toBeLessThanOrEqual(DAILY_GOOGLE_PHOTOS);
    }
    expect(media()).toBe(MONTHLY_GOOGLE_PHOTOS);
    expect(DAILY_GOOGLE_PHOTOS * 31).toBeLessThan(1000);
    // 다음 달이 되면 다시 쓸 수 있다
    vi.setSystemTime(new Date(Date.UTC(2027, 1, 1, 20)));
    expect(await findGooglePhoto(target, env(quota))).not.toBeNull();
  });

  it('횟수를 셀 수 없거나 쓸 사진이 없으면 유료 호출을 하지 않는다', async () => {
    const { media } = mockGoogle();
    expect(await findGooglePhoto(target, env(undefined))).toBeNull();
    const broken: QuotaNamespace = {
      idFromName: (name) => name,
      get: () => ({ fetch: async () => Promise.reject(new Error('down')) }),
    };
    await expect(findGooglePhoto(target, env(broken))).rejects.toThrow('down');
    expect(media()).toBe(0);
    const noAuthor = mockGoogle([{ name: 'places/abc/photos/xyz' }]);
    expect(await findGooglePhoto(target, env(counter()))).toBeNull();
    expect(noAuthor.media()).toBe(0);
  });

  it('키가 없거나 다른 사이트에서 온 요청이면 구글을 부르지 않는다', async () => {
    const { google } = mockGoogle();
    const ask = (origin: string, body: unknown, key?: string) =>
      onRequestPost({
        request: new Request('https://imakarago.com/api/photo', {
          method: 'POST',
          headers: { Origin: origin },
          body: JSON.stringify(body),
        }),
        env: { GOOGLE_MAPS_API_KEY: key, AI_QUOTA: counter() },
      });
    expect(await (await ask('https://imakarago.com', target)).json()).toEqual({ photo: null });
    expect((await ask('https://evil.example', target, 'k')).status).toBe(403);
    expect((await ask('https://imakarago.com', { name: 'x' }, 'k')).status).toBe(400);
    expect(google).not.toHaveBeenCalled();
    expect(isPhotoTarget({ ...target, lat: 51 })).toBe(false);
  });
});
