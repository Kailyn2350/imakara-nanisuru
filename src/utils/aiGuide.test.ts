import { describe, expect, it } from 'vitest';
import type { AnswerRecord, PlaceItem } from '../types/place';
import { isKnownChain } from './chains';
import { isCandidates } from '../server/aiGuide';
import { applyRanking, mergePlaces, toCandidate } from './aiGuide';

const place = (id: string, extra: Partial<PlaceItem> = {}): PlaceItem => ({
  id,
  source: 'curated_spot',
  name: `name-${id}`,
  category: '夜景',
  description: `about-${id}`,
  imageUrl: null,
  lat: 0,
  lng: 0,
  distanceMeters: 300,
  walkingMinutes: 4,
  budgetText: '無料',
  openHoursText: '24時間',
  tags: ['night_view'],
  ...extra,
});

describe('AI 후보', () => {
  it('핫페퍼 가게는 이름과 소개 글을 넘기지 않는다', () => {
    expect(toCandidate(place('a')).facts).toContain('name-a: about-a');
    const shop = toCandidate(place('b', { source: 'hotpepper' }));
    expect(shop.facts).not.toMatch(/name-b|about-b/);
    expect(isCandidates([shop, toCandidate(place('c', { description: 'あ'.repeat(500) }))])).toBe(true);
  });

  it('두 검색 결과를 번갈아 합치고 같은 장소는 한 번만 넣는다', () => {
    const merged = mergePlaces([[place('a'), place('b')], [place('c'), place('a'), place('d')]], 3);
    expect(merged.map((p) => p.id)).toEqual(['a', 'c', 'b']);
    expect(mergePlaces([], 3)).toEqual([]);
  });

  it('AI 순서를 앞에 두고 나머지를 잃지 않는다', () => {
    const answers: AnswerRecord[] = [
      { questionId: 'q1_companion', optionId: 'a', tag: 'couple', label: '연인' },
      { questionId: 'ai_1', optionId: '0', tag: '', label: '조용한 곳' },
    ];
    const ranked = applyRanking(
      [place('a'), place('b'), place('c')],
      [{ index: 2, answer: 1 }, { index: 7, answer: 1 }, { index: 0, answer: 0 }],
      answers
    );
    expect(ranked.map((p) => [p.id, p.aiRank, p.aiMatch])).toEqual([
      ['c', 1, '조용한 곳'],
      ['a', 2, undefined],
      ['b', undefined, undefined],
    ]);
  });
});

describe('체인점 구분', () => {
  it('잘 알려진 체인만 체인으로 본다', () => {
    expect(isKnownChain('一軒め酒場 横浜西口店')).toBe(true);
    expect(isKnownChain('鳥貴族 渋谷店')).toBe(true);
    expect(isKnownChain('レトロ居酒屋 大阪屋 梅田店')).toBe(false);
  });
});
