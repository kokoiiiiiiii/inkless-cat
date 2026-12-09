/* eslint-disable tailwindcss/no-custom-classname -- PC Studio uses scoped CSS classes defined in pc-studio.css. */
import './pc-studio.css';

import {
  type ActiveSectionKey,
  type ResumeCustomSectionMode,
  useResumeHistory,
} from '@entities/resume';
import type { ResumeTemplate } from '@entities/template';
import { useUISelector } from '@entities/ui';
import { useAIProviderClient } from '@features/ai-provider-settings';
import {
  AIResumeInterviewProvider,
  useAIResumeInterviewLauncher,
} from '@features/ai-resume-interview';
import { resolveTemplateCopy, WorkspaceStorageBanner } from '@features/editor-shell';
import { ResumePreview } from '@features/resume-preview';
import { useMediaQuery } from '@shared/hooks';
import { useI18n } from '@shared/i18n';
import { useAppFeedback } from '@shared/ui/feedback';
import { StudioIcon } from '@shared/ui/icons';
import { LazyChunkBoundary } from '@shared/ui/LazyChunkBoundary';
import { FocusedModulesPanel } from '@widgets/modules-panel';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { useLocalSaveStatus } from '../../model/pc-studio/useLocalSaveStatus';
import { usePCStudioController } from '../../model/pc-studio/usePCStudioController';
import { useEditorPageController } from '../../model/useEditorPageController';
import AIWorkspaceDock from './AIWorkspaceDock';
import CreateCustomModuleDialog from './CreateCustomModuleDialog';
import ResumePreviewPane from './ResumePreviewPane';
import StudioHeader from './StudioHeader';
import TemplateCenterDialog from './TemplateCenterDialog';
import TemplateCenterPage from './TemplateCenterPage';
import WorkspaceSidebar from './WorkspaceSidebar';

const AIProviderSettingsDialog = lazy(
  () => import('@features/ai-provider-settings/ui/AIProviderSettingsDialog'),
);

type PCStudioWorkspaceProps = {
  aiConfigured: boolean;
  onOpenProviderSettings: (trigger?: HTMLButtonElement | null) => void;
  onTrackInterviewTrigger: (trigger: HTMLButtonElement) => void;
};

const isEditableTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tagName = target.tagName;
  return tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT';
};

