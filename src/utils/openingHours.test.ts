import { describe, expect, it } from 'vitest';
import {
  canVisitNow,
  formatOpenHours,
  getJstNow,
  getOpenStatus,
  isJapaneseHoliday,
  osmHoursToJapanese,
} from './openingHours';

const at = (iso: string) => getJstNow(new Date(`${iso}:00+09:00`));
const state = (text: string, iso: string) => getOpenStatus(text, at(iso)).state;

// 2026-12-16 = 수요일
describe('getOpenStatus', () => {
  const musch = '月～金: 15:00～翌5:00土、日、祝日: 13:00～翌5:00';

  it('개점 전·영업 중·자정 이후를 구분한다', () => {
    expect(state(musch, '2026-12-16T12:51')).toBe('closed');
    expect(getOpenStatus(musch, at('2026-12-16T23:00'))).toEqual({
      state: 'open',
      minutesLeft: 360,
      closesAt: '翌5:00',
    });
    expect(getOpenStatus(musch, at('2026-12-17T03:00'))).toEqual({
      state: 'open',
      minutesLeft: 120,
      closesAt: '5:00',
    });
    expect(state(musch, '2026-12-17T06:00')).toBe('closed');
  });

  it('월요일 새벽은 일요일 밤 영업으로 판정한다', () => {
    expect(state('日: 18:00～翌2:00', '2026-12-21T01:00')).toBe('open');
    expect(state('月: 18:00～翌2:00', '2026-12-21T01:00')).toBe('closed');
  });

  it('영업일이 아니면 닫힘으로 본다', () => {
    expect(state('金: 10:00～18:00', '2026-12-16T12:00')).toBe('closed');
    expect(state('月、火、木～日、祝日: 13:00～22:00', '2026-12-16T14:00')).toBe('closed');
    expect(state('土～月: 10:00～18:00', '2026-12-20T12:00')).toBe('open');
  });

  it('점심·저녁 사이 브레이크 타임을 인식한다', () => {
    const text =
      '月～金: 11:30～14:00 （料理L.O. 13:00 ドリンクL.O. 13:00）17:00～23:00 （料理L.O. 22:00）土: 17:00～22:30';
    expect(state(text, '2026-12-16T12:00')).toBe('open');
    expect(state(text, '2026-12-16T15:00')).toBe('closed');
    expect(state(text, '2026-12-16T18:00')).toBe('open');
    expect(state('月～金: 11:30～15:0017:00～22:30', '2026-12-16T16:00')).toBe('closed');
  });

  it('공휴일과 공휴일 전날의 시간을 적용한다', () => {
    const text = '月～木、日、祝日: 11:30～23:00金、祝前日: 11:30～翌2:00土: 11:30～23:30';
    expect(state(text, '2026-11-03T23:30')).toBe('closed'); // 文化の日(화)
    expect(state(text, '2026-11-02T23:30')).toBe('open'); // 공휴일 전날(월)
    expect(state('月～金: 10:00～20:00', '2026-11-03T12:00')).toBe('unknown');
  });

  it('큐레이션 장소의 표기를 처리한다', () => {
    expect(state('24時間開放（屋上デッキ）', '2026-12-16T03:00')).toBe('open');
    expect(state('散策自由（店舗は夕方〜深夜）', '2026-12-16T03:00')).toBe('open');
    expect(state('10:00〜18:00（木曜休館）', '2026-12-17T12:00')).toBe('closed');
    expect(state('10:00〜18:00（木曜休館）', '2026-12-16T12:00')).toBe('open');
    expect(state('11:00〜25:00（フロアにより異なる）', '2026-12-17T00:30')).toBe('open');
  });

  it('해석할 수 없으면 추측하지 않는다', () => {
    expect(state('営業時間は公式情報をご確認ください', '2026-12-16T12:00')).toBe('unknown');
    expect(getOpenStatus(undefined, at('2026-12-16T12:00')).state).toBe('unknown');
  });
});

describe('canVisitNow', () => {
  it('도착하자마자 닫는 곳은 제외한다', () => {
    expect(canVisitNow({ state: 'open', minutesLeft: 20 }, 10)).toBe(false);
    expect(canVisitNow({ state: 'open', minutesLeft: 60 }, 10)).toBe(true);
    expect(canVisitNow({ state: 'unknown' }, 10)).toBe(true);
  });
});

describe('isJapaneseHoliday', () => {
  it.each([
    ['2026-01-01', true],
    ['2026-03-20', true], // 春分の日
    ['2026-05-06', true], // 振替休日
    ['2026-09-22', true], // 国民の休日
    ['2026-09-23', true], // 秋分の日
    ['2026-12-16', false],
    ['2026-12-25', false],
  ])('%s → %s', (date, expected) => {
    expect(isJapaneseHoliday(at(`${date}T12:00`))).toBe(expected);
  });
});

describe('osmHoursToJapanese', () => {
  it('단순한 형식만 변환한다', () => {
    const text = osmHoursToJapanese('Mo-Fr 09:00-17:00; Sa 10:00-12:00; We off');
    expect(text).toBe('月～金: 09:00～17:00 土: 10:00～12:00（水休み）');
    expect(state(text!, '2026-12-16T12:00')).toBe('closed');
    expect(state(text!, '2026-12-17T12:00')).toBe('open');
    expect(osmHoursToJapanese('24/7')).toBe('24時間開放');
    expect(osmHoursToJapanese('Apr-Sep: sunrise-sunset')).toBeNull();
  });
});

it('formatOpenHours는 요일 묶음마다 줄을 바꾼다', () => {
  expect(formatOpenHours('月～金: 11:30～15:0017:00～22:30土、日: 11:30～22:30')).toBe(
    '月～金: 11:30～15:00 / 17:00～22:30\n土、日: 11:30～22:30'
  );
});
