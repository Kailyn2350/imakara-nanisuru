import type { AnswerRecord, PlaceItem } from '../types/place';
import { getTagLabel } from './i18n';

const TOO_BROAD = new Set(['food_drink', 'study_work', 'walk_view', 'indoor_play']);
const COMPANIONS = new Set(['solo', 'couple', 'friends', 'group']);

/** 사용자가 고른 조건 중 이 장소가 실제로 충족하는 것만 추천 이유로 보여 준다. */
export function getMatchedReasons(place: PlaceItem, answers: AnswerRecord[]): string[] {
  const selected = answers.flatMap((a) => [a.tag, ...(a.extraTags ?? [])]);
  return [...new Set(selected)]
    .filter(
      (tag) =>
        place.tags.includes(tag) &&
        !TOO_BROAD.has(tag) &&
        !/^(brand|dish)_/.test(tag) &&
        !COMPANIONS.has(tag)
    )
    .map(getTagLabel)
    .slice(0, 4);
}
