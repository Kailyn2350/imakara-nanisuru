import React, { useState, useEffect, useRef } from 'react';
import {
  MapPin,
  Navigation,
  ChevronRight,
  Sparkles,
  Search,
  Loader2,
  X,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import presetsData from '../data/presets.json';
import type { StationPreset } from '../types/place';
import { getCurrentLocation } from '../utils/location';
import { useApp } from '../context/AppContext';
import { getLocale, t } from '../utils/i18n';
import { localizePresets } from '../utils/localize';

const presets = localizePresets(presetsData as StationPreset[]);
const RECENT_STORAGE_KEY = 'imakara_recent_locations';

interface SearchLocationItem {
  id: string;
  name: string;
  subLabel: string;
  lat: number;
  lng: number;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return t('greetings.morning');
  if (hour >= 11 && hour < 17) return t('greetings.afternoon');
  if (hour >= 17 && hour < 22) return t('greetings.evening');
  return t('greetings.lateNight');
}

function loadRecentLocations(): SearchLocationItem[] {
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SearchLocationItem[];
    return Array.isArray(parsed) ? parsed.slice(0, 3) : [];
  } catch {
    return [];
  }
}

function saveRecentLocation(item: SearchLocationItem): SearchLocationItem[] {
  const prev = loadRecentLocations().filter((x) => x.name !== item.name);
  const next = [item, ...prev].slice(0, 3);
  try {
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export const LandingView: React.FC = () => {
  const { startWithLocation } = useApp();
  const [isLocating, setIsLocating] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchLocationItem[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [recentLocations, setRecentLocations] = useState<SearchLocationItem[]>(() =>
    typeof window !== 'undefined' ? loadRecentLocations() : []
  );

  const abortRef = useRef<AbortController | null>(null);
  const greeting = getTimeGreeting();

  // 디바운스 자동 검색 (로컬 프리셋 즉시 매칭 + /api/geocode 전국 역·지명 검색)
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults([]);
      setHasSearched(false);
      setIsSearching(false);
      return;
    }

    // 1) 로컬 인기 프리셋 즉시 필터링
    const localMatches: SearchLocationItem[] = presets
      .filter((p) => p.searchText.includes(trimmed.toLowerCase()))
      .map((p) => ({
        id: `preset_${p.id}`,
        name: p.name,
        subLabel: p.subLabel,
        lat: p.lat,
        lng: p.lng,
      }));

    // 이전 검색어의 결과가 남아 엉뚱한 곳이 선택되지 않도록 항상 갱신
    setSearchResults(localMatches);
    setHasSearched(false);

    // 2) 320ms 디바운스 후 전국 지오코딩 API 호출
    const timer = window.setTimeout(async () => {
      const controller = new AbortController();
      abortRef.current = controller;
      setIsSearching(true);

      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(trimmed)}&lang=${getLocale()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error('Geocode failed');
        const data = (await res.json()) as { results?: SearchLocationItem[] };
        const remote = data.results ?? [];

        const seen = new Set(localMatches.map((m) => m.name));
        const merged = [...localMatches, ...remote.filter((r) => !seen.has(r.name))].slice(0, 6);
        setSearchResults(merged);
        setHasSearched(true);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setSearchResults(localMatches);
          setHasSearched(true);
        }
      } finally {
        if (abortRef.current === controller) setIsSearching(false);
      }
    }, 320);

    return () => {
      abortRef.current?.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  const handleUseGps = async () => {
    setIsLocating(true);
    setGpsNotice(null);
    const res = await getCurrentLocation();
    setIsLocating(false);

    if (res.ok) {
      startWithLocation(res.location);
    } else if (res.code === 'PERMISSION_DENIED') {
      setGpsNotice(t('landing.gpsDeniedNotice'));
    } else {
      setGpsNotice(t('landing.gpsUnavailableNotice'));
    }
  };

  const handleSelectLocation = (item: SearchLocationItem) => {
    setRecentLocations(saveRecentLocation(item));
    startWithLocation({
      lat: item.lat,
      lng: item.lng,
      label: item.name,
      source: 'preset',
    });
  };

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchResults.length > 0) {
      handleSelectLocation(searchResults[0]);
    }
  };

  return (
    <div className="flex flex-1 flex-col justify-between px-5 pt-6 pb-8 animate-fade-slide-up md:justify-center md:px-8 md:py-12">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-12 md:items-center md:gap-10">
        {/* Hero Section (Left on PC) */}
        <div className="space-y-5 md:col-span-6 lg:col-span-6">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t('landing.areaBadge')}</span>
          </div>

          <div className="space-y-2.5">
            <h1 className="text-[28px] leading-tight font-extrabold tracking-tight text-slate-900 md:text-4xl dark:text-white">
              {greeting}
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 md:text-base dark:text-slate-300">
              {t('appTagline')}
            </p>
          </div>

          {/* Main GPS CTA (Optional, privacy-reassuring) */}
          <div className="pt-1 md:max-w-sm">
            <button
              type="button"
              onClick={handleUseGps}
              disabled={isLocating}
              className="group relative flex w-full items-center justify-center gap-2.5 rounded-2xl bg-indigo-600 px-5 py-4 text-base font-bold text-white shadow-lg shadow-indigo-600/25 transition-all duration-150 hover:bg-indigo-700 active:scale-[0.98] disabled:opacity-70 dark:bg-indigo-500 dark:shadow-indigo-950/40 dark:hover:bg-indigo-400"
            >
              <Navigation className={`h-5 w-5 ${isLocating ? 'animate-pulse' : ''}`} />
              <span>{isLocating ? t('landing.ctaGpsLoading') : t('landing.ctaGps')}</span>
            </button>

            <p className="mt-2 flex items-center justify-center gap-1 text-[11px] text-slate-500 md:justify-start dark:text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              <span>{t('landing.privacy')}</span>
            </p>

            {gpsNotice && (
              <div
                role="status"
                className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
              >
                {gpsNotice}
              </div>
            )}
          </div>
        </div>

        {/* Mobile-only Divider */}
        <div className="relative flex items-center py-0.5 md:hidden">
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          <span className="mx-3 shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('landing.noGpsDivider')}
          </span>
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
        </div>

        {/* Friendly Station / Area Search Card (Right on PC) */}
        <div className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:col-span-6 md:p-6 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="mb-3 flex items-center justify-between">
            <label
              htmlFor="station-search-input"
              className="flex items-center gap-1.5 text-sm font-bold text-slate-800 dark:text-slate-100"
            >
              <MapPin className="h-4 w-4 text-indigo-500" />
              <span>{t('landing.searchLabel')}</span>
            </label>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t('landing.noGps')}
            </span>
          </div>

          {/* Search Input */}
          <form onSubmit={handleSubmitSearch} className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="station-search-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('landing.placeholder')}
              autoComplete="off"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3.5 pr-10 pl-10 text-sm font-medium text-slate-900 placeholder-slate-400 outline-none transition-all focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder-slate-500 dark:focus:bg-slate-800"
            />
            {isSearching ? (
              <Loader2 className="absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 animate-spin text-indigo-500" />
            ) : query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={t('landing.clear')}
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600 dark:hover:bg-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </form>

          {/* Live Search Results */}
          {query.trim().length > 0 && (
            <div className="mt-2.5 overflow-hidden rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:divide-slate-800">
              {searchResults.length > 0 ? (
                searchResults.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectLocation(item)}
                    className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-indigo-50/70 dark:hover:bg-indigo-500/10"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {item.name}
                      </div>
                      <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {item.subLabel}
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-indigo-500" />
                  </button>
                ))
              ) : hasSearched && !isSearching ? (
                <div className="px-4 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  {t('landing.notFound', { query })}
                </div>
              ) : null}
            </div>
          )}

          {/* Recent Locations (if any) */}
          {recentLocations.length > 0 && !query.trim() && (
            <div className="mt-4">
              <div className="mb-2 flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <Clock className="h-3 w-3" />
                <span>{t('landing.recent')}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recentLocations.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectLocation(item)}
                    className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50/60 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
                  >
                    <span>{item.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 1-Tap Popular Area Chips */}
          {!query.trim() && (
            <div className="mt-4">
              <div className="mb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {t('landing.popular')}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {presets.slice(0, 10).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      handleSelectLocation({
                        id: `preset_${preset.id}`,
                        name: preset.name,
                        subLabel: preset.subLabel,
                        lat: preset.lat,
                        lng: preset.lng,
                      })
                    }
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-all hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 active:scale-[0.97] dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/15 dark:hover:text-indigo-300"
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Mini Tip */}
      <div className="mt-8 rounded-2xl bg-slate-100/80 px-4 py-3 text-center text-xs text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
        {t('landing.tip')}
      </div>
    </div>
  );
};
