import { useEffect, useState } from 'react';
import type { GooglePhoto } from '../server/googlePhoto';
import type { PlaceItem } from '../types/place';

/** 화면을 오가도 같은 장소를 두 번 부르지 않게 창이 열려 있는 동안만 기억한다 (저장하지 않는다) */
const asked = new Map<string, Promise<GooglePhoto | null>>();

function ask({ id, name, lat, lng }: PlaceItem): Promise<GooglePhoto | null> {
  const known = asked.get(id);
  if (known) return known;
  const request = fetch('/api/photo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, lat, lng }),
  })
    .then(async (res) =>
      res.ok ? ((await res.json()) as { photo: GooglePhoto | null }).photo : null
    )
    .catch(() => null);
  asked.set(id, request);
  return request;
}

/** 사진이 없는 장소의 구글 지도 사진. enabled 가 아니면 부르지 않는다. */
export function useGooglePhoto(place: PlaceItem | undefined, enabled: boolean): GooglePhoto | null {
  const [found, setFound] = useState<{ id: string; photo: GooglePhoto | null } | null>(null);
  const wanted = enabled && place && !place.imageUrl ? place : undefined;
  useEffect(() => {
    if (!wanted) return;
    let active = true;
    void ask(wanted).then((photo) => active && setFound({ id: wanted.id, photo }));
    return () => {
      active = false;
    };
  }, [wanted]);
  return wanted && found?.id === wanted.id ? found.photo : null;
}
