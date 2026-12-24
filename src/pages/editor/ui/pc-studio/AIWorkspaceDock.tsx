/* eslint-disable tailwindcss/no-custom-classname -- PC Studio uses scoped CSS classes defined in pc-studio.css. */
import { useAIProviderClient } from '@features/ai-provider-settings';
import type { AIEnhancementTarget } from '@features/ai-resume-enhancement';
import { useAIResumeEnhancementLauncher } from '@features/ai-resume-enhancement';
import { useI18n } from '@shared/i18n';
import { StudioIcon } from '@shared/ui/icons';
import { LazyChunkBoundary } from '@shared/ui/LazyChunkBoundary';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';

import type {
  StudioFieldContext,
  StudioModuleKey,
} from '../../model/pc-studio/usePCStudioController';

const AIProviderSettingsDialog = lazy(
  () => import('@features/ai-provider-settings/ui/AIProviderSettingsDialog'),
);

type AIWorkspaceDockProps = {
  moduleKey: StudioModuleKey;
  moduleLabel: string;
  fieldContext: StudioFieldContext | null;
  onClose: () => void;
  onReturnToPreview: () => void;
  onOpenProviderSettings?: (trigger?: HTMLButtonElement | null) => void;
  onOpenAIInterview?: (trigger: HTMLButtonElement) => void;
};

