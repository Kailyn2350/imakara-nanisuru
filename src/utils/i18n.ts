import ja from '../locales/ja.json';

type LocaleDict = typeof ja;

const locales: Record<string, LocaleDict> = {
  ja,
};

let currentLocale = 'ja';

export function getLocale(): string {
  return currentLocale;
}

export function setLocale(locale: string): void {
  if (locales[locale]) {
    currentLocale = locale;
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
