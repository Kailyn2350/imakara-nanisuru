interface NamedPoint {
  name: string;
  lat: number;
  lng: number;
}

const compact = (name: string) => name.toLowerCase().replace(/[\s・（）()「」]/g, '');

/**
 * 직접 정리한 장소(curated)와 지도 데이터의 장소가 같은 곳인지.
 * 표기가 조금씩 달라서(東京都庁 展望室（南展望室） / 東京都庁展望室 南) 250m 안에서 이름이 겹치는지로 본다.
 */
export function isSamePlace(curated: NamedPoint, other: NamedPoint): boolean {
  const dy = (curated.lat - other.lat) * 111320;
  const dx = (curated.lng - other.lng) * 111320 * Math.cos((curated.lat * Math.PI) / 180);
  const meters = Math.hypot(dx, dy);
  const full = compact(curated.name);
  const base = compact(curated.name.replace(/（[^）]*）|\([^)]*\)/g, ''));
  const otherName = compact(other.name);
  // 큰 공원은 데이터마다 중심 좌표가 수백 m씩 다르다 (代々木公園)
  const isLargePark = base.length >= 5 && base.endsWith('公園') && otherName.endsWith(base);
  if (meters > (isLargePark ? 1000 : 250)) return false;

  if (otherName.length < 4) return otherName === full;
  // 蔦屋書店 代官山 처럼 낱말 순서만 다른 경우도 같은 곳으로 본다
  if (other.name.split(/\s+/).every((word) => full.includes(compact(word)))) return true;
  return base.length >= 4 && otherName.includes(base);
}
