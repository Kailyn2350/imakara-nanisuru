import React, { useEffect, useState } from 'react';
import { Languages, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getLocale, t, type Locale } from '../utils/i18n';
import { localeUrl } from '../utils/share';

const LABELS: Record<Locale, string> = { ja: '日本語', ko: '한국어', en: 'EN' };

/** 헤더의 언어 전환 (페이지 주소가 /, /ko/, /en/ 으로 바뀐다) */
export const LanguageSwitcher: React.FC = () => {
  const current = getLocale();
  useApp(); // 공유 링크에서 다른 화면으로 넘어가면 주소도 다시 계산한다
  return (
    <nav
      aria-label={t('app.language')}
      className="flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-800 dark:bg-slate-900"
    >
      {(Object.keys(LABELS) as Locale[]).map((locale) => (
        <a
          key={locale}
          href={localeUrl(locale)}
          hrefLang={locale}
          lang={locale}
          aria-current={locale === current ? 'page' : undefined}
          className={`flex min-h-9 items-center rounded-lg px-2 text-xs font-bold transition-colors ${
            locale === current
              ? 'bg-indigo-600 text-white dark:bg-indigo-500'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          {LABELS[locale]}
        </a>
      ))}
    </nav>
  );
};

const SUGGEST: Partial<Record<Locale, string>> = {
  ko: '한국어로 보기',
  en: 'View in English',
};
const DISMISS_KEY = 'imakara_lang_suggest_dismissed';

/** 일본어 페이지에 한국어·영어 브라우저로 들어오면 그 언어 버전을 권한다 (자동 이동은 하지 않음) */
export const LanguageSuggestion: React.FC = () => {
  const [target, setTarget] = useState<Locale | null>(null);

  useEffect(() => {
    if (getLocale() !== 'ja') return;
    try {
      if (window.localStorage.getItem(DISMISS_KEY)) return;
    } catch {
      return;
    }
    const lang = (navigator.languages?.[0] ?? navigator.language ?? '').toLowerCase();
    if (lang.startsWith('ko')) setTarget('ko');
    else if (!lang.startsWith('ja') && lang) setTarget('en');
  }, []);

  if (!target) return null;
  const dismiss = () => {
    setTarget(null);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex items-center justify-between gap-2 border-b border-indigo-100 bg-indigo-50 px-5 py-2 text-xs dark:border-indigo-500/20 dark:bg-indigo-500/10">
      <a
        href={localeUrl(target)}
        lang={target}
        className="flex items-center gap-1.5 font-bold text-indigo-700 underline underline-offset-2 dark:text-indigo-300"
      >
        <Languages className="h-4 w-4" />
        {SUGGEST[target]}
      </a>
      <button
        type="button"
        onClick={dismiss}
        aria-label="close"
        className="rounded-lg p-1.5 text-indigo-500 hover:bg-indigo-100 dark:hover:bg-indigo-500/20"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
