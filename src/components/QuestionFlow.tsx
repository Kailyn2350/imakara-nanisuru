import React from 'react';
import { ArrowLeft, RotateCcw, MapPin, ChevronRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../utils/i18n';

export const QuestionFlow: React.FC = () => {
  const {
    currentQuestion,
    answers,
    location,
    selectAnswer,
    goBackQuestion,
    restartAll,
  } = useApp();

  if (!currentQuestion) return null;

  // Branch A는 6단계(세부 장르/스타일 포함), Branch B/C는 5단계
  const isBranchA = answers.some((a) => a.tag === 'food_drink');
  const totalSteps = isBranchA ? 6 : 5;
  const currentStep = Math.min(answers.length + 1, totalSteps);
  const progressPercent = Math.round((currentStep / totalSteps) * 100);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 pt-3 pb-8 md:px-8 md:pt-8">
      {/* Top Controls & Progress */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={goBackQuestion}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t('question.back')}</span>
          </button>

          {location && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <MapPin className="h-3 w-3 text-indigo-500" />
              {location.label}
            </span>
          )}

          <button
            type="button"
            onClick={restartAll}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t('question.restart')}</span>
          </button>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>{t('question.stepOf', { current: currentStep, total: totalSteps })}</span>
            <span>{progressPercent}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all duration-200 ease-out dark:bg-indigo-400"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Question Card */}
      <div
        key={currentQuestion.id}
        className="mt-7 flex flex-1 flex-col animate-fade-slide-up"
      >
        <div className="mb-6 space-y-1.5">
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {currentQuestion.title}
          </h2>
          {currentQuestion.subtitle && (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {currentQuestion.subtitle}
            </p>
          )}
        </div>

        {/* Selected Chips so far */}
        {answers.length > 0 && (
          <div className="mb-5 flex flex-wrap gap-1.5">
            {answers.map((ans) => (
              <span
                key={ans.questionId}
                className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
              >
                #{ans.label}
              </span>
            ))}
          </div>
        )}

        {/* Thumb-friendly Option Cards (2-col on PC) */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
          {currentQuestion.options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => selectAnswer(opt.id)}
              className="group flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-4 text-left shadow-sm transition-all duration-150 hover:border-indigo-400 hover:bg-indigo-50/40 active:scale-[0.98] dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-indigo-500/60 dark:hover:bg-indigo-500/10"
            >
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-2xl transition-transform duration-150 group-hover:scale-105 dark:bg-slate-800">
                  {opt.emoji}
                </span>
                <div>
                  <div className="text-base font-bold text-slate-900 dark:text-white">
                    {opt.label}
                  </div>
                  {opt.subLabel && (
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {opt.subLabel}
                    </div>
                  )}
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-slate-300 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-indigo-500 dark:text-slate-600" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
