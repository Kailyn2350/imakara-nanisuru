import React from 'react';
import { t } from '../utils/i18n';
import { AREA_LINKS } from '../guides/links';

export const SeoGuideSection: React.FC<{ creditOnly?: boolean }> = ({ creditOnly = false }) => {
  return (
    <footer className="mt-6 border-t border-slate-200 bg-slate-50/80 px-5 py-7 text-slate-600 md:px-8 md:py-9 dark:border-slate-800/80 dark:bg-slate-900/40 dark:text-slate-400">
      {!creditOnly && (
        <section className="space-y-4">
          <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-200">
            {t('seo.title')}
          </h2>

          <div className="grid grid-cols-1 gap-4 text-xs leading-relaxed md:grid-cols-2 md:gap-6">
            <div>
              <h3 className="font-bold text-slate-700 dark:text-slate-300">
                {t('seo.guide1Title')}
              </h3>
              <p className="mt-1">
                {t('seo.guide1Body')}
              </p>
            </div>

            <div>
              <h3 className="font-bold text-slate-700 dark:text-slate-300">
                {t('seo.guide2Title')}
              </h3>
              <p className="mt-1">
                {t('seo.guide2Body')}
              </p>
            </div>
          </div>

          <nav aria-label={t('seo.areaGuides')}>
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">{t('seo.areaGuides')}</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {AREA_LINKS.map(({ slug, area }) => (
                <li key={slug}>
                  <a
                    href={`/${slug}/`}
                    className="inline-block rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-indigo-300 dark:hover:border-indigo-500/50"
                  >
                    {area}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </section>
      )}

      {/* リクルート ホットペッパーグルメAPI 必須クレジット */}
      <div
        className={`text-center text-[11px] ${creditOnly ? '' : 'mt-6 border-t border-slate-200/80 pt-4 dark:border-slate-800'}`}
      >
        <p className="text-slate-500 dark:text-slate-400">
          {t('seo.creditPrefix')}
          <a
            href="https://webservice.recruit.co.jp/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-indigo-600 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-700 dark:text-indigo-400"
          >
            {t('seo.creditName')}
          </a>
          <span className="mx-1.5 text-slate-300 dark:text-slate-600">|</span>
          <span>{t('seo.osmCredit')}</span>
        </p>
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{t('seo.adNotice')}</p>
        <p className="mt-1 text-xs">
          <a
            href="/about/"
            className="inline-block py-2 text-slate-600 underline underline-offset-2 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-300"
          >
            {t('seo.aboutLink')}
          </a>
        </p>
        <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
          © {new Date().getFullYear()} {t('seo.copyright')}
        </p>
      </div>
    </footer>
  );
};
