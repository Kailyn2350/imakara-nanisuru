import React, { useState, useEffect } from 'react';
import { ArrowLeft, RotateCcw, Sparkles, MapPin, ChevronRight, Check, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { aiQuestionCount, FIXED_QUESTIONS, MAX_TYPED_ANSWER } from '../types/ai';
import { ACTIVITY_QUESTION } from '../utils/aiGuide';
import { t } from '../utils/i18n';

// 함께 고르면 모순되는 조건(예산 상한, 조용함·활기참)은 하나만 선택된다
const EXCLUSIVE_GROUPS = [/^budget_/, /^(quiet|lively)$/];

export const QuestionFlow: React.FC = () => {
  const {
    currentQuestion,
    answers,
    location,
    selectAnswer,
    answerWithText,
    submitMultiSelect,
    goBack,
    restartAll,
    isAiThinking,
    isAiFlow,
    skipAi,
  } = useApp();

  const [selectedChipIds, setSelectedChipIds] = useState<string[]>([]);
  const [typed, setTyped] = useState('');

  useEffect(() => {
    setSelectedChipIds([]);
    setTyped('');
  }, [currentQuestion?.id]);

  if (!currentQuestion) return null;

  // study_work는 4단계, 그 외 분기는 4~5단계
  const isStudyBranch = answers.some((a) => a.tag === 'study_work');
  const isWaterside = answers.some((a) => a.tag === 'waterside');
  const totalSteps = isAiFlow ? aiQuestionCount(answers[0]?.tag) + FIXED_QUESTIONS : isStudyBranch || isWaterside ? 4 : 5;
  const currentStep = Math.min(answers.length + 1, totalSteps);
  const progressPercent = Math.round((currentStep / totalSteps) * 100);

  // 선택지가 많은 '뭘 하고 싶어요?'는 두 줄로 놓아 직접 입력 칸까지 한 화면에 보이게 한다
  const isCompact = currentQuestion.id === ACTIVITY_QUESTION;

  const toggleChip = (optionId: string) => {
    const options = currentQuestion.options;
    const tagOf = (id: string) => options.find((o) => o.id === id)?.tag ?? '';
    const groupOf = (id: string) => EXCLUSIVE_GROUPS.findIndex((g) => g.test(tagOf(id)));
    const group = groupOf(optionId);
    setSelectedChipIds((prev) =>
      prev.includes(optionId)
        ? prev.filter((id) => id !== optionId)
        : [...prev.filter((id) => group === -1 || groupOf(id) !== group), optionId]
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-5 pt-3 pb-8 md:px-8 md:pt-8">
      {/* Top Controls & Progress */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={goBack}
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
        key={isAiThinking ? 'thinking' : `${currentQuestion.id}_${currentQuestion.title}`}
        aria-busy={isAiThinking}
        className="mt-7 flex flex-1 flex-col animate-fade-slide-up"
      >
        <div className="mb-5 space-y-1.5" aria-live="polite">
          {isAiFlow && (isAiThinking || currentQuestion.id !== ACTIVITY_QUESTION) && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-violet-600 dark:text-violet-300">
              <Sparkles className="h-3.5 w-3.5" />
              {t('question.aiBadge')}
            </span>
          )}
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {isAiThinking ? t('question.aiThinking') : currentQuestion.title}
          </h2>
          {!isAiThinking && currentQuestion.subtitle && (
            <p className="text-sm text-slate-500 dark:text-slate-400">{currentQuestion.subtitle}</p>
          )}
        </div>

        {/* Selected Chips so far */}
        {answers.length > 0 && (
          <div className="mb-5 flex flex-wrap gap-1.5">
            {answers.flatMap((ans) => {
              const allLabels = ans.extraLabels ? [ans.label, ...ans.extraLabels] : [ans.label];
              return allLabels.map((lbl, idx) => (
                <span
                  key={`${ans.questionId}_${idx}`}
                  className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                >
                  #{lbl}
                </span>
              ));
            })}
          </div>
        )}

        {/* Multi-Select こだわり Chips UI vs Single-Select Cards */}
        {isAiThinking ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-19 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90"
              />
            ))}
          </div>
        ) : currentQuestion.multiSelect ? (
          <div className="flex flex-1 flex-col justify-between gap-6">
            <div className="flex flex-wrap gap-2.5">
              {currentQuestion.options.map((opt) => {
                const isSelected = selectedChipIds.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleChip(opt.id)}
                    aria-pressed={isSelected}
                    className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold transition-all duration-150 active:scale-[0.97] ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-md shadow-indigo-600/20 dark:border-indigo-400 dark:bg-indigo-500'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500/60'
                    }`}
                  >
                    <span className="text-base">{opt.emoji}</span>
                    <span>{opt.label}</span>
                    {isSelected && <Check className="h-4 w-4" />}
                  </button>
                );
              })}
            </div>

            <div className="sticky bottom-0 -mx-5 bg-gradient-to-t from-slate-50 from-75% to-transparent px-5 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] md:-mx-0 md:px-0 dark:from-[#0b1120]">
              <button
                type="button"
                onClick={() => submitMultiSelect(selectedChipIds)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-4 text-base font-bold text-white shadow-lg shadow-indigo-600/25 transition-all duration-150 hover:bg-indigo-700 active:scale-[0.98] dark:bg-indigo-500 dark:hover:bg-indigo-400"
              >
                <Search className="h-5 w-5" />
                <span>
                  {selectedChipIds.length > 0
                    ? t('question.searchWith', { count: selectedChipIds.length })
                    : t('question.searchAsIs')}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div
            className={`grid gap-3 md:grid-cols-2 md:gap-4 ${isCompact ? 'grid-cols-2 last:*:odd:col-span-2' : 'grid-cols-1'}`}
          >
            {currentQuestion.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => selectAnswer(opt.id)}
                className={`group flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white py-4 text-left shadow-sm transition-all duration-150 hover:border-indigo-400 hover:bg-indigo-50/40 active:scale-[0.98] dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-indigo-500/60 dark:hover:bg-indigo-500/10 ${isCompact ? 'px-3' : 'px-4'}`}
              >
                <div className={`flex ${isCompact ? 'items-start gap-2' : 'items-center gap-3.5'}`}>
                  <span
                    className={
                      isCompact
                        ? 'text-xl leading-6'
                        : 'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-2xl transition-transform duration-150 group-hover:scale-105 dark:bg-slate-800'
                    }
                  >
                    {opt.emoji}
                  </span>
                  <div>
                    <div
                      className={`font-bold text-slate-900 dark:text-white ${isCompact ? 'text-sm leading-6' : 'text-base'}`}
                    >
                      {opt.label}
                    </div>
                    {opt.subLabel && (
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {opt.subLabel}
                      </div>
                    )}
                  </div>
                </div>
                {!isCompact && (
                <ChevronRight className="h-5 w-5 shrink-0 text-slate-300 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-indigo-500 dark:text-slate-600" />
                )}
              </button>
            ))}
          </div>
        )}

        {isAiFlow && !isAiThinking && (
          <form
            className="mt-3 flex items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white py-2 pr-2 pl-4 focus-within:border-indigo-400 dark:border-slate-700 dark:bg-slate-900/90 dark:focus-within:border-indigo-500"
            onSubmit={(e) => {
              e.preventDefault();
              answerWithText(typed);
            }}
          >
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              maxLength={MAX_TYPED_ANSWER}
              enterKeyHint="send"
              autoComplete="off"
              aria-label={t('question.typeLabel')}
              placeholder={t('question.typePlaceholder')}
              className="min-w-0 flex-1 bg-transparent py-2 text-base text-slate-900 outline-none placeholder:text-sm placeholder:text-slate-400 dark:text-white dark:placeholder:text-slate-500"
            />
            <button
              type="submit"
              disabled={!typed.trim()}
              aria-label={t('question.typeSubmit')}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition-opacity disabled:opacity-30 dark:bg-indigo-500"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </form>
        )}

        {isAiFlow && (
          <button
            type="button"
            onClick={skipAi}
            className="mx-auto mt-6 min-h-11 px-3 text-xs font-semibold text-slate-500 underline underline-offset-4 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
          >
            {t('question.aiSkip')}
          </button>
        )}
      </div>
    </div>
  );
};