const PCStudioWorkspace = ({
  aiConfigured,
  onOpenProviderSettings,
  onTrackInterviewTrigger,
}: PCStudioWorkspaceProps) => {
  const editor = useEditorPageController();
  const studio = usePCStudioController(editor);
  const saveStatus = useLocalSaveStatus();
  const { canUndo, canRedo, undoResume, redoResume } = useResumeHistory();
  const { t, locale, setLocale } = useI18n();
  const { showSuccess } = useAppFeedback();
  const interviewLauncher = useAIResumeInterviewLauncher();
  const isCompact = useMediaQuery('(max-width: 1199px)');
  const templateTriggerRef = useRef<HTMLButtonElement | null>(null);
  const templateManagerTriggerRef = useRef<HTMLButtonElement | null>(null);
  const createCustomModuleTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [templateCenterOpen, setTemplateCenterOpen] = useState(false);
  const [createCustomModuleOpen, setCreateCustomModuleOpen] = useState(false);
  const [personalMoreOpen, setPersonalMoreOpen] = useState(false);
  const wasTemplateCenterOpenRef = useRef(false);
  const wasCreateCustomModuleOpenRef = useRef(false);
  const restoreCreateModuleFocusRef = useRef(true);
  const currentTemplateId = useUISelector((state) => state.templateId);
  const setTemplateManagerOpen = studio.setTemplateOpen;
  const resumeName = studio.resume.personal.fullName?.trim() || t('modules.personal.title');
  const isCurrentBuiltIn = studio.templatePanel.baseTemplates.some(
    (template) => template.id === currentTemplateId,
  );
  const registeredTemplates = [
    ...studio.templatePanel.baseTemplates,
    ...studio.templatePanel.customTemplates,
  ];
  const currentTemplate = registeredTemplates.find((template) => template.id === currentTemplateId);
  const currentTemplateName = currentTemplate
    ? resolveTemplateCopy(currentTemplate, !isCurrentBuiltIn, t).name
    : t('template.gallery.missingTemplate');
  const activeTemplateIsBuiltIn = studio.templatePanel.baseTemplates.some(
    (template) => template.id === studio.templatePanel.activeTemplate.id,
  );
  const activeTemplateLocalizedName = resolveTemplateCopy(
    studio.templatePanel.activeTemplate,
    !activeTemplateIsBuiltIn,
    t,
  ).name;
  const moduleLabel = studio.moduleTitle(studio.activeModule);
  const isPersonalModule = studio.activeModule === 'personal';
  const isActiveModuleIncluded =
    studio.activeModule === 'personal' || studio.activeSections.includes(studio.activeModule);
  const showHiddenBanner = !isPersonalModule && !isActiveModuleIncluded;
  const showCompactVisibleBar = !isPersonalModule && isActiveModuleIncluded && isCompact;
  const showSidebar = !studio.previewFocus;
  const showEditor = !studio.previewFocus && (!isCompact || studio.compactMode === 'edit');
  const showPreview =
    studio.previewFocus || (!studio.aiOpen && (!isCompact || studio.compactMode === 'preview'));

  useEffect(() => {
    const handleGlobalHistoryKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      if (isEditableTarget(event.target)) return;

      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        if (!canUndo) return;
        event.preventDefault();
        undoResume();
      } else if ((key === 'z' && event.shiftKey) || (key === 'y' && event.ctrlKey && !event.metaKey)) {
        if (!canRedo) return;
        event.preventDefault();
        redoResume();
      }
    };

    document.addEventListener('keydown', handleGlobalHistoryKeyDown);
    return () => {
      document.removeEventListener('keydown', handleGlobalHistoryKeyDown);
    };
  }, [canRedo, canUndo, redoResume, undoResume]);

  const handleToggleLocale = useCallback(() => {
    setLocale(locale === 'en' ? 'zh-CN' : 'en');
  }, [locale, setLocale]);

  const handleApplyTemplate = useCallback(
    (template: ResumeTemplate) => {
      const isCustom = studio.templatePanel.customTemplates.some((item) => item.id === template.id);
      const localized = resolveTemplateCopy(template, isCustom, t);
      studio.templatePanel.handleTemplateStyleChange(template);
      showSuccess(t('template.gallery.templateApplied', { name: localized.name }));
    },
    [showSuccess, studio.templatePanel, t],
  );

  const handleTogglePreview = useCallback(() => {
    if (templateCenterOpen) {
      setTemplateCenterOpen(false);
      setTemplateManagerOpen(false);
    }
    if (studio.previewFocus) {
      studio.exitPreviewFocus();
      return;
    }
    if (isCompact) {
      if (studio.compactMode === 'preview' && !studio.aiOpen) {
        studio.setCompactMode('edit');
        return;
      }
      studio.closeAI();
      studio.enterCompactPreview();
      return;
    }
    studio.enterPreviewFocus();
  }, [isCompact, setTemplateManagerOpen, studio, templateCenterOpen]);

  const handleToggleAI = useCallback(() => {
    if (templateCenterOpen) {
      setTemplateCenterOpen(false);
      setTemplateManagerOpen(false);
      studio.openAI();
      return;
    }
    if (studio.aiOpen) {
      studio.closeAI();
    } else {
      studio.openAI();
    }
  }, [setTemplateManagerOpen, studio, templateCenterOpen]);

  const handleReturnToPreview = useCallback(() => {
    studio.closeAI(true);
    studio.exitPreviewFocus();
  }, [studio]);

  const handleBackToWorkspace = useCallback(() => {
    setTemplateCenterOpen(false);
    setTemplateManagerOpen(false);
  }, [setTemplateManagerOpen]);

  const handleCloseTemplateManager = useCallback(
    () => setTemplateManagerOpen(false),
    [setTemplateManagerOpen],
  );

  const handleOpenTemplateManager = useCallback(
    (trigger: HTMLButtonElement) => {
      templateManagerTriggerRef.current = trigger;
      setTemplateManagerOpen(true);
    },
    [setTemplateManagerOpen],
  );

  useLayoutEffect(() => {
    if (wasTemplateCenterOpenRef.current && !templateCenterOpen) {
      templateTriggerRef.current?.focus({ preventScroll: true });
    }
    wasTemplateCenterOpenRef.current = templateCenterOpen;
  }, [templateCenterOpen]);

  useLayoutEffect(() => {
    if (wasCreateCustomModuleOpenRef.current && !createCustomModuleOpen) {
      if (restoreCreateModuleFocusRef.current) {
        createCustomModuleTriggerRef.current?.focus({ preventScroll: true });
      } else {
        restoreCreateModuleFocusRef.current = true;
      }
    }
    wasCreateCustomModuleOpenRef.current = createCustomModuleOpen;
  }, [createCustomModuleOpen]);

  const handleOpenCreateCustomModule = useCallback((trigger: HTMLButtonElement) => {
    createCustomModuleTriggerRef.current = trigger;
    restoreCreateModuleFocusRef.current = true;
    setCreateCustomModuleOpen(true);
  }, []);

  const handleCloseCreateCustomModule = useCallback(() => {
    setCreateCustomModuleOpen(false);
  }, []);

  const handleCreateCustomModule = useCallback(
    (title: string, mode: ResumeCustomSectionMode) => {
      const createdKey = studio.createCustomModule(title, mode);
      if (createdKey) {
        restoreCreateModuleFocusRef.current = false;
        setCreateCustomModuleOpen(false);
      }
    },
    [studio],
  );

  const handleSectionToggle = useCallback(
    (key: string, included: boolean) => {
      studio.toggleSection(key as ActiveSectionKey, included);
    },
    [studio],
  );

  const handleOpenProviderSettings = useCallback(
    (trigger?: HTMLButtonElement | null) => {
      onOpenProviderSettings(trigger);
    },
    [onOpenProviderSettings],
  );

  const handleOpenAIInterview = useCallback(
    (trigger: HTMLButtonElement) => {
      onTrackInterviewTrigger(trigger);
      interviewLauncher.open(trigger);
    },
    [interviewLauncher, onTrackInterviewTrigger],
  );

  return (
    <>
      <StudioHeader
        saveStatus={saveStatus}
        resumeName={resumeName}
        templateName={currentTemplateName}
        aiOpen={studio.aiOpen}
        previewActive={studio.previewFocus || (isCompact && studio.compactMode === 'preview')}
        templateCenterOpen={templateCenterOpen}
        theme={studio.panelState.theme}
        templateButtonRef={templateTriggerRef}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undoResume}
        onRedo={redoResume}
        onImport={studio.ioActions.handleImport}
        onLoadSample={studio.templatePanel.handleResetSample}
        onClear={studio.ioActions.handleClear}
        onToggleLocale={handleToggleLocale}
        onOpenTemplates={() => setTemplateCenterOpen(true)}
        onToggleAI={handleToggleAI}
        onTogglePreview={handleTogglePreview}
        onToggleTheme={studio.panelState.toggleTheme}
        onExportJson={studio.ioActions.handleExportJson}
        onExportWorkspaceJson={studio.ioActions.handleExportWorkspaceJson}
        onExportMarkdown={studio.ioActions.handleExportMarkdown}
        onPrint={studio.ioActions.handlePrint}
        onExit={() => {
          globalThis.location.assign('/classic');
        }}
      />

      <WorkspaceStorageBanner />

      <main
        className="pc-workspace-grid"
        hidden={templateCenterOpen}
        data-compact={isCompact}
        data-ai-open={studio.aiOpen}
        data-preview-focus={studio.previewFocus}
        data-compact-mode={studio.compactMode}
      >
        {showSidebar && (
          <WorkspaceSidebar
            modules={studio.modules}
            selectedModule={studio.activeModule}
            activeSections={studio.activeSections}
            saveStatus={saveStatus}
            resumeName={resumeName}
            aiConfigured={aiConfigured}
            onSelect={studio.selectModule}
            onToggleSection={handleSectionToggle}
            onMoveSection={studio.moveSection}
            onAddCustomModule={handleOpenCreateCustomModule}
            onDeleteCustomModule={studio.removeCustomSection}
            onOpenAIInterview={handleOpenAIInterview}
            onOpenProviderSettings={handleOpenProviderSettings}
          />
        )}

        {showEditor && (
          <section
            className="pc-editor-stage"
            aria-label={t('editor.pcStudio.editModule')}
            data-testid="pc-editor-stage"
            onBlurCapture={studio.captureEditorSelection}
            onSelectCapture={studio.captureEditorSelection}
            onKeyUpCapture={studio.captureEditorSelection}
            onMouseUpCapture={studio.captureEditorSelection}
          >
            <div className="pc-editor-scroll" ref={studio.editorScrollContainerRef}>
              <div className="pc-focused-module" data-module={studio.activeModule}>
                {(showHiddenBanner || showCompactVisibleBar) && (
                  <div
                    className={`pc-module-status-bar ${showHiddenBanner ? 'is-hidden-module' : 'is-shown-module'}`}
                    data-testid="pc-module-status-bar"
                    data-module-visible={isActiveModuleIncluded ? 'true' : 'false'}
                    role={showHiddenBanner ? 'status' : undefined}
                  >
                    <div className="pc-module-status-bar-info">
                      <StudioIcon name={showHiddenBanner ? 'eye-off' : 'eye'} size={15} />
                      <span>
                        {showHiddenBanner
                          ? t('editor.pcStudio.moduleHiddenBanner')
                          : t('editor.pcStudio.shownInResume')}
                      </span>
                    </div>
                    <button
                      type="button"
                      className={`pc-module-status-action ${showHiddenBanner ? 'is-show' : 'is-hide'}`}
                      onClick={() => handleSectionToggle(studio.activeModule, showHiddenBanner)}
                    >
                      {showHiddenBanner
                        ? t('editor.pcStudio.showInResume')
                        : t('editor.pcStudio.hideFromResume')}
                    </button>
                  </div>
                )}
                <FocusedModulesPanel
                  selectedKey={studio.activeModule}
                  resume={studio.resume}
                  controller={studio.modulesController}
                  personalPresentation="pc-studio"
                  personalMoreOpen={personalMoreOpen}
                  onPersonalMoreOpenChange={setPersonalMoreOpen}
                />
              </div>
            </div>
          </section>
        )}

        {showPreview && (
          <ResumePreviewPane
            visible
            resume={studio.deferredResume}
            activeSections={studio.deferredActiveSections}
            registerSectionRef={studio.registerPreviewRef}
            templateStyle={studio.templatePanel.activeTemplate.previewStyle}
            accentColor={studio.templatePanel.activeTemplate.accentColor}
            theme={studio.templatePanel.activeTemplate.theme}
            title={activeTemplateLocalizedName}
            onFocusPreview={studio.previewFocus ? undefined : () => studio.enterPreviewFocus()}
            onReturnToEdit={studio.previewFocus ? studio.exitPreviewFocus : undefined}
          />
        )}

        {studio.aiOpen && (
          <AIWorkspaceDock
            moduleKey={studio.activeModule}
            moduleLabel={moduleLabel}
            fieldContext={studio.fieldContext}
            onClose={() => studio.closeAI()}
            onReturnToPreview={handleReturnToPreview}
            onOpenProviderSettings={handleOpenProviderSettings}
            onOpenAIInterview={handleOpenAIInterview}
          />
        )}
      </main>

      {(!showPreview || templateCenterOpen) && (
        <div className="pc-print-fallback" aria-hidden="true">
          <ResumePreview
            resume={studio.resume}
            activeSections={studio.activeSections}
            templateStyle={studio.templatePanel.activeTemplate.previewStyle}
            accentColor={studio.templatePanel.activeTemplate.accentColor}
            theme={studio.templatePanel.activeTemplate.theme}
          />
        </div>
      )}

      {templateCenterOpen && (
        <TemplateCenterPage
          builtInTemplates={studio.templatePanel.baseTemplates}
          customTemplates={studio.templatePanel.customTemplates}
          resume={studio.resume}
          activeSections={studio.activeSections}
          currentTemplateId={currentTemplateId}
          displayedFallbackTemplateName={activeTemplateLocalizedName}
          onBackToWorkspace={handleBackToWorkspace}
          onManageTemplates={handleOpenTemplateManager}
          onApplyTemplate={handleApplyTemplate}
        />
      )}

      <TemplateCenterDialog
        open={studio.templateOpen}
        triggerRef={templateManagerTriggerRef}
        builtInTemplates={studio.templatePanel.baseTemplates}
        customTemplates={studio.templatePanel.customTemplates}
        activeTemplateId={currentTemplateId}
        onClose={handleCloseTemplateManager}
        onStyleChange={(template) => {
          studio.templatePanel.handleTemplateStyleChange(template);
          studio.setTemplateOpen(false);
        }}
        onLoadSample={studio.templatePanel.handleTemplateSampleLoad}
        onSaveTemplate={studio.templatePanel.handleSaveCustomTemplate}
        onDeleteTemplate={studio.templatePanel.handleDeleteCustomTemplate}
        onUpdateTemplate={studio.templatePanel.handleUpdateCustomTemplate}
      />

      <CreateCustomModuleDialog
        open={createCustomModuleOpen}
        onClose={handleCloseCreateCustomModule}
        onCreate={handleCreateCustomModule}
      />
    </>
  );
};

