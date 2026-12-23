import type { CuratedSpot, PlaceItem } from '../types/place';
import spotsData from '../data/spots.json';
import { lookupChainShop } from './chainShops';
import { lookupHotPepperShop, type RecommendEnv } from './hotpepper';
import { lookupOsmSpot, lookupWikiSpot } from './overpassSpots';

/**
 * 공유 링크(/s?hp=…)의 장소를 번호로 다시 찾는다.
 * 가게 이름이나 설명은 링크에 싣지 않으므로, 링크를 고쳐 엉뚱한 문구를 띄울 수 없다.
 */
export async function lookupPlace(
  params: URLSearchParams,
  env: RecommendEnv
): Promise<PlaceItem | null> {
  const id = (key: string, form: RegExp) => {
    const value = params.get(key);
    return value && form.test(value) ? value : null;
  };
  const place = await find();
  // 보낸 사람이 있던 곳에서의 거리는 알리지 않는다
  return place && { ...place, distanceMeters: 0, walkingMinutes: 0, shared: true };

  async function find(): Promise<PlaceItem | null> {
    const shop = id('hp', /^J\d{9}$/);
    if (shop) return lookupHotPepperShop(shop, env);

    const spotId = id('spot', /^spot_\w{1,60}$/);
    const spot = spotId && (spotsData as CuratedSpot[]).find((s) => s.id === spotId);
    if (spot) return { ...spot, source: 'curated_spot', distanceMeters: 0, walkingMinutes: 0 };

    const wiki = id('wiki', /^\d{1,10}$/);
    if (wiki) return lookupWikiSpot(wiki);

    const chain = id('chain', /^[nwr]\d{1,12}$/);
    if (chain) return lookupChainShop(chain);

    const osm = id('osm', /^[nwr]\d{1,12}$/);
    if (osm) return lookupOsmSpot(osm);
    return null;
  }
}
