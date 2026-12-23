import React from 'react';
import { Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../utils/i18n';

export const LoadingScreen: React.FC = () => {
  const { answers, location, isAiFlow, isShared } = useApp();

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center animate-fade-slide-up">
      <div className="relative mb-7 flex h-24 w-24 items-center justify-center">
        <div className="absolute inset-0 rounded-full bg-indigo-500/15 blur-xl dark:bg-indigo-400/20" />
        <div className="relative flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-xl shadow-indigo-500/30 animate-gacha">
          <Sparkles className="h-9 w-9" />
        </div>
      </div>

      <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
        {t(isShared ? 'loading.sharedTitle' : isAiFlow ? 'loading.aiTitle' : 'loading.title')}
      </h2>
      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
        {location ? t('loading.near', { label: location.label }) : !isShared && t('loading.subtitle')}
      </p>

      {/* Condition Summary Tags */}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {answers.map((ans) => (
          <span
            key={ans.questionId}
            className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
          >
            #{ans.label}
          </span>
        ))}
      </div>
    </div>
  );
};