const PCStudioPage = () => {
  const provider = useAIProviderClient();
  const { t, loadAIProviderTranslations } = useI18n();
  const [providerSettingsOpen, setProviderSettingsOpen] = useState(false);
  const [providerSettingsCreated, setProviderSettingsCreated] = useState(false);
  const [providerSettingsPreparing, setProviderSettingsPreparing] = useState(false);
  const [providerSettingsLoadFailed, setProviderSettingsLoadFailed] = useState(false);
  const providerSettingsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const lastInterviewTriggerRef = useRef<HTMLButtonElement | null>(null);

  const handleTrackInterviewTrigger = useCallback((trigger: HTMLButtonElement) => {
    lastInterviewTriggerRef.current = trigger;
  }, []);

  const openProviderSettings = useCallback(
    async (trigger?: HTMLButtonElement | null) => {
      providerSettingsTriggerRef.current = trigger ?? null;
      setProviderSettingsPreparing(true);
      setProviderSettingsLoadFailed(false);
      try {
        await loadAIProviderTranslations();
        setProviderSettingsCreated(true);
        setProviderSettingsOpen(true);
      } catch {
        setProviderSettingsLoadFailed(true);
      } finally {
        setProviderSettingsPreparing(false);
      }
    },
    [loadAIProviderTranslations],
  );

  const handleOpenProviderSettings = useCallback(
    (trigger?: HTMLButtonElement | null) => {
      void openProviderSettings(trigger);
    },
    [openProviderSettings],
  );

  const handleOpenProviderSettingsFromInterview = useCallback(() => {
    const returnTarget = lastInterviewTriggerRef.current?.isConnected
      ? lastInterviewTriggerRef.current
      : document.querySelector<HTMLButtonElement>('[data-testid="pc-sidebar-ai-settings"]');
    void openProviderSettings(returnTarget);
  }, [openProviderSettings]);

  const handleCloseProviderSettings = useCallback(() => {
    setProviderSettingsOpen(false);
  }, []);

  return (
    <div className="pc-studio" data-testid="pc-studio">
      <AIResumeInterviewProvider
        provider={provider}
        onOpenProviderSettings={handleOpenProviderSettingsFromInterview}
        variant="pc-studio"
      >
        <PCStudioWorkspace
          aiConfigured={provider.isConfigured}
          onOpenProviderSettings={handleOpenProviderSettings}
          onTrackInterviewTrigger={handleTrackInterviewTrigger}
        />
      </AIResumeInterviewProvider>

      {providerSettingsPreparing && (
        <span className="sr-only" role="status" aria-live="polite">
          {t('common.loadingFeature')}
        </span>
      )}

      {providerSettingsLoadFailed && (
        <div className="pc-studio-provider-error" role="alert">
          <p>{t('common.featureFailedLoad')}</p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void openProviderSettings(providerSettingsTriggerRef.current)}
            >
              {t('common.retry')}
            </button>
            <button type="button" onClick={() => setProviderSettingsLoadFailed(false)}>
              {t('common.cancel')}
            </button>
          </div>
        </div>
      )}

      {providerSettingsCreated && (
        <LazyChunkBoundary
          renderError={(reload) => (
            <div className="pc-studio-provider-error" role="alert">
              <p>{t('common.featureFailedLoad')}</p>
              <button type="button" onClick={reload}>
                {t('common.reloadPage')}
              </button>
            </div>
          )}
        >
          <Suspense fallback={null}>
            <AIProviderSettingsDialog
              open={providerSettingsOpen}
              onClose={handleCloseProviderSettings}
              triggerRef={providerSettingsTriggerRef}
              variant="pc-studio"
            />
          </Suspense>
        </LazyChunkBoundary>
      )}
    </div>
  );
};

export default PCStudioPage;
