import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Clock,
  Wallet,
  ExternalLink,
  RefreshCw,
  SlidersHorizontal,
  RotateCcw,
  Sparkles,
  AlertTriangle,
  Navigation,
  Compass,
  Utensils,
  Waves,
  Gamepad2,
  MessageSquareText,
  Star,
  Info,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildGoogleMapsUrl, formatDistance } from '../utils/location';
import { getTagLabel, t } from '../utils/i18n';
import type { PlaceItem } from '../types/place';

function getFallbackStyle(place: PlaceItem): {
  gradient: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  if (place.source === 'hotpepper' || place.tags.includes('food_drink')) {
    return {
      gradient: 'from-amber-500 via-orange-500 to-rose-500',
      Icon: Utensils,
    };
  }
  if (place.tags.includes('indoor_play')) {
    return {
      gradient: 'from-violet-600 via-indigo-600 to-blue-600',
      Icon: Gamepad2,
    };
  }
  if (place.tags.includes('waterside') || place.tags.includes('night_view')) {
    return {
      gradient: 'from-slate-800 via-indigo-900 to-cyan-800',
      Icon: Waves,
    };
  }
  return {
    gradient: 'from-emerald-600 via-teal-600 to-cyan-600',
    Icon: Compass,
  };
}

function getDisplayTags(place: PlaceItem): string[] {
  const priority = place.tags.filter(
    (tag) => !['food_drink', 'walk_view', 'indoor_play', 'outdoor', 'indoor'].includes(tag)
  );
  return priority.slice(0, 3);
}

