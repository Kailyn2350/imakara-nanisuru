import ja from '../locales/ja.json';
import ko from '../locales/ko.json';
import en from '../locales/en.json';

type LocaleDict = typeof ja;

export type Locale = 'ja' | 'ko' | 'en';
export const LOCALES: Locale[] = ['ja', 'ko', 'en'];

const locales: Record<string, LocaleDict> = {
  ja,
  ko: ko as LocaleDict,
  en: en as LocaleDict,
};

/** 주소가 /ko/… 이면 한국어, /en/… 이면 영어, 그 밖은 일본어 */
export function localeFromPath(pathname: string): Locale {
  const first = pathname.split('/')[1];
  return first === 'ko' || first === 'en' ? first : 'ja';
}

/** 해당 언어의 첫 화면 주소 */
export function localeHome(locale: Locale): string {
  return locale === 'ja' ? '/' : `/${locale}/`;
}

let currentLocale: Locale =
  typeof window !== 'undefined' ? localeFromPath(window.location.pathname) : 'ja';

export function getLocale(): Locale {
  return currentLocale;
}

export function setLocale(locale: string): void {
  if (locales[locale]) {
    currentLocale = locale as Locale;
  }
}

export function t(path: string, params?: Record<string, string | number>): string {
  const dict = locales[currentLocale] ?? ja;
  const parts = path.split('.');
  let value: unknown = dict;

  for (const part of parts) {
    if (value && typeof value === 'object' && part in (value as Record<string, unknown>)) {
      value = (value as Record<string, unknown>)[part];
    } else {
      return path;
    }
  }

  if (typeof value !== 'string') {
    return path;
  }

  if (!params) return value;

  return value.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    return key in params ? String(params[key]) : `{{${key}}}`;
  });
}

export function getTagLabel(tag: string): string {
  const dict = (locales[currentLocale] ?? ja).tags as Record<string, string>;
  return dict[tag] ?? tag;
}

export function getProFeatures(): string[] {
  return (locales[currentLocale] ?? ja).proModal.features;
}
