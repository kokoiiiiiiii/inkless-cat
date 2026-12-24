import './AIEnhancementDialog.css';

import { useI18n } from '@shared/i18n';
import { acquireBodyScrollLock } from '@shared/lib';
import { StudioIcon } from '@shared/ui/icons';
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

import { AI_ENHANCEMENT_INPUT_BUDGET_UTF16_CODE_UNITS } from '../lib/inputBudget';
import { validateEditedCandidate } from '../lib/validateEnhancementResult';
import { useAIResumeEnhancementContext } from '../model/AIResumeEnhancementContext';
import type { AIEnhancementErrorCode, AIEnhancementMode } from '../model/types';

const closeButtonClass =
  'inline-flex min-h-10 min-w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-lg text-slate-700 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
const secondaryButtonClass =
  'inline-flex min-h-10 items-center justify-center rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-400 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
const primaryButtonClass =
  'inline-flex min-h-10 items-center justify-center rounded-full bg-brand-600 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-brand-700 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-400 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-brand-500 dark:hover:bg-brand-400 motion-reduce:transition-none';
const fieldClass =
  'mt-2 min-h-28 w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm leading-6 text-slate-900 outline-hidden focus-visible:ring-2 focus-visible:ring-brand-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

const getFieldLabel = (kind: string, t: (key: string) => string) => {
  switch (kind) {
    case 'personal-summary': {
      return t('aiEnhancement.fields.personalSummary');
    }
    case 'experience-highlights': {
      return t('aiEnhancement.fields.experienceHighlights');
    }
    default: {
      return t('aiEnhancement.fields.projectSummary');
    }
  }
};

