import React from 'react';
import { t } from '../utils/i18n';

/**
 * UX 비침해 원칙:
 * - 전면 팝업 금지
 * - CLS(레이아웃 시프트) 방지를 위해 고정 높이(h-[90px])를 확보한 배너 슬롯
 */
export const AdBannerSlot: React.FC = () => {
  return (
    <aside
      aria-label={t('ad.slotAria')}
      className="mx-5 my-4 flex h-[90px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-100/70 px-4 text-center dark:border-slate-800 dark:bg-slate-900/50"
    >
      <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
        {t('ad.label')}
      </span>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        {t('ad.slotPlaceholder')}
      </p>
    </aside>
  );
};
