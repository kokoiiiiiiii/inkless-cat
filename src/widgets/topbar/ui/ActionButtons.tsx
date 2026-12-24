import { useAIProviderClient } from '@features/ai-provider-settings';
import { AIResumeInterviewProvider, CreateResumeWithAIButton } from '@features/ai-resume-interview';
import { type Locale, useI18n } from '@shared/i18n';
import { acquireBodyScrollLock } from '@shared/lib/scrollLock';
import { LazyChunkBoundary } from '@shared/ui/LazyChunkBoundary';
import type { ChangeEvent, RefObject } from 'react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { baseButtonClass, primaryButtonClass } from './constants';

const AIProviderSettingsDialog = lazy(
  () => import('@features/ai-provider-settings/ui/AIProviderSettingsDialog'),
);

type ActionButtonsProps = {
  onResetSample: () => void;
  onClear: () => void;
  onImportClick: () => void;
  onExport: () => void;
  onExportWorkspace: () => void;
  onExportMarkdown: () => void;
  onPrint: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onLocaleChange: (nextLocale: Locale, options?: { loadTemplate?: boolean }) => void;
};

const ActionButtons = ({
  onResetSample,
  onClear,
  onImportClick,
  onExport,
  onExportWorkspace,
  onExportMarkdown,
  onPrint,
  theme,
  onToggleTheme,
  inputRef,
  onFileChange,
  onLocaleChange,
}: ActionButtonsProps) => {
  const { loadAIProviderTranslations, t, locale } = useI18n();
  const provider = useAIProviderClient();
  const [pendingLocale, setPendingLocale] = useState<Locale | null>(null);
  const [aiSettingsOpen, setAISettingsOpen] = useState(false);
  const [aiSettingsPreparing, setAISettingsPreparing] = useState(false);
  const [aiSettingsLoadFailed, setAISettingsLoadFailed] = useState(false);
  const localeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const aiSettingsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeAISettings = useCallback(() => setAISettingsOpen(false), []);
  const loadAndOpenAISettings = useCallback(async () => {
    setAISettingsPreparing(true);
    setAISettingsLoadFailed(false);
    try {
      await loadAIProviderTranslations();
      setAISettingsOpen(true);
    } catch {
      setAISettingsLoadFailed(true);
    } finally {
      setAISettingsPreparing(false);
    }
  }, [loadAIProviderTranslations]);
  const openAISettings = useCallback(() => {
    void loadAndOpenAISettings();
  }, [loadAndOpenAISettings]);
  const nextLocale = locale === 'en' ? 'zh-CN' : 'en';
  const translateWithFallback = (key: string, fallback: string) => {
    const translated = t(key);
    return translated === key ? fallback : translated;
  };

  const openLocaleDialog = () => setPendingLocale(nextLocale);
  const closeLocaleDialog = () => setPendingLocale(null);

  const localeNameFallback = pendingLocale === 'en' ? 'English' : '中文';
  const targetLocaleName =
    pendingLocale === null
      ? ''
      : translateWithFallback(`topbar.langSwitch.localeNames.${pendingLocale}`, localeNameFallback);

  const handleLanguageOnly = () => {
    if (!pendingLocale) return;
    onLocaleChange(pendingLocale);
    closeLocaleDialog();
  };

  const handleLoadTemplate = () => {
    if (!pendingLocale) return;
    onLocaleChange(pendingLocale, { loadTemplate: true });
    closeLocaleDialog();
  };

  useEffect(() => {
    if (!pendingLocale) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const localeTrigger = localeTriggerRef.current;
    const releaseScrollLock = acquireBodyScrollLock();
    let isComposing = false;

    const getFocusableElements = () => [
      ...dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ];
    getFocusableElements()[0]?.focus();

    const handleCompositionStart = () => {
      isComposing = true;
    };
    const handleCompositionEnd = () => {
      isComposing = false;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (isComposing || event.isComposing || event.keyCode === 229) {
          return;
        }
        event.preventDefault();
        setPendingLocale(null);
        return;
      }
      if (event.key !== 'Tab') return;

      const focusableElements = getFocusableElements();
      const first = focusableElements[0];
      const last = focusableElements.at(-1);
      if (!first || !last) {
        event.preventDefault();
        return;
      }

      const activeElement = document.activeElement;
      if (!activeElement || !dialog.contains(activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }

      if (event.shiftKey && activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('compositionstart', handleCompositionStart, true);
    document.addEventListener('compositionend', handleCompositionEnd, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('compositionstart', handleCompositionStart, true);
      document.removeEventListener('compositionend', handleCompositionEnd, true);
      document.removeEventListener('keydown', handleKeyDown);
      releaseScrollLock();
      localeTrigger?.focus();
    };
  }, [pendingLocale]);

  const showStudioLink = import.meta.env.VITE_ENABLE_PC_STUDIO !== 'false';
  const localeDialogContent = pendingLocale ? (
    <div
      className="fixed inset-0 z-[60] flex min-h-dvh items-center justify-center bg-slate-900/50 px-4 py-6 backdrop-blur-xs dark:bg-slate-900/70 sm:px-6 print:hidden"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          closeLocaleDialog();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="relative w-full max-w-md translate-y-6 rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-2xl transition-transform dark:border-slate-700 dark:bg-slate-900 sm:translate-y-4 lg:translate-y-2"
        role="dialog"
        aria-modal="true"
        aria-labelledby="locale-dialog-title"
        aria-describedby="locale-dialog-description"
      >
        <h3
          id="locale-dialog-title"
          className="text-lg font-semibold text-slate-900 dark:text-white"
        >
          {translateWithFallback('topbar.langSwitch.title', '切换语言')}
        </h3>
        <p
          id="locale-dialog-description"
          className="mt-2 text-sm text-slate-600 dark:text-slate-300"
        >
          {t('topbar.langSwitch.description', {
            language: targetLocaleName || localeNameFallback,
          })}
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            className="flex-1 rounded-full border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:text-slate-900 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-300 dark:border-slate-700 dark:text-slate-200 dark:hover:border-slate-500"
            onClick={handleLanguageOnly}
          >
            {translateWithFallback('topbar.langSwitch.languageOnly', '仅切换语言')}
          </button>
          <button
            type="button"
            className="flex-1 rounded-full bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-600 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-300"
            onClick={handleLoadTemplate}
          >
            {t('topbar.langSwitch.loadTemplate', {
              language: targetLocaleName || localeNameFallback,
            })}
          </button>
        </div>
        <button
          type="button"
          className="mt-4 text-sm font-medium text-slate-400 transition hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
          onClick={closeLocaleDialog}
        >
          {t('common.cancel')}
        </button>
      </div>
    </div>
  ) : null;

  return (
    <AIResumeInterviewProvider provider={provider} onOpenProviderSettings={openAISettings}>
      <>
        <div className="scrollbar-thin flex w-full flex-nowrap items-center gap-2 overflow-x-auto pb-1 sm:w-auto sm:flex-wrap sm:justify-end sm:overflow-visible sm:pb-0">
          <button type="button" className={baseButtonClass} onClick={onResetSample}>
            {t('topbar.loadSample')}
          </button>
          <button type="button" className={baseButtonClass} onClick={onClear}>
            {t('topbar.clear')}
          </button>
          <button type="button" className={baseButtonClass} onClick={onImportClick}>
            {t('topbar.import')}
          </button>
          <button type="button" className={baseButtonClass} onClick={onExport}>
            {t('topbar.export')}
          </button>
          <button type="button" className={baseButtonClass} onClick={onExportWorkspace}>
            {t('topbar.exportWorkspace')}
          </button>
          <button type="button" className={baseButtonClass} onClick={onExportMarkdown}>
            {t('topbar.exportMarkdown')}
          </button>
          <button type="button" className={primaryButtonClass} onClick={onPrint}>
            {t('topbar.print')}
          </button>
          <CreateResumeWithAIButton />
          <button
            ref={aiSettingsTriggerRef}
            type="button"
            className={baseButtonClass}
            onClick={openAISettings}
          >
            {t('topbar.aiProviderSettings')}
          </button>
          <button type="button" className={baseButtonClass} onClick={onToggleTheme}>
            {theme === 'light' ? t('topbar.themeDark') : t('topbar.themeLight')}
          </button>
          <button
            ref={localeTriggerRef}
            type="button"
            className={baseButtonClass}
            onClick={openLocaleDialog}
          >
            {t('topbar.toggleLang')}
          </button>
          {showStudioLink && (
            <button
              type="button"
              className={baseButtonClass}
              data-testid="classic-back-to-studio"
              onClick={() => globalThis.location.assign('/')}
            >
              {t('topbar.backToStudio')}
            </button>
          )}
          <input
            ref={inputRef}
            className="sr-only"
            type="file"
            accept="application/json,.json"
            onChange={onFileChange}
          />
        </div>
        {aiSettingsPreparing && (
          <span className="sr-only" role="status">
            {t('common.loadingFeature')}
          </span>
        )}
        {aiSettingsLoadFailed && (
          <div
            className="fixed bottom-4 right-4 z-[100] max-w-sm rounded-xl border border-rose-300 bg-white p-4 text-sm text-slate-900 shadow-xl dark:border-rose-800 dark:bg-slate-950 dark:text-slate-100 print:hidden"
            role="alert"
          >
            <p>{t('common.featureFailedLoad')}</p>
            <div className="mt-2 flex items-center gap-3">
              <button className="font-semibold underline" type="button" onClick={openAISettings}>
                {t('common.retry')}
              </button>
              <button
                className="text-xs text-slate-500 underline dark:text-slate-400"
                type="button"
                onClick={() => setAISettingsLoadFailed(false)}
              >
                {t('common.cancel')}
              </button>
            </div>
          </div>
        )}
        {aiSettingsOpen && (
          <LazyChunkBoundary
            renderError={(reload) => (
              <div
                className="fixed bottom-4 right-4 z-[100] max-w-sm rounded-xl border border-rose-300 bg-white p-4 text-sm text-slate-900 shadow-xl dark:border-rose-800 dark:bg-slate-950 dark:text-slate-100 print:hidden"
                role="alert"
              >
                <p>{t('common.featureFailedLoad')}</p>
                <button className="mt-2 font-semibold underline" type="button" onClick={reload}>
                  {t('common.reloadPage')}
                </button>
              </div>
            )}
          >
            <Suspense
              fallback={
                <span className="sr-only" role="status">
                  {t('common.loadingFeature')}
                </span>
              }
            >
              <AIProviderSettingsDialog
                open={aiSettingsOpen}
                onClose={closeAISettings}
                triggerRef={aiSettingsTriggerRef}
              />
            </Suspense>
          </LazyChunkBoundary>
        )}
        {localeDialogContent &&
          (typeof document === 'undefined'
            ? localeDialogContent
            : createPortal(localeDialogContent, document.body))}
      </>
    </AIResumeInterviewProvider>
  );
};

export default ActionButtons;
