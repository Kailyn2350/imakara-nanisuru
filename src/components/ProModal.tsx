import React, { useState } from 'react';
import { X, Sparkles, CheckCircle2, Bell } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getLocale, getProFeatures, t } from '../utils/i18n';
import { trackEvent } from '../utils/track';

export const ProModal: React.FC = () => {
  const { isProModalOpen, closeProModal } = useApp();
  const [notified, setNotified] = useState(false);

  if (!isProModalOpen) return null;

  const features = getProFeatures();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-modal-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-4 backdrop-blur-xs sm:items-center"
      onClick={closeProModal}
    >
      <div
        className="w-full max-w-[400px] rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl animate-fade-slide-up dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-3 py-1 text-[11px] font-bold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
            <Sparkles className="h-3.5 w-3.5" />
            {t('proModal.badge')}
          </span>
          <button
            type="button"
            onClick={closeProModal}
            aria-label={t('proModal.close')}
            className="rounded-full p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <h3
          id="pro-modal-title"
          className="mt-4 text-xl font-extrabold text-slate-900 dark:text-white"
        >
          {t('proModal.title')}
        </h3>
        <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {t('proModal.description')}
        </p>

        <ul className="mt-4 space-y-2.5 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
          {features.map((feat) => (
            <li
              key={feat}
              className="flex items-start gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" />
              <span>{feat}</span>
            </li>
          ))}
        </ul>

        <p className="mt-3 text-center text-[11px] text-slate-500 dark:text-slate-400">
          {t('proModal.notifyNote')}
        </p>

        <div className="mt-4 space-y-2">
          {notified ? (
            <div className="rounded-2xl bg-emerald-50 px-4 py-3 text-center text-xs font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              {t('proModal.notifyThanks')}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                trackEvent(`pro_want_${getLocale()}`);
                setNotified(true);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-3.5 text-sm font-bold text-white shadow-md shadow-violet-600/20 transition-all hover:opacity-95 active:scale-[0.98]"
            >
              <Bell className="h-4 w-4" />
              <span>{t('proModal.notifyCta')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={closeProModal}
            className="w-full rounded-xl py-2.5 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
          >
            {t('proModal.close')}
          </button>
        </div>
      </div>
    </div>
  );
};
