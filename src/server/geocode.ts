export interface GeocodeResultItem {
  id: string;
  name: string;
  subLabel: string;
  lat: number;
  lng: number;
}

export interface GeocodeResponse {
  results: GeocodeResultItem[];
}

interface GsiFeature {
  geometry?: { coordinates?: [number, number] }; // [lng, lat]
  properties?: { title?: string };
}

interface NominatimItem {
  place_id: number;
  display_name: string;
  name?: string;
  lat: string;
  lon: string;
  type?: string;
  class?: string;
}

async function searchNominatim(query: string, lang: string): Promise<GeocodeResultItem[]> {
  const url =
    `https://nominatim.openstreetmap.org/search?format=json&countrycodes=jp` +
    `&accept-language=${lang},ja&limit=6&q=${encodeURIComponent(query)}`;

  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'ImakaraNanisuruApp/1.0 (https://imakarago.com)',
      },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as NominatimItem[];

    return data.map((item) => {
      const parts = item.display_name.split(/,\s*/);
      const primary = (item.name || parts[0] || query).trim();
      const subParts = parts
        .slice(1)
        .filter((p) => !/^(日本|일본|Japan)$/.test(p) && !/^\d{3}-\d{4}$/.test(p))
        .slice(0, 3)
        .reverse();

      return {
        id: `nom_${item.place_id}`,
        name: primary,
        subLabel: subParts.join(' ') || '日本',
        lat: Number(item.lat),
        lng: Number(item.lon),
      };
    });
  } catch {
    return [];
  }
}

async function searchGsiJapan(query: string): Promise<GeocodeResultItem[]> {
  const url = `https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(query)}`;

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'ImakaraNanisuruApp/1.0' },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as GsiFeature[];

    return data
      .filter((feat) => feat.properties?.title?.includes(query))
      .slice(0, 6)
      .reduce<GeocodeResultItem[]>((acc, feat, idx) => {
        const coords = feat.geometry?.coordinates;
        const title = feat.properties?.title?.trim();
        if (!coords || !title) return acc;
        acc.push({
          id: `gsi_${idx}_${title}`,
          name: title,
          subLabel: '住所・地名',
          lat: coords[1],
          lng: coords[0],
        });
        return acc;
      }, []);
  } catch {
    return [];
  }
}

export async function searchJapanLocations(
  rawQuery: string,
  lang: 'ja' | 'ko' | 'en' = 'ja'
): Promise<GeocodeResponse> {
  const query = rawQuery.trim();
  if (query.length < 1) {
    return { results: [] };
  }

  // Nominatim(역·랜드마크·동네명 강함) + 国土地理院(일본 주소 초고속) 병렬 조회
  const [nomResults, gsiResults] = await Promise.all([
    searchNominatim(query, lang),
    searchGsiJapan(query),
  ]);

  const seen = new Set<string>();
  const merged: GeocodeResultItem[] = [];

  for (const item of [...nomResults, ...gsiResults]) {
    const key = `${item.name}_${item.lat.toFixed(2)}_${item.lng.toFixed(2)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }

  return {
    results: merged.slice(0, 8),
  };
}
