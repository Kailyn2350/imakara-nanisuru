import React from 'react';
import { ChevronRight, Ticket } from 'lucide-react';
import { useApp } from '../context/AppContext';
import presetsData from '../data/presets.json';
import { getLocale, t } from '../utils/i18n';
import { calculateDistanceMeters } from '../utils/location';
import { localizePresets, partnerSearchName } from '../utils/localize';
import { getAreaBanner, getPartnerLinks } from '../utils/partners';
import { trackEvent } from '../utils/track';
import type { StationPreset } from '../types/place';

const presets = localizePresets(presetsData as StationPreset[]);

/** 결과 화면 맨 아래의 제휴 배너 하나. 카드에 이미 예약 링크가 있으면 겹치지 않게 숨긴다. */
export const PartnerBanner: React.FC = () => {
  const { results, currentIndex } = useApp();
  const place = results[currentIndex];
  if (!place || getPartnerLinks(place, getLocale(), partnerSearchName(place)).length > 0)
    return null;

  const near = presets
    .map((p) => ({
      name: p.name,
      meters: calculateDistanceMeters(place.lat, place.lng, p.lat, p.lng),
    }))
    .sort((a, b) => a.meters - b.meters)[0];
  const banner = getAreaBanner(getLocale(), near && near.meters <= 4000 ? near.name : null, place);

  return (
    <aside aria-label={t('ad.slotAria')} className="px-5 pt-2 md:px-8">
      <a
        href={banner.url}
        target="_blank"
        rel="noopener noreferrer sponsored"
        onClick={() => trackEvent(`banner_${banner.id}_${getLocale()}`)}
        className="flex min-h-[76px] items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-600 dark:bg-orange-500/15 dark:text-orange-300">
          <Ticket className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-slate-800 dark:text-slate-100">
            {banner.area ? t('ad.areaTitle', { area: banner.area }) : t('ad.title')}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="rounded border border-slate-400 px-1 text-[10px] font-bold text-slate-600 dark:border-slate-500 dark:text-slate-300">
              {t('result.adLabel')}
            </span>
            {t('ad.partner', { partner: banner.partner })}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
      </a>
    </aside>
  );
};