export const ResultCard: React.FC = () => {
  const {
    results,
    currentIndex,
    isMockData,
    radiusExpanded,
    nextCandidate,
    tweakLastCondition,
    restartAll,
    expandSearchRadius,
    openProModal,
  } = useApp();

  const isExhausted = results.length === 0 || currentIndex >= results.length;
  const activePlaceId = !isExhausted ? results[currentIndex]?.id : undefined;
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [activePlaceId]);

  if (isExhausted) {
    return (
      <div className="mx-auto w-full max-w-md px-5 pt-6 pb-4 animate-fade-slide-up md:pt-12">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
            <Compass className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            {t('result.emptyTitle')}
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {t('result.emptySubtitle')}
          </p>

          <div className="mt-6 space-y-2.5">
            {!radiusExpanded && (
              <button
                type="button"
                onClick={() => void expandSearchRadius()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3.5 text-sm font-bold text-white shadow-md shadow-indigo-600/20 transition-all hover:bg-indigo-700 active:scale-[0.98]"
              >
                <Compass className="h-4 w-4" />
                <span>{t('result.expandRadius')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={tweakLastCondition}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>{t('result.tweakCondition')}</span>
            </button>

            <button
              type="button"
              onClick={restartAll}
              className="flex w-full items-center justify-center gap-1.5 py-2.5 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t('result.restart')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const place = results[currentIndex];
  const { gradient, Icon: FallbackIcon } = getFallbackStyle(place);
  const displayTags = getDisplayTags(place);
  const mapsUrl = buildGoogleMapsUrl(place.lat, place.lng);
  const reviewsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${place.name} ${place.address || ''}`.trim()
  )}`;
  const remainingCount = results.length - currentIndex - 1;

  return (
    <div className="px-5 pt-3 pb-4 md:px-8 md:pt-7">
      {/* Top Status Strip */}
      <div className="mb-3 flex items-center justify-between text-xs md:mb-4">
        <span className="font-bold text-indigo-600 dark:text-indigo-400">
          {t('result.candidateCount', { current: currentIndex + 1, total: results.length })}
        </span>
        {isMockData && (
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
            {t('result.mockBadge')}
          </span>
        )}
      </div>

      {/* Responsive Grid: 1-col on mobile, 12-col split on PC */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-start md:gap-7">
        {/* Main Recommendation Card (Left 7 cols on PC) */}
        <article
          key={place.id}
          className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg shadow-slate-900/5 animate-fade-slide-up md:col-span-7 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/30"
        >
          {/* Hero Image / Gradient Fallback */}
          <div className="relative h-48 w-full overflow-hidden md:h-68">
            {place.imageUrl && !imageFailed ? (
              <img
                src={place.imageUrl}
                alt={place.name}
                className="h-full w-full object-cover"
                loading="eager"
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
              />
            ) : (
              <div
                className={`flex h-full w-full flex-col items-center justify-center bg-gradient-to-br ${gradient} text-white`}
              >
                <FallbackIcon className="h-12 w-12 opacity-90" />
                <span className="mt-2 rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-semibold backdrop-blur-sm">
                  {place.category}
                </span>
              </div>
            )}

            {/* Overlay Category Badge */}
            <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-slate-900/75 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-md">
                {place.category}
              </span>
            </div>

            {/* Closing Soon Warning Badge */}
            {place.isClosingSoon && (
              <div className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-rose-600/95 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>{t('result.closingSoon')}</span>
              </div>
            )}

            {/* Distance Pill */}
            <div className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-slate-800 shadow-sm dark:bg-slate-900/90 dark:text-slate-100">
              <MapPin className="h-3.5 w-3.5 text-indigo-500" />
              <span>
                {t('result.walkMinutes', { minutes: place.walkingMinutes })}（
                {formatDistance(place.distanceMeters)}）
              </span>
            </div>
          </div>

          {/* Card Body */}
          <div className="space-y-4 p-5 md:p-6">
            <div>
              <h2 className="text-xl leading-snug font-extrabold text-slate-900 md:text-2xl dark:text-white">
                {place.name}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {place.description}
              </p>
            </div>

            {/* Metadata Rows */}
            <div className="space-y-2 rounded-2xl bg-slate-50 p-3.5 text-xs dark:bg-slate-800/60">
              <div className="flex items-start gap-2.5 text-slate-700 dark:text-slate-200">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
                <span className="leading-relaxed">{place.openHoursText}</span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200">
                <Wallet className="h-4 w-4 shrink-0 text-emerald-500" />
                <span className="font-semibold">{place.budgetText}</span>
              </div>
              {place.address && (
                <div className="flex items-start gap-2.5 text-slate-500 dark:text-slate-400">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <span className="leading-relaxed">{place.address}</span>
                </div>
              )}
            </div>

            {/* Facility Highlights (Wi-Fi, 個室, 飲み放題, カード可 etc.) */}
            {place.highlights && place.highlights.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {place.highlights.slice(0, 5).map((hl) => (
                  <span
                    key={hl}
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                  >
                    ✓ {hl}
                  </span>
                ))}
              </div>
            )}

            {/* Gentle Fallback Condition Note */}
            {place.conditionNote && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{place.conditionNote}</span>
              </div>
            )}

            {/* Phase 2 Reviews (when available) + 0-yen Google Maps Reviews Shortcut */}
            {place.reviews && place.reviews.length > 0 ? (
              <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  ピックアップ口コミ
                </div>
                {place.reviews.slice(0, 2).map((rev, idx) => (
                  <div key={idx} className="space-y-0.5 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      <span>{rev.rating.toFixed(1)}</span>
                      <span className="text-[11px] font-normal text-slate-400">{rev.author}</span>
                    </div>
                    <p className="line-clamp-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {rev.text}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <a
                href={reviewsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
              >
                <MessageSquareText className="h-3.5 w-3.5" />
                <span>Googleマップで最新の口コミ・評価を見る →</span>
              </a>
            )}

            {/* 3 Mood Tags */}
            {displayTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {displayTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                  >
                    #{getTagLabel(tag)}
                  </span>
                ))}
              </div>
            )}
          </div>
        </article>

        {/* Primary Action Buttons (Right 5 cols sticky on PC) */}
        <div className="space-y-2.5 md:sticky md:top-20 md:col-span-5 md:rounded-3xl md:border md:border-slate-200 md:bg-white md:p-5 md:shadow-sm dark:md:border-slate-800 dark:md:bg-slate-900/80">
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 transition-all duration-150 hover:bg-indigo-700 active:scale-[0.98] dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            <Navigation className="h-4 w-4" />
            <span>{t('result.openGoogleMaps')}</span>
          </a>

          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-1">
            {place.externalUrl ? (
              <a
                href={place.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-3 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 active:scale-[0.98] md:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <ExternalLink className="h-3.5 w-3.5 text-indigo-500" />
                <span>{t('result.openDetails')}</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={tweakLastCondition}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-3 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 active:scale-[0.98] md:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
                <span>{t('result.tweakCondition')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={nextCandidate}
              className="flex items-center justify-center gap-1.5 rounded-2xl bg-slate-900 px-3 py-3 text-xs font-bold text-white transition-all hover:bg-slate-800 active:scale-[0.98] md:text-sm dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>
                {t('result.nextCandidate')}
                {remainingCount > 0 ? ` (${remainingCount})` : ''}
              </span>
            </button>
          </div>

          {/* Phase 2 Pro Hook */}
          <button
            type="button"
            onClick={openProModal}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-violet-200 bg-gradient-to-r from-violet-50 to-indigo-50 px-4 py-3 text-xs font-bold text-violet-700 transition-all hover:border-violet-300 active:scale-[0.99] dark:border-violet-500/30 dark:from-violet-950/50 dark:to-indigo-950/50 dark:text-violet-300"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t('result.proButton')}</span>
          </button>

          {/* Secondary Text Actions */}
          <div className="flex items-center justify-center gap-6 pt-1">
            {place.externalUrl && (
              <button
                type="button"
                onClick={tweakLastCondition}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>{t('result.tweakCondition')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={restartAll}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t('result.restart')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