const AIEnhancementDialog = () => {
  const { t, locale } = useI18n();
  const {
    session,
    isConfigured,
    connectionStatus,
    providerConfiguration,
    openerRef,
    close,
    setMode,
    setCandidate,
    generate,
    cancelGeneration,
    apply,
  } = useAIResumeEnhancementContext();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  const isOpen = session !== null;

  useEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = openerRef.current;
    const releaseScrollLock = acquireBodyScrollLock();
    let isComposing = false;
    const focusableSelector =
      'button:not([disabled]), select:not([disabled]), textarea:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const getFocusableElements = () =>
      [...dialog.querySelectorAll<HTMLElement>(focusableSelector)].filter(
        (element) =>
          element.getAttribute('aria-hidden') !== 'true' && element.offsetParent !== null,
      );
    getFocusableElements()[0]?.focus();

    const handleCompositionStart = () => {
      isComposing = true;
    };
    const handleCompositionEnd = () => {
      isComposing = false;
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (event.isComposing || event.keyCode === 229 || isComposing) return;
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = getFocusableElements();
      const first = focusable[0];
      const last = focusable.at(-1);
      if (!first || !last) {
        event.preventDefault();
      } else if (!dialog.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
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
      opener?.focus();
    };
  }, [close, isOpen, openerRef]);

  if (!session) return null;

  const isStudio =
    typeof document !== 'undefined' && Boolean(document.querySelector('[data-testid="pc-studio"]'));
  const studioPart = (part: string) => (isStudio ? part : undefined);

  const fieldLabel = getFieldLabel(session.target.kind, t);
  const modeKeys: AIEnhancementMode[] = ['professional', 'concise', 'expand', 'outcome'];
  const candidateValidation = validateEditedCandidate(
    session.candidate,
    session.target,
    session.original,
  );
  const isGenerating = session.status === 'streaming' || session.status === 'validating';
  const errorMessage = (() => {
    if (session.providerErrorCode) {
      return t(`aiProvider.errors.${session.providerErrorCode}`, {
        status: session.providerStatusCode ?? '',
      });
    }
    if (session.errorCode === 'provider_error') {
      return t('aiEnhancement.errors.provider_error');
    }
    if (session.errorCode) {
      return t(`aiEnhancement.errors.${session.errorCode as AIEnhancementErrorCode}`);
    }
    return '';
  })();

  return createPortal(
    <div
      // eslint-disable-next-line tailwindcss/no-custom-classname -- Scoped PC Studio portal backdrop classes defined in AIEnhancementDialog.css.
      className={`fixed inset-0 z-[70] flex min-h-dvh items-center justify-center overflow-y-auto bg-slate-950/50 px-2 py-2 sm:px-6 sm:py-5 dark:bg-black/70 print:hidden${isStudio ? ` ${'pc-enhance-backdrop'} ${'pc-studio-enhance-backdrop'}` : ''}`}
      data-studio-variant={isStudio ? 'pc-studio' : undefined}
      data-testid={isStudio ? 'pc-enhance-backdrop' : undefined}
    >
      <div
        ref={dialogRef}
        className="my-auto flex max-h-[calc(100dvh-1rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-2xl sm:max-h-[calc(100dvh-2.5rem)] dark:border-slate-700 dark:bg-slate-900"
        data-studio-variant={isStudio ? 'pc-studio' : undefined}
        data-pc-enhance={studioPart('surface')}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <header
          className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 px-4 py-4 sm:px-6 sm:py-5 dark:border-slate-700"
          data-pc-enhance={studioPart('header')}
        >
          <div className="min-w-0" data-pc-enhance={studioPart('header-copy')}>
            {isStudio && (
              <span data-pc-enhance="badge" aria-hidden="true">
                <StudioIcon name="sparkles" size={18} />
              </span>
            )}
            <div className="min-w-0">
              <h2
                id={titleId}
                className="text-lg font-semibold text-slate-900 dark:text-white"
                data-pc-enhance={studioPart('title')}
              >
                {t('aiEnhancement.title')}
              </h2>
              <p
                id={descriptionId}
                className="mt-1 text-sm text-slate-600 dark:text-slate-300"
                data-pc-enhance={studioPart('subtitle')}
              >
                {fieldLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            className={closeButtonClass}
            data-pc-enhance={studioPart('close-btn')}
            onClick={close}
            aria-label={t('aiEnhancement.close')}
          >
            {isStudio ? <StudioIcon name="close" size={15} /> : <span aria-hidden="true">×</span>}
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {isConfigured ? (
            <p className="text-xs text-slate-500 dark:text-slate-400" role="status">
              {t(`aiEnhancement.providerStatus.${connectionStatus}`)}
            </p>
          ) : (
            <p
              className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
              role="status"
            >
              {t('aiEnhancement.providerNotConfigured')}
            </p>
          )}

          <div className="mt-4 grid gap-4">
            <div>
              <label
                htmlFor={`${titleId}-mode`}
                className="text-sm font-medium text-slate-800 dark:text-slate-100"
              >
                {t('aiEnhancement.modeLabel')}
              </label>
              <select
                id={`${titleId}-mode`}
                className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-hidden focus-visible:ring-2 focus-visible:ring-brand-400 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                value={session.mode}
                disabled={isGenerating}
                onChange={(event) => setMode(event.currentTarget.value as AIEnhancementMode)}
              >
                {modeKeys.map((mode) => (
                  <option key={mode} value={mode}>
                    {t(`aiEnhancement.modes.${mode}.label`)}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
                {t(`aiEnhancement.modes.${session.mode}.description`)}
              </p>
            </div>

            <div>
              <h3 className="text-sm font-medium text-slate-800 dark:text-slate-100">
                {t('aiEnhancement.original')}
              </h3>
              <div className="mt-2 max-h-48 min-h-20 overflow-auto rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm leading-6 break-words whitespace-pre-wrap text-slate-700 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200">
                {session.originalText || t('aiEnhancement.emptyOriginal')}
              </div>
            </div>

            {isGenerating && (
              <section aria-labelledby={`${titleId}-preview-heading`}>
                <h3
                  id={`${titleId}-preview-heading`}
                  className="text-sm font-medium text-slate-800 dark:text-slate-100"
                >
                  {session.target.kind === 'experience-highlights'
                    ? t('aiEnhancement.structuredPreview')
                    : t('aiEnhancement.livePreview')}
                </h3>
                {session.target.kind === 'experience-highlights' && (
                  <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                    {t('aiEnhancement.structuredPreviewHint')}
                  </p>
                )}
                <div className="mt-2 max-h-56 min-h-24 overflow-auto rounded-xl border border-brand-200 bg-brand-50/70 px-3 py-2.5 text-sm leading-6 break-words whitespace-pre-wrap text-slate-800 dark:border-brand-900 dark:bg-slate-950 dark:text-slate-100">
                  {session.preview || t('aiEnhancement.waitingForContent')}
                </div>
              </section>
            )}

            {session.status === 'suggested' && (
              <div>
                <label
                  htmlFor={`${titleId}-candidate`}
                  className="text-sm font-medium text-slate-800 dark:text-slate-100"
                >
                  {t('aiEnhancement.suggestion')}
                </label>
                <textarea
                  id={`${titleId}-candidate`}
                  className={fieldClass}
                  rows={session.target.kind === 'experience-highlights' ? 6 : 5}
                  value={session.candidate}
                  onChange={(event) => setCandidate(event.currentTarget.value)}
                />
                {!candidateValidation.ok && (
                  <p className="mt-1.5 text-xs text-rose-700 dark:text-rose-300" role="alert">
                    {t(`aiEnhancement.errors.${candidateValidation.error}`)}
                  </p>
                )}
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {t('aiEnhancement.manualEditHint')}
                </p>
              </div>
            )}

            <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-5 text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
              <p>{t('aiEnhancement.privacyNotice')}</p>
              {isConfigured && providerConfiguration && (
                <p
                  className="mt-1 font-mono text-[11px] break-all text-slate-500 dark:text-slate-400"
                  data-testid="ai-enhancement-provider-disclosure"
                >
                  {providerConfiguration.model} · {providerConfiguration.baseUrl}
                </p>
              )}
            </div>

            {isGenerating && (
              <p className="text-sm text-slate-700 dark:text-slate-200" role="status">
                {session.status === 'validating'
                  ? t('aiEnhancement.validating')
                  : t('aiEnhancement.generating')}
              </p>
            )}
            {session.status === 'suggested' && (
              <p className="text-sm text-slate-700 dark:text-slate-200" role="status">
                {t('aiEnhancement.suggestionReady')}
              </p>
            )}
            {session.status === 'cancelled' && (
              <p
                className="text-sm text-slate-700 dark:text-slate-200"
                role="status"
                aria-live="polite"
              >
                {t('aiEnhancement.cancelled')}
              </p>
            )}
            {session.status === 'error' && errorMessage && (
              <div className="space-y-1 break-words">
                <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">
                  {errorMessage}
                </p>
                {session.errorCode === 'input_too_long' && (
                  <p
                    className="text-xs text-slate-600 dark:text-slate-300"
                    role="status"
                    aria-live="polite"
                  >
                    {t('aiEnhancement.inputBudget', {
                      current: session.inputCodeUnits ?? 0,
                      limit: AI_ENHANCEMENT_INPUT_BUDGET_UTF16_CODE_UNITS,
                    })}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <footer
          className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 sm:px-6 sm:py-4 dark:border-slate-700 dark:bg-slate-900/95"
          data-pc-enhance={studioPart('footer')}
        >
          <button type="button" className={secondaryButtonClass} onClick={close}>
            {t('aiEnhancement.keepOriginal')}
          </button>
          {isGenerating ? (
            <button type="button" className={secondaryButtonClass} onClick={cancelGeneration}>
              {t('aiEnhancement.cancelRequest')}
            </button>
          ) : (
            <button
              type="button"
              className={secondaryButtonClass}
              disabled={!isConfigured || !session.originalText.trim()}
              onClick={() => void generate(locale === 'en' ? 'en' : 'zh-CN')}
            >
              {session.status === 'suggested' ||
              session.status === 'error' ||
              session.status === 'cancelled'
                ? t('aiEnhancement.regenerate')
                : t('aiEnhancement.generate')}
            </button>
          )}
          {session.status === 'suggested' && (
            <button
              type="button"
              className={primaryButtonClass}
              disabled={!candidateValidation.ok}
              onClick={apply}
            >
              {t('aiEnhancement.apply')}
            </button>
          )}
        </footer>
      </div>
    </div>,
    document.body,
  );
};

export default AIEnhancementDialog;