const AIWorkspaceDock = ({
  moduleKey,
  moduleLabel,
  fieldContext,
  onClose,
  onReturnToPreview,
  onOpenProviderSettings,
  onOpenAIInterview,
}: AIWorkspaceDockProps) => {
  const { t, loadAIProviderTranslations } = useI18n();
  const provider = useAIProviderClient();
  const launcher = useAIResumeEnhancementLauncher();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsCreated, setSettingsCreated] = useState(false);
  const [settingsPreparing, setSettingsPreparing] = useState(false);
  const [settingsLoadFailed, setSettingsLoadFailed] = useState(false);
  const settingsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const settingsLinkRef = useRef<HTMLButtonElement | null>(null);
  const enhancementTriggerRef = useRef<HTMLButtonElement | null>(null);
  const inlineMountRef = useRef<HTMLDivElement | null>(null);
  const inlineMountSnapshotRef = useRef<HTMLDivElement | null>(null);
  const closeInlineRef = useRef(launcher.closeInline);
  closeInlineRef.current = launcher.closeInline;
  const setInlineMountRef = useCallback((node: HTMLDivElement | null) => {
    inlineMountRef.current = node;
    if (node) inlineMountSnapshotRef.current = node;
  }, []);
  const isSupported = Boolean(fieldContext?.aiTarget);
  const currentFieldId = fieldContext?.fieldId ?? null;
  const previousContextRef = useRef<{ moduleKey: StudioModuleKey; fieldId: string | null }>({
    moduleKey,
    fieldId: currentFieldId,
  });

  useEffect(() => {
    const previous = previousContextRef.current;
    if (previous.moduleKey !== moduleKey || previous.fieldId !== currentFieldId) {
      previousContextRef.current = { moduleKey, fieldId: currentFieldId };
      const mountNode = inlineMountSnapshotRef.current;
      if (mountNode && currentFieldId !== 'personal.summary') {
        closeInlineRef.current(mountNode);
      }
    }
  }, [currentFieldId, moduleKey]);

  useEffect(() => {
    return () => {
      const mountNode = inlineMountSnapshotRef.current;
      if (mountNode) closeInlineRef.current(mountNode);
    };
  }, []);

  const openProviderSettings = useCallback(
    async (trigger?: HTMLButtonElement | null) => {
      const opener = trigger ?? settingsLinkRef.current ?? settingsTriggerRef.current;
      if (opener) settingsTriggerRef.current = opener;
      if (onOpenProviderSettings) {
        onOpenProviderSettings(opener);
        return;
      }
      setSettingsPreparing(true);
      setSettingsLoadFailed(false);
      try {
        await loadAIProviderTranslations();
        setSettingsCreated(true);
        setSettingsOpen(true);
      } catch {
        setSettingsLoadFailed(true);
      } finally {
        setSettingsPreparing(false);
      }
    },
    [loadAIProviderTranslations, onOpenProviderSettings],
  );

  const requestEnhancement = useCallback(() => {
    const target: AIEnhancementTarget | null = fieldContext?.aiTarget ?? null;
    const opener = enhancementTriggerRef.current;
    if (!target || !opener) return;
    if (target.kind === 'personal-summary' && inlineMountRef.current && fieldContext) {
      launcher.open(target, opener, {
        presentation: 'inline',
        mountNode: inlineMountRef.current,
        fieldLabel: fieldContext.fieldLabel,
        sourceValue: fieldContext.sourceValue,
        sourceRevision: fieldContext.sourceRevision,
        workspaceGeneration: fieldContext.workspaceGeneration,
        selectionRange: fieldContext.selectionRange,
        onConfigureProvider: () => void openProviderSettings(),
      });
      return;
    }
    launcher.open(target, opener);
  }, [fieldContext, launcher, openProviderSettings]);

  /* eslint-disable jsx-a11y/no-noninteractive-tabindex -- The named dock scroll region must accept keyboard focus. */
  return (
    <aside
      className="pc-ai-dock"
      aria-label={t('editor.pcStudio.aiTitle')}
      data-testid="pc-ai-dock"
    >
      <header className="pc-ai-dock-header">
        <div className="pc-ai-dock-symbol" aria-hidden="true">
          <StudioIcon name="sparkles" size={18} />
        </div>
        <div>
          <span className="pc-eyebrow">{t('editor.pcStudio.aiContext')}</span>
          <h2>{t('editor.pcStudio.aiTitle')}</h2>
        </div>
        <button
          type="button"
          className="pc-panel-close"
          onClick={onClose}
          aria-label={t('editor.pcStudio.close')}
        >
          <StudioIcon name="close" size={16} />
        </button>
      </header>

      <div className="pc-ai-context-card">
        <div>
          <span>{t('editor.pcStudio.currentModule')}</span>
          <strong>{moduleLabel}</strong>
        </div>
        <div>
          <span>{t('editor.pcStudio.currentField')}</span>
          <strong
            data-testid="pc-ai-field-context"
            data-field-id={fieldContext?.fieldId}
            data-write-target={fieldContext?.writeTarget ?? ''}
            data-source-kind={
              Array.isArray(fieldContext?.sourceValue) ? 'list' : typeof fieldContext?.sourceValue
            }
          >
            {fieldContext?.fieldLabel || t('editor.pcStudio.noField')}
          </strong>
        </div>
        <span className="pc-ai-context-pill" data-module-context={moduleKey}>
          {fieldContext ? t('editor.pcStudio.aiContext') : t('editor.pcStudio.editModule')}
        </span>
      </div>

      <div
        className="pc-ai-dock-body"
        role="region"
        aria-label={t('editor.pcStudio.aiTitle')}
        tabIndex={0}
      >
        <div className="pc-ai-prompt-card">
          <span className="pc-ai-orbit" aria-hidden="true">
            <StudioIcon name="sparkles" size={18} />
          </span>
          <h3>{t('editor.pcStudio.aiTitle')}</h3>
          <p>
            {fieldContext
              ? isSupported
                ? t('editor.pcStudio.aiSupported')
                : t('editor.pcStudio.aiUnsupported')
              : t('editor.pcStudio.noField')}
          </p>
        </div>

        {fieldContext && isSupported && provider.isConfigured ? (
          <button
            ref={enhancementTriggerRef}
            className="pc-ai-primary-action"
            type="button"
            onClick={requestEnhancement}
          >
            <StudioIcon name="sparkles" size={15} />
            {t('editor.pcStudio.requestSuggestion')}
          </button>
        ) : fieldContext && isSupported ? (
          <button
            ref={settingsTriggerRef}
            className="pc-ai-primary-action"
            type="button"
            aria-haspopup="dialog"
            onClick={(event) => void openProviderSettings(event.currentTarget)}
            disabled={settingsPreparing}
          >
            <StudioIcon name="settings" size={15} />
            {settingsPreparing
              ? t('common.loadingFeature')
              : t('editor.pcStudio.configureProvider')}
          </button>
        ) : fieldContext ? (
          <p className="pc-ai-supported-note">{t('editor.pcStudio.aiUnsupported')}</p>
        ) : null}

        <button
          ref={settingsLinkRef}
          className="pc-ai-settings-link"
          type="button"
          aria-haspopup="dialog"
          onClick={(event) => void openProviderSettings(event.currentTarget)}
        >
          <StudioIcon name="settings" size={14} />
          <span>{t('topbar.aiProviderSettings')}</span>
        </button>

        {settingsLoadFailed && (
          <div className="pc-ai-inline-error" role="alert">
            <span>{t('common.featureFailedLoad')}</span>
            <button type="button" onClick={() => void openProviderSettings()}>
              {t('common.retry')}
            </button>
            <button type="button" onClick={() => setSettingsLoadFailed(false)}>
              {t('common.cancel')}
            </button>
          </div>
        )}

        <div
          ref={setInlineMountRef}
          className="pc-ai-inline-mount"
          data-testid="pc-ai-inline-mount"
        />

        {onOpenAIInterview && (
          <section className="pc-ai-interview-card" aria-label={t('editor.pcStudio.aiInterview')}>
            <div className="pc-ai-interview-card-head">
              <span className="pc-ai-interview-card-icon" aria-hidden="true">
                <StudioIcon name="message-sparkles" size={15} />
              </span>
              <div>
                <h4>{t('editor.pcStudio.aiInterview')}</h4>
                <p>{t('editor.pcStudio.aiInterviewDesc')}</p>
              </div>
            </div>
            <button
              type="button"
              className="pc-ai-interview-launch"
              data-testid="pc-dock-ai-interview"
              aria-haspopup="dialog"
              onClick={(event) => onOpenAIInterview(event.currentTarget)}
            >
              <StudioIcon name="message-sparkles" size={14} />
              <span>{t('editor.pcStudio.aiInterviewShort')}</span>
            </button>
          </section>
        )}

        <div className="pc-ai-privacy-note">
          <StudioIcon name="shield" size={15} />
          <p>{t('editor.pcStudio.aiPrivacy')}</p>
        </div>
      </div>

      <footer className="pc-ai-dock-footer">
        <button type="button" onClick={onReturnToPreview}>
          {t('editor.pcStudio.returnToPreview')}
        </button>
      </footer>

      {!onOpenProviderSettings && settingsCreated && (
        <LazyChunkBoundary
          renderError={(reload) => (
            <div className="pc-ai-inline-error" role="alert">
              <span>{t('common.featureFailedLoad')}</span>
              <button type="button" onClick={reload}>
                {t('common.reloadPage')}
              </button>
            </div>
          )}
        >
          <Suspense fallback={null}>
            <AIProviderSettingsDialog
              open={settingsOpen}
              onClose={() => setSettingsOpen(false)}
              triggerRef={settingsTriggerRef}
              variant="pc-studio"
            />
          </Suspense>
        </LazyChunkBoundary>
      )}
    </aside>
  );
  /* eslint-enable jsx-a11y/no-noninteractive-tabindex */
};

export default AIWorkspaceDock;
