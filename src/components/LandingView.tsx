import React, { useState } from 'react';
import { Compass, MapPin, Navigation, ChevronRight, Sparkles } from 'lucide-react';
import presetsData from '../data/presets.json';
import type { StationPreset } from '../types/place';
import { getCurrentLocation } from '../utils/location';
import { useApp } from '../context/AppContext';
import { t } from '../utils/i18n';

const presets = presetsData as StationPreset[];

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 11) return t('greetings.morning');
  if (hour >= 11 && hour < 17) return t('greetings.afternoon');
  if (hour >= 17 && hour < 22) return t('greetings.evening');
  return t('greetings.lateNight');
}

export const LandingView: React.FC = () => {
  const { startWithLocation } = useApp();
  const [isLocating, setIsLocating] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(presets[0]?.id ?? 'yokohama');

  const greeting = getTimeGreeting();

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

  const handleStartPreset = (presetId?: string) => {
    const targetId = presetId ?? selectedPresetId;
    const preset = presets.find((p) => p.id === targetId);
    if (!preset) return;
    startWithLocation({
      lat: preset.lat,
      lng: preset.lng,
      label: preset.name,
      source: 'preset',
    });
  };

  return (
    <div className="flex flex-1 flex-col justify-between px-5 pt-6 pb-8 animate-fade-slide-up md:justify-center md:px-8 md:py-12">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-12 md:items-center md:gap-10">
        {/* Hero Section (Left on PC) */}
        <div className="space-y-5 md:col-span-6 lg:col-span-7">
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

          {/* Main GPS CTA */}
          <div className="pt-2 md:max-w-sm">
            <button
              type="button"
              onClick={handleUseGps}
              disabled={isLocating}
              className="group relative flex w-full items-center justify-center gap-2.5 rounded-2xl bg-indigo-600 px-5 py-4 text-base font-bold text-white shadow-lg shadow-indigo-600/25 transition-all duration-150 hover:bg-indigo-700 active:scale-[0.98] disabled:opacity-70 dark:bg-indigo-500 dark:shadow-indigo-950/40 dark:hover:bg-indigo-400"
            >
              <Navigation className={`h-5 w-5 ${isLocating ? 'animate-pulse' : ''}`} />
              <span>{isLocating ? t('landing.ctaGpsLoading') : t('landing.ctaGps')}</span>
            </button>

            {gpsNotice && (
              <div
                role="status"
                className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
              >
                {gpsNotice}
              </div>
            )}
          </div>

          {/* Desktop Tip (shown inside left col on PC) */}
          <div className="hidden rounded-2xl bg-slate-100/80 px-4 py-3 text-xs leading-relaxed text-slate-500 md:block md:max-w-md dark:bg-slate-900/60 dark:text-slate-400">
            カフェ・バー・居酒屋から海辺の夜景・室内エンタメまで、今の時間帯に合う1件だけをサクッと提案します。
          </div>
        </div>

        {/* Mobile-only Divider */}
        <div className="relative flex items-center py-0.5 md:hidden">
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          <span className="mx-3 shrink-0 text-xs font-medium text-slate-400 dark:text-slate-500">
            {t('landing.orPreset')}
          </span>
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
        </div>

        {/* Preset Selector Card (Right on PC) */}
        <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:col-span-6 md:p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/80">
          <label
            htmlFor="station-preset-select"
            className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400"
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
            <span>エリア・主要駅から探す</span>
          </label>

          <div className="w-full min-w-0">
            <select
              id="station-preset-select"
              value={selectedPresetId}
              onChange={(e) => setSelectedPresetId(e.target.value)}
              className="block w-full max-w-full min-w-0 truncate rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <optgroup label="関東（横浜・東京）">
                {presets
                  .filter((p) => p.area === 'kanto')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}（{p.subLabel}）
                    </option>
                  ))}
              </optgroup>
              <optgroup label="関西（大阪・京都・神戸）">
                {presets
                  .filter((p) => p.area === 'kansai')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}（{p.subLabel}）
                    </option>
                  ))}
              </optgroup>
              <optgroup label="名古屋・福岡・札幌・仙台">
                {presets
                  .filter((p) => p.area === 'other')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}（{p.subLabel}）
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>

          <button
            type="button"
            onClick={() => handleStartPreset()}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white transition-all duration-150 hover:bg-slate-800 active:scale-[0.98] dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
          >
            <Compass className="h-4 w-4" />
            <span>{t('landing.startWithPreset')}</span>
            <ChevronRight className="h-4 w-4" />
          </button>

          {/* Quick Tap Chips */}
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {presets.slice(0, 8).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleStartPreset(preset.id)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/15 dark:hover:text-indigo-300"
              >
                {preset.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Mobile Bottom Mini Tip */}
      <div className="mt-8 rounded-2xl bg-slate-100/80 px-4 py-3 text-center text-xs text-slate-500 md:hidden dark:bg-slate-900/60 dark:text-slate-400">
        カフェ・バー・居酒屋から海辺の夜景・室内エンタメまで、
        <br />
        今の時間帯に合う1件だけをサクッと提案します。
      </div>
    </div>
  );
};
