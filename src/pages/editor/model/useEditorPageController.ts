import { useResumeActions, useResumeState } from '@entities/resume';
import { DEFAULT_TEMPLATE_ID, templates as builtInTemplates } from '@entities/template';
import { useUIActions, useUIState } from '@entities/ui';
import {
  useCustomSectionPrompt,
  useDestructiveAction,
  useEditorIoActions,
  useEditorPanels,
  useEditorTemplatePanel,
  useMobileSwitcher,
  useScrollSync,
} from '@features/editor-shell';
import { useExportResume } from '@features/export-resume';
import { useImportResume } from '@features/import-resume';
import { useModulesPanelController } from '@features/modules-panel';
import { useSortableSections } from '@features/sort-modules';
import { useMediaQuery } from '@shared/hooks';
import { useI18n } from '@shared/i18n';
import { useCallback, useDeferredValue } from 'react';

export const useEditorPageController = () => {
  const { t, setLocale } = useI18n();
  const { resume, activeSections } = useResumeState();
  const { updateResume, resetState, setHasResumeChanges } = useResumeActions();
  const { theme, templateId, customTemplates, templatePanelOpen, modulePanelOpen, mobileView } =
    useUIState();
  const {
    setTheme,
    setTemplateId,
    setCustomTemplates,
    setTemplatePanelOpen,
    setModulePanelOpen,
    setMobileView,
  } = useUIActions();
  const {
    customSections,
    toggleSection,
    reorderSections,
    addCustomSection: appendCustomSection,
    removeCustomSection: deleteCustomSection,
  } = useSortableSections();
  const runDestructiveAction = useDestructiveAction();
  const removeCustomSection = useCallback(
    (sectionId: string) => {
      const target = customSections.find((section) => section.id === sectionId);
      if (!target) return;
      runDestructiveAction(
        t('modules.customSection.confirmDelete', {
          name: target.title?.trim() || t('modules.customSection.untitled'),
        }),
        () => {
          deleteCustomSection(sectionId);
          return true;
        },
      );
    },
    [customSections, deleteCustomSection, runDestructiveAction, t],
  );
  const { prepareImportFromJson, commitPreparedImport } = useImportResume();
  const { exportJson, exportWorkspaceJson, exportMarkdown } = useExportResume();
  const deferredResume = useDeferredValue(resume);
  const deferredActiveSections = useDeferredValue(activeSections);
  const isLargeScreen = useMediaQuery('(min-width: 1024px)');

  const scrollSync = useScrollSync({ activeSections });
  const {
    handleFieldFocus,
    registerPreviewRef,
    registerEditorSectionRef,
    editorScrollContainerRef,
    previewScrollContainerRef,
  } = scrollSync;

  const panelState = useEditorPanels({
    theme,
    setTheme,
    templatePanelOpen,
    setTemplatePanelOpen,
    modulePanelOpen,
    setModulePanelOpen,
  });

  const templatePanel = useEditorTemplatePanel({
    baseTemplates: builtInTemplates,
    templateId,
    customTemplates,
    setTemplateId,
    setCustomTemplates,
    resume,
    resetState,
    setHasResumeChanges,
    defaultTemplateId: DEFAULT_TEMPLATE_ID,
    setLocale,
  });

  const ioActions = useEditorIoActions({
    resetState,
    prepareImportFromJson,
    commitPreparedImport,
    exportJson,
    exportWorkspaceJson,
    exportMarkdown,
    isLargeScreen,
    setMobileView,
  });

  const addCustomSection = useCustomSectionPrompt({ appendCustomSection });

  const modulesPanelController = useModulesPanelController({
    resume,
    onChange: updateResume,
    activeSections,
    customSections,
    onFieldFocus: handleFieldFocus,
    onRemoveCustomSection: removeCustomSection,
    registerSectionRef: registerEditorSectionRef,
  });

  const { showEditor, showPreview } = useMobileSwitcher({
    isLargeScreen,
    mobileView,
    setMobileView,
    editorScrollContainerRef,
    previewScrollContainerRef,
  });

  return {
    t,
    resume,
    deferredResume,
    activeSections,
    deferredActiveSections,
    modulesPanelController,
    addCustomSection,
    appendCustomSection,
    removeCustomSection,
    reorderSections,
    toggleSection,
    templatePanel,
    panelState,
    ioActions,
    showEditor,
    showPreview,
    isLargeScreen,
    setMobileView,
    editorScrollContainerRef,
    previewScrollContainerRef,
    registerPreviewRef,
  };
};

export type UseEditorPageControllerResult = ReturnType<typeof useEditorPageController>;
