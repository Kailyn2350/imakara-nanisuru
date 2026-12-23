import { describe, expect, it } from 'vitest';
import { AiQuota, DAILY_AI_CALLS, quotaKey, takeQuota, type QuotaNamespace } from './aiQuota';

function namespace(): QuotaNamespace {
  const objects = new Map<unknown, AiQuota>();
  const make = () => {
    const data = new Map<string, unknown>();
    return new AiQuota({
      storage: {
        get: async <T,>(key: string) => data.get(key) as T | undefined,
        put: async (key, value) => void data.set(key, value),
        setAlarm: async () => undefined,
        deleteAll: async () => data.clear(),
      },
    });
  };
  return {
    idFromName: (name) => name,
    get: (id) => {
      if (!objects.has(id)) objects.set(id, make());
      return objects.get(id)!;
    },
  };
}

describe('AI 하루 횟수', () => {
  it('주소마다 따로 세고 한도를 넘으면 막는다', async () => {
    const quota = namespace();
    for (let i = 0; i < DAILY_AI_CALLS; i++) expect(await takeQuota(quota, '1.1.1.1')).toBe(true);
    expect(await takeQuota(quota, '1.1.1.1')).toBe(false);
    expect(await takeQuota(quota, '2.2.2.2')).toBe(true);
  });

  it('세는 데 실패하면 이용을 막지 않는다', async () => {
    const broken: QuotaNamespace = {
      idFromName: (name) => name,
      get: () => ({ fetch: async () => Promise.reject(new Error('down')) }),
    };
    expect(await takeQuota(broken, '1.1.1.1')).toBe(true);
    expect(await takeQuota(undefined, '1.1.1.1')).toBe(true);
  });

  it('IPv6는 같은 집이면 한 주소로 본다', () => {
    expect(quotaKey('2001:db8:1:2:aaaa::1')).toBe(quotaKey('2001:db8:1:2:bbbb:1:2:3'));
    expect(quotaKey('2001:db8::1')).toBe('2001:db8:0:0');
    expect(quotaKey('2001:db8:1:2::1')).not.toBe(quotaKey('2001:db8:1:3::1'));
  });
});
