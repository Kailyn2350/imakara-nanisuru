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
  ChevronLeft,
  Send,
  Share2,
  Check,
  CircleHelp,
  Navigation,
  Compass,
  Utensils,
  Waves,
  Gamepad2,
  MessageSquareText,
  Star,
  Info,
  Bath,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildGoogleMapsUrl, formatDistance } from '../utils/location';
import { getLocale, t } from '../utils/i18n';
import {
  localizeClosingTime,
  localizeHours,
  localizePlace,
  partnerSearchName,
  type DisplayPlace,
} from '../utils/localize';
import { getPartnerLinks } from '../utils/partners';
import { useGooglePhoto } from '../utils/googlePhoto';
import { shareUrl } from '../utils/share';
import { trackEvent } from '../utils/track';
import { formatOpenHours, getJstNow, getOpenStatus } from '../utils/openingHours';
import { getMatchedReasons } from '../utils/reasons';
import { SHOW_PRO_PREVIEW } from '../utils/features';
import { isAffiliateLink } from '../utils/affiliate';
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
  if (place.tags.includes('relax')) {
    return {
      gradient: 'from-rose-500 via-orange-400 to-amber-400',
      Icon: Bath,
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

const OpenBadge: React.FC<{ place: PlaceItem }> = ({ place }) => {
  const status = getOpenStatus(place.openHoursText, getJstNow());
  const base =
    'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold shadow-sm';

  if (status.state !== 'open') {
    return (
      <span className={`${base} bg-amber-100 text-amber-900`}>
        <CircleHelp className="h-3.5 w-3.5" />
        {t('result.hoursUnknown')}
      </span>
    );
  }
  if (status.minutesLeft === undefined) {
    const isAllDay = place.openHoursText.includes('24時間');
    return (
      <span className={`${base} bg-emerald-700 text-white`}>
        <Clock className="h-3.5 w-3.5" />
        {t(isAllDay ? 'result.openAllDay' : 'result.openNow')}
      </span>
    );
  }
  const isClosingSoon = status.minutesLeft <= 60;
  const Icon = isClosingSoon ? AlertTriangle : Clock;
  return (
    <span className={`${base} text-white ${isClosingSoon ? 'bg-rose-600' : 'bg-emerald-700'}`}>
      <Icon className="h-3.5 w-3.5" />
      {t(isClosingSoon ? 'result.closingSoon' : 'result.openUntil', {
        time: localizeClosingTime(status.closesAt ?? ''),
      })}
    </span>
  );
};

const ShareButton: React.FC<{ place: DisplayPlace; mapsUrl: string; large?: boolean }> = ({
  place,
  mapsUrl,
  large,
}) => {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const name = place.originalName ? `${place.name} (${place.originalName})` : place.name;
    const text = `${t('result.shareText', { name })}\n${place.category}\n${shareUrl(place, getLocale()) ?? mapsUrl}`;
    try {
      if (navigator.share) {
        await navigator.share({ text });
      } else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }
      trackEvent(`share_send_${getLocale()}`);
    } catch {
      // 사용자가 공유 창을 닫은 경우
    }
  };

  if (large) {
    return (
      <button
        type="button"
        onClick={() => void handleShare()}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50 px-5 py-3.5 text-sm font-bold text-indigo-700 transition-all hover:bg-indigo-100 active:scale-[0.98] dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25"
      >
        {copied ? <Check className="h-4 w-4" /> : <Send className="h-4 w-4" />}
        <span aria-live="polite">{t(copied ? 'result.sharedLink' : 'result.sendToFriend')}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void handleShare()}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-xs font-bold text-slate-600 transition-colors hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-300"
    >
      {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
      <span aria-live="polite">{t(copied ? 'result.shared' : 'result.share')}</span>
    </button>
  );
};

export const ResultCard: React.FC = () => {
  const {
    results,
    currentIndex,
    answers,
    hasError,
    radiusExpanded,
    nextCandidate,
    previousCandidate,
    retrySearch,
    goBack,
    restartAll,
    expandSearchRadius,
    openProModal,
    isShared,
    exploreNearby,
  } = useApp();

  const isExhausted = results.length === 0 || currentIndex >= results.length;
  const activePlaceId = !isExhausted ? results[currentIndex]?.id : undefined;
  const [imageFailed, setImageFailed] = useState(false);
  // 무료 한도를 아끼려고 1순위 카드에서만 구글 사진을 찾는다
  const googlePhoto = useGooglePhoto(
    isExhausted ? undefined : results[currentIndex],
    currentIndex === 0
  );

  useEffect(() => {
    setImageFailed(false);
  }, [activePlaceId]);

  if (isExhausted) {
    const emptyKey = isShared ? 'sharedMissing' : hasError ? 'error' : results.length === 0 ? 'empty' : 'allSeen';
    return (
      <div className="mx-auto w-full max-w-md px-5 pt-6 pb-4 animate-fade-slide-up md:pt-12">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
            <Compass className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            {t(`result.${emptyKey}Title`)}
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {t(
              radiusExpanded && !hasError && !isShared
                ? 'result.expandedSubtitle'
                : `result.${emptyKey}Subtitle`,
            )}
          </p>

          <div className="mt-6 space-y-2.5">
            {!isShared && (hasError || !radiusExpanded) && (
              <button
                type="button"
                onClick={hasError ? retrySearch : expandSearchRadius}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3.5 text-sm font-bold text-white shadow-md shadow-indigo-600/20 transition-all hover:bg-indigo-700 active:scale-[0.98]"
              >
                <Compass className="h-4 w-4" />
                <span>{t(hasError ? 'result.retry' : 'result.expandRadius')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={goBack}
              hidden={isShared}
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
              <span>{t(isShared ? 'result.sharedStart' : 'result.restart')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const rawPlace = results[currentIndex];
  const place = localizePlace(rawPlace);
  const partnerLinks = getPartnerLinks(rawPlace, getLocale(), partnerSearchName(rawPlace));
  const { gradient, Icon: FallbackIcon } = getFallbackStyle(place);
  const reasons = getMatchedReasons(place, answers);
  const highlights = (place.highlights ?? []).filter((hl) => !reasons.includes(hl)).slice(0, 5);
  const mapsUrl = buildGoogleMapsUrl(place.lat, place.lng);
  const reviewsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${rawPlace.name} ${place.address || ''}`.trim(),
  )}`;
  const photoUrl = place.imageUrl ?? googlePhoto?.url;
  const remainingCount = results.length - currentIndex - 1;

  return (
    <div className="px-5 pt-3 pb-4 md:px-8 md:pt-7">
      {/* Top Status Strip */}
      <div className="mb-1 flex items-center justify-between md:mb-2">
        <span className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
          {isShared
            ? t('result.sharedBanner')
            : currentIndex === 0
            ? t('result.topPick')
            : t('result.candidateCount', {
                current: currentIndex,
                total: results.length - 1,
              })}
        </span>
        <ShareButton key={place.id} place={place} mapsUrl={mapsUrl} />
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
            {photoUrl && !imageFailed ? (
              <img
                src={photoUrl}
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
                <a
                  href={reviewsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 mb-6 inline-flex min-h-11 items-center gap-1 text-xs font-bold underline underline-offset-4"
                >
                  {t('result.seePhotos')}
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            )}

            {/* Overlay Category Badge */}
            <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-slate-900/75 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-md">
                {place.category}
              </span>
            </div>

            <div className="absolute bottom-3 left-3">
              <OpenBadge place={place} />
            </div>

            {/* Distance Pill */}
            {!isShared && (
              <div className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-slate-800 shadow-sm dark:bg-slate-900/90 dark:text-slate-100">
                <MapPin className="h-3.5 w-3.5 text-indigo-500" />
                <span>
                  {t('result.walkMinutes', { minutes: place.walkingMinutes })}
                  {getLocale() === 'ja' ? '（' : ' ('}
                  {formatDistance(place.distanceMeters)}
                  {getLocale() === 'ja' ? '）' : ')'}
                </span>
              </div>
            )}
          </div>

          {place.source === 'hotpepper' && place.imageUrl && !imageFailed && (
            <p className="px-5 pt-2 text-right text-[11px] text-slate-500 md:px-6 dark:text-slate-400">
              {t('result.photoCredit')}
            </p>
          )}

          {googlePhoto && !place.imageUrl && !imageFailed && (
            <p className="px-5 pt-2 text-right text-[11px] text-slate-500 md:px-6 dark:text-slate-400">
              {t('result.photoBy')}{' '}
              {googlePhoto.authorUrl ? (
                <a
                  href={googlePhoto.authorUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block py-1 underline underline-offset-2"
                >
                  {googlePhoto.author}
                </a>
              ) : (
                googlePhoto.author
              )}
              {' · '}
              <a
                href={googlePhoto.mapsUrl ?? reviewsUrl}
                target="_blank"
                rel="noopener noreferrer"
                translate="no"
                className="inline-block py-1 whitespace-nowrap underline underline-offset-2"
              >
                Google Maps
              </a>
            </p>
          )}

          {place.imageCreditUrl && place.imageUrl && !imageFailed && (
            <p className="px-5 pt-2 text-right text-[11px] text-slate-500 md:px-6 dark:text-slate-400">
              <a
                href={place.imageCreditUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block py-1 underline underline-offset-2 hover:text-indigo-600 dark:hover:text-indigo-300"
              >
                {place.imageCredit
                  ? t('result.commonsCredit', { credit: place.imageCredit })
                  : t('result.commonsCreditLink')}
              </a>
              {place.id.startsWith('chain_') && (
                <span className="block">{t('result.chainPhotoNote')}</span>
              )}
            </p>
          )}

          {/* Card Body */}
          <div className="space-y-4 p-5 md:p-6">
            <div>
              <h2 className="text-xl leading-snug font-extrabold text-slate-900 md:text-2xl dark:text-white">
                {place.name}
              </h2>
              {place.originalName && (
                <p lang="ja" className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {t('result.originalName')}: {place.originalName}
                </p>
              )}
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {place.description}
              </p>
            </div>

            {rawPlace.aiRank && (
              <p className="flex items-start gap-2 rounded-2xl bg-violet-50 px-3.5 py-3 text-sm leading-relaxed font-semibold text-violet-800 dark:bg-violet-500/15 dark:text-violet-200">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {t('result.aiRank', { rank: rawPlace.aiRank })}
                  {rawPlace.aiMatch && (
                    <span className="mt-0.5 block text-xs font-medium">
                      {t('result.aiMatch', { answer: rawPlace.aiMatch })}
                    </span>
                  )}
                </span>
              </p>
            )}

            {reasons.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  {t('result.reasonTitle')}
                </div>
                <ul className="flex flex-wrap gap-1.5">
                  {reasons.map((reason) => (
                    <li
                      key={reason}
                      className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Metadata Rows */}
            <div className="space-y-2 rounded-2xl bg-slate-50 p-3.5 text-xs dark:bg-slate-800/60">
              <div className="flex items-start gap-2.5 text-slate-700 dark:text-slate-200">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
                <span className="leading-relaxed whitespace-pre-line">
                  {place.hoursLabel ?? localizeHours(formatOpenHours(place.openHoursText))}
                </span>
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
            {highlights.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {highlights.map((hl) => (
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
                  {t('result.reviewsTitle')}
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
                <span>{t('result.reviewsLink')}</span>
              </a>
            )}
          </div>
        </article>

        {/* Primary Action Buttons (Right 5 cols sticky on PC) */}
        <div className="space-y-2.5 md:sticky md:top-20 md:col-span-5 md:rounded-3xl md:border md:border-slate-200 md:bg-white md:p-5 md:shadow-sm dark:md:border-slate-800 dark:md:bg-slate-900/80">
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => isShared && trackEvent(`share_go_${getLocale()}`)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/25 transition-all duration-150 hover:bg-indigo-700 active:scale-[0.98] dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            <Navigation className="h-4 w-4" />
            <span>{t(isShared ? 'result.sharedGo' : 'result.openGoogleMaps')}</span>
          </a>

          {!isShared && (
            <ShareButton key={`send-${place.id}`} place={place} mapsUrl={mapsUrl} large />
          )}

          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-1">
            {place.externalUrl ? (
              <a
                href={place.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="relative flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-3 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 active:scale-[0.98] md:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <ExternalLink className="h-3.5 w-3.5 text-indigo-500" />
                <span>{t('result.openDetails')}</span>
                {isAffiliateLink(place) && (
                  <span className="absolute -top-2 right-3 rounded border border-slate-400 bg-white px-1.5 text-[11px] leading-4 font-bold text-slate-700 dark:border-slate-500 dark:bg-slate-900 dark:text-slate-200">
                    {t('result.adLabel')}
                  </span>
                )}
              </a>
            ) : isShared ? null : (
              <button
                type="button"
                onClick={goBack}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-3 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 active:scale-[0.98] md:text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
                <span>{t('result.tweakCondition')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={isShared ? exploreNearby : nextCandidate}
              className="flex only:col-span-full items-center justify-center gap-1.5 rounded-2xl bg-slate-900 px-3 py-3 text-xs font-bold text-white transition-all hover:bg-slate-800 active:scale-[0.98] md:text-sm dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>
                {t(isShared ? 'result.sharedMore' : 'result.nextCandidate')}
                {remainingCount > 0 ? ` (${remainingCount})` : ''}
              </span>
            </button>
          </div>

          {partnerLinks.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {t('result.partnerTitle')}
                <span className="ml-1.5 rounded border border-slate-400 px-1 text-[10px] font-bold text-slate-600 dark:border-slate-500 dark:text-slate-300">
                  {t('result.adLabel')}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-1">
                {partnerLinks.map((link) => (
                  <a
                    key={link.id}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer sponsored"
                    onClick={() => trackEvent(`partner_${link.id}_${getLocale()}`)}
                    className="flex items-center justify-center gap-1.5 rounded-2xl border border-orange-200 bg-orange-50 px-3 py-3 text-xs font-bold text-orange-800 transition-colors hover:bg-orange-100 active:scale-[0.98] md:text-sm dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-200 dark:hover:bg-orange-500/20"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>{link.label}</span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Phase 2 Pro Hook */}
          {SHOW_PRO_PREVIEW && (
            <button
              type="button"
              onClick={() => {
                trackEvent(`pro_open_${getLocale()}`);
                openProModal();
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-violet-200 bg-gradient-to-r from-violet-50 to-indigo-50 px-4 py-3 text-xs font-bold text-violet-700 transition-all hover:border-violet-300 active:scale-[0.99] dark:border-violet-500/30 dark:from-violet-950/50 dark:to-indigo-950/50 dark:text-violet-300"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{t('result.proButton')}</span>
            </button>
          )}

          {/* Secondary Text Actions */}
          <div className="flex flex-wrap items-center justify-center gap-x-5 pt-1">
            {currentIndex > 0 && (
              <button
                type="button"
                onClick={previousCandidate}
                className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>{t('result.previousCandidate')}</span>
              </button>
            )}
            {place.externalUrl && !isShared && (
              <button
                type="button"
                onClick={goBack}
                className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>{t('result.tweakCondition')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={restartAll}
              className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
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
