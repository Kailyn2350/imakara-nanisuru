import React from 'react';
import { Moon, Sun, Compass } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { LandingView } from './components/LandingView';
import { QuestionFlow } from './components/QuestionFlow';
import { LoadingScreen } from './components/LoadingScreen';
import { ResultCard } from './components/ResultCard';
import { AdBannerSlot } from './components/AdBannerSlot';
import { ProModal } from './components/ProModal';
import { SeoGuideSection } from './components/SeoGuideSection';
import { LanguageSuggestion, LanguageSwitcher } from './components/LanguageSwitcher';
import { SHOW_AD_SLOT, SHOW_PRO_PREVIEW } from './utils/features';
import { t } from './utils/i18n';

const AppShell: React.FC = () => {
  const { screen, isDark, toggleTheme, restartAll } = useApp();

  return (
    <div className="min-h-dvh bg-slate-100/80 transition-colors duration-200 dark:bg-slate-950">
      {/* Responsive container: mobile-first (430px) -> PC desktop (max-w-5xl) */}
      <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-slate-50 shadow-xl shadow-slate-900/5 transition-colors duration-200 md:max-w-4xl md:shadow-none lg:max-w-5xl dark:bg-[#0b1120] dark:shadow-black/50">
        {/* Compact Sticky Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200/70 bg-slate-50/90 px-5 py-2.5 backdrop-blur-md md:px-8 md:py-3 dark:border-slate-800/80 dark:bg-[#0b1120]/90">
          <button type="button" onClick={restartAll} className="flex items-center gap-2 text-left">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm dark:bg-indigo-500">
              <Compass className="h-4.5 w-4.5" />
            </span>
            <span className="text-base font-extrabold tracking-tight text-slate-900 md:text-lg dark:text-white">
              {t('appName')}
            </span>
          </button>

          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? t('app.themeLight') : t('app.themeDark')}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-amber-300 dark:hover:bg-slate-800"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>
        <LanguageSuggestion />

        {/* Main Active Screen */}
        <main className="flex flex-1 flex-col">
          {screen === 'landing' && <LandingView />}
          {screen === 'questions' && <QuestionFlow />}
          {screen === 'loading' && <LoadingScreen />}
          {screen === 'results' && (
            <>
              <ResultCard />
              {SHOW_AD_SLOT && (
                <div className="md:px-3">
                  <AdBannerSlot />
                </div>
              )}
            </>
          )}
        </main>

        {/* SEO & Recruit API Credit Section (Visible on Landing and Results) */}
        {screen === 'landing' && <SeoGuideSection />}
        {screen === 'results' && <SeoGuideSection creditOnly />}

        {/* Phase 2 Pro Feature Preview Modal */}
        {SHOW_PRO_PREVIEW && <ProModal />}
      </div>
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
