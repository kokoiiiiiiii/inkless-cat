import {
  extractCustomSectionId,
  getCustomSectionKey,
  isCustomSectionKey,
  sectionOrder,
} from '@entities/module';
import {
  type ActiveSectionKey,
  type ResumeCustomSectionMode,
  useResumeStore,
} from '@entities/resume';
import { useI18n } from '@shared/i18n';
import {
  type SyntheticEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import type { UseEditorPageControllerResult } from '../useEditorPageController';
import {
  createStudioFieldContext,
  type StudioFieldContextData,
  type StudioFieldIdentity,
  type StudioModuleKey,
  type StudioSelectionRange,
} from './fieldContext';

export type { StudioModuleKey } from './fieldContext';

export type StudioFieldContext = StudioFieldContextData & { fieldLabel: string };

type PreviewReturnSnapshot = {
  fieldIdentity: StudioFieldIdentity | null;
  selectionRange: StudioSelectionRange | null;
  scrollTop: number;
  scrollLeft: number;
  workspaceGeneration: number;
};

const readSelectionRange = (target: EventTarget | null): StudioSelectionRange | null => {
  if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return null;

  try {
    const { selectionStart, selectionEnd, selectionDirection } = target;
    if (selectionStart === null || selectionEnd === null) return null;
    return {
      start: selectionStart,
      end: selectionEnd,
      direction: selectionDirection ?? 'none',
    };
  } catch {
    return null;
  }
};

const isSelectionField = (
  element: HTMLElement,
): element is HTMLInputElement | HTMLTextAreaElement =>
  element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement;

const KNOWN_RESUME_LABEL_FIELDS = new Set([
  'label',
  'url',
  'company',
  'role',
  'location',
  'startDate',
  'endDate',
  'school',
  'degree',
  'details',
  'name',
  'summary',
  'link',
  'title',
  'items',
  'issuer',
  'year',
  'level',
  'text',
  'value',
  'mode',
  'photo',
]);

const getModuleKey = (sectionKey: string): StudioModuleKey | null => {
  if (sectionKey === 'summary') return 'personal';
  if (
    sectionKey === 'personal' ||
    sectionOrder.includes(sectionKey as (typeof sectionOrder)[number])
  ) {
    return sectionKey as StudioModuleKey;
  }
  if (sectionKey.startsWith('custom:')) return sectionKey as ActiveSectionKey;
  return null;
};

export const usePCStudioController = (editor: UseEditorPageControllerResult) => {
  const { t } = useI18n();
  const [activeModule, setActiveModule] = useState<StudioModuleKey>('personal');
  const [focusedField, setFocusedField] = useState<StudioFieldIdentity | null>(null);
  const [aiOpen, setAIopen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [previewFocus, setPreviewFocus] = useState(false);
  const [compactMode, setCompactMode] = useState<'edit' | 'preview'>('edit');
  const [selectionRange, setSelectionRange] = useState<StudioSelectionRange | null>(null);
  const sourceRevision = useResumeStore((state) => state.workspaceRevision);
  const workspaceGeneration = useResumeStore((state) => state.workspaceGeneration);
  const selectionRangeRef = useRef<StudioSelectionRange | null>(null);
  const focusedFieldRef = useRef<StudioFieldIdentity | null>(null);
  const previewReturnSnapshotRef = useRef<PreviewReturnSnapshot | null>(null);
  const pendingFocusRestoreRef = useRef(false);

  const updateSelectionRange = useCallback((next: StudioSelectionRange | null) => {
    selectionRangeRef.current = next;
    setSelectionRange(next);
  }, []);

  const moduleTitle = useCallback(
    (key: StudioModuleKey) => {
      if (key === 'personal') return t('modules.personal.title');
      if (key.startsWith('custom:')) {
        const id = key.slice('custom:'.length);
        return (
          editor.resume.customSections?.find((item) => item.id === id)?.title ||
          t('modules.customSection.defaultTitle')
        );
      }
      return t(`modules.sections.${key}`);
    },
    [editor.resume.customSections, t],
  );

  const fieldLabelFor = useCallback(
    (sectionKey: string, fieldId: string) => {
      if (fieldId === 'personal.summary') return t('modules.personal.fields.summary.label');
      if (fieldId === 'personal.title') return t('editor.pcStudio.targetRole');
      if (fieldId === 'personal.fullName') return t('modules.personal.fields.fullName.label');
      if (fieldId === 'personal.email') return t('modules.personal.fields.email.label');
      if (fieldId === 'personal.phone') return t('modules.personal.fields.phone.label');
      if (fieldId === 'personal.location') return t('modules.personal.fields.location.label');
      if (fieldId === 'personal.photo') return t('editor.pcStudio.photoSettings');
      if (fieldId.startsWith('personal.extras.')) {
        return fieldId.endsWith('.label')
          ? t('modules.personal.extras.label.label')
          : t('modules.personal.extras.value.label');
      }
      if (fieldId.startsWith('customSections.')) {
        if (fieldId.endsWith('.title')) return t('modules.customSection.nameLabel');
        if (fieldId.endsWith('.mode')) return t('modules.customSection.modeLabel');
        if (fieldId.endsWith('.items')) return t('modules.customSection.listLabel');
        if (fieldId.endsWith('.text')) return t('modules.customSection.textLabel');
        if (fieldId.includes('.fields.') && fieldId.endsWith('.label')) {
          return t('modules.customSection.fieldNameLabel');
        }
        if (fieldId.includes('.fields.') && fieldId.endsWith('.value')) {
          return t('modules.customSection.fieldValueLabel');
        }
      }

      const fieldName = fieldId.split('.').at(-1) ?? fieldId;
      if (fieldName === 'highlights') {
        return sectionKey === 'projects'
          ? t('editor.pcStudio.projectHighlights')
          : t('editor.pcStudio.experienceHighlights');
      }
      if (sectionKey === 'projects' && fieldName === 'summary') {
        return t('editor.pcStudio.projectSummary');
      }
      if (!KNOWN_RESUME_LABEL_FIELDS.has(fieldName)) {
        return fieldName;
      }
      const labelKey = `modules.resume.labels.${fieldName}`;
      const resolvedLabel = t(labelKey);
      return resolvedLabel === labelKey ? fieldName : resolvedLabel;
    },
    [t],
  );

  const fieldContext = useMemo<StudioFieldContext | null>(() => {
    if (!focusedField) return null;
    const context = createStudioFieldContext(editor.resume, focusedField, {
      sourceRevision,
      workspaceGeneration,
      selectionRange,
    });
    return {
      ...context,
      fieldLabel: fieldLabelFor(context.sectionKey, context.fieldId),
    };
  }, [
    editor.resume,
    fieldLabelFor,
    focusedField,
    selectionRange,
    sourceRevision,
    workspaceGeneration,
  ]);

  const modules = useMemo(() => {
    const standardMap = new Map<
      ActiveSectionKey,
      { key: StudioModuleKey; label: string; count: number }
    >(
      sectionOrder.map((key) => [
        key,
        {
          key,
          label: moduleTitle(key),
          count: Array.isArray(editor.resume[key]) ? editor.resume[key].length : 0,
        },
      ]),
    );
    const customList = (editor.resume.customSections ?? []).map((section) => {
      const key: StudioModuleKey = getCustomSectionKey(section.id);
      return {
        key,
        label: section.title || t('modules.customSection.defaultTitle'),
        count:
          section.mode === 'fields'
            ? (section.fields?.length ?? 0)
            : section.mode === 'list'
              ? (section.items?.length ?? 0)
              : Number(Boolean(section.text)),
      };
    });
    const customMap = new Map(customList.map((entry) => [entry.key as ActiveSectionKey, entry]));
    const byKey = new Map<ActiveSectionKey, { key: StudioModuleKey; label: string; count: number }>([
      ...standardMap.entries(),
      ...customMap.entries(),
    ]);

    const orderedActive: Array<{ key: StudioModuleKey; label: string; count: number }> = [];
    const seen = new Set<StudioModuleKey>(['personal']);
    const activeList = Array.isArray(editor.activeSections) ? editor.activeSections : [];
    for (const activeKey of activeList) {
      const entry = byKey.get(activeKey);
      if (entry && !seen.has(entry.key)) {
        seen.add(entry.key);
        orderedActive.push(entry);
      }
    }

    const inactiveStandard = sectionOrder
      .filter((key) => !seen.has(key))
      .map((key) => standardMap.get(key)!)
      .filter(Boolean);
    const inactiveCustom = customList.filter((entry) => !seen.has(entry.key));

    return [
      { key: 'personal' as const, label: moduleTitle('personal'), count: 0 },
      ...orderedActive,
      ...inactiveStandard,
      ...inactiveCustom,
    ];
  }, [editor.activeSections, editor.resume, moduleTitle, t]);

  const { activeSections: currentActiveSections, reorderSections } = editor;

  const moveSection = useCallback(
    (key: ActiveSectionKey, direction: 'up' | 'down') => {
      if (!Array.isArray(currentActiveSections)) return;
      const index = currentActiveSections.indexOf(key);
      if (index === -1) return;
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= currentActiveSections.length) return;
      const nextOrder = [...currentActiveSections];
      const [moved] = nextOrder.splice(index, 1);
      if (!moved) return;
      nextOrder.splice(targetIndex, 0, moved);
      reorderSections(nextOrder);
    },
    [currentActiveSections, reorderSections],
  );

  const handleFieldFocus = useCallback(
    (sectionKey: string, itemKey: string, fieldPath?: string) => {
      editor.modulesPanelController.notifyFocus(sectionKey, itemKey, fieldPath);
      const moduleKey = getModuleKey(sectionKey);
      if (!moduleKey) return;

      const nextField: StudioFieldIdentity = {
        moduleKey,
        sectionKey,
        fieldId:
          fieldPath ?? (sectionKey === 'summary' ? 'personal.summary' : sectionKey + '.' + itemKey),
        itemKey: sectionKey === 'summary' ? 'personal' : itemKey,
      };
      focusedFieldRef.current = nextField;
      setActiveModule(moduleKey);
      setFocusedField(nextField);
      const range = readSelectionRange(document.activeElement);
      updateSelectionRange(range);
    },
    [editor.modulesPanelController, updateSelectionRange],
  );

  const captureEditorSelection = useCallback(
    (event: SyntheticEvent<HTMLElement>) => {
      const range = readSelectionRange(event.target);
      if (range) updateSelectionRange(range);
    },
    [updateSelectionRange],
  );

  const restoreEditorFocus = useCallback(() => {
    const scrollContainer = editor.editorScrollContainerRef.current;
    const snapshot = previewReturnSnapshotRef.current;
    previewReturnSnapshotRef.current = null;
    if (!scrollContainer || !snapshot || snapshot.workspaceGeneration !== workspaceGeneration) {
      return;
    }

    const restoreScrollPosition = () => {
      scrollContainer.scrollTop = snapshot.scrollTop;
      scrollContainer.scrollLeft = snapshot.scrollLeft;
    };

    restoreScrollPosition();

    const fieldIdentity = snapshot.fieldIdentity;
    if (!fieldIdentity || activeModule !== fieldIdentity.moduleKey) return;
    const field = [...scrollContainer.querySelectorAll<HTMLElement>('[data-studio-field-id]')].find(
      (candidate) => {
        const candidateModule = candidate.closest<HTMLElement>('[data-module]')?.dataset.module;
        return (
          candidate.dataset.studioFieldId === fieldIdentity.fieldId &&
          (!candidateModule || candidateModule === fieldIdentity.moduleKey)
        );
      },
    );
    if (!field) return;

    field.focus({ preventScroll: true });
    // Focusing the remounted field can synchronously run handleFieldFocus and
    // replace selectionRangeRef with the new DOM field's default caret. Restore
    // from the immutable preview snapshot captured before the editor was hidden.
    const range = snapshot.selectionRange;
    if (range && isSelectionField(field)) {
      updateSelectionRange(range);
      try {
        field.setSelectionRange(range.start, range.end, range.direction);
      } catch {
        // Some input types do not support text selection.
      }
    }
    restoreScrollPosition();
  }, [activeModule, editor.editorScrollContainerRef, updateSelectionRange, workspaceGeneration]);

  useLayoutEffect(() => {
    if (previewFocus || compactMode === 'preview' || !pendingFocusRestoreRef.current) return;
    pendingFocusRestoreRef.current = false;
    restoreEditorFocus();
  }, [previewFocus, compactMode, focusedField, restoreEditorFocus]);

  const captureEditorReturnState = useCallback(() => {
    const activeRange = readSelectionRange(document.activeElement);
    if (activeRange) updateSelectionRange(activeRange);
    const scrollContainer = editor.editorScrollContainerRef.current;
    if (!scrollContainer) return;
    previewReturnSnapshotRef.current = {
      fieldIdentity: focusedFieldRef.current ? { ...focusedFieldRef.current } : null,
      selectionRange: activeRange ?? selectionRangeRef.current,
      scrollTop: scrollContainer.scrollTop,
      scrollLeft: scrollContainer.scrollLeft,
      workspaceGeneration,
    };
    pendingFocusRestoreRef.current = true;
  }, [editor.editorScrollContainerRef, updateSelectionRange, workspaceGeneration]);

  const enterPreviewFocus = useCallback(() => {
    if (previewFocus) return;
    captureEditorReturnState();
    setAIopen(false);
    setCompactMode('preview');
    setPreviewFocus(true);
  }, [captureEditorReturnState, previewFocus]);

  const enterCompactPreview = useCallback(() => {
    captureEditorReturnState();
    setCompactMode('preview');
  }, [captureEditorReturnState]);

  const exitPreviewFocus = useCallback(() => {
    if (!previewFocus) return;
    setCompactMode('edit');
    setPreviewFocus(false);
  }, [previewFocus]);

  useEffect(() => {
    if (!previewFocus) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || event.keyCode === 229) {
        return;
      }
      event.preventDefault();
      exitPreviewFocus();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [exitPreviewFocus, previewFocus]);

  const modulesController = useMemo(
    () => ({ ...editor.modulesPanelController, notifyFocus: handleFieldFocus }),
    [editor.modulesPanelController, handleFieldFocus],
  );

  const selectModule = useCallback(
    (key: StudioModuleKey) => {
      pendingFocusRestoreRef.current = false;
      previewReturnSnapshotRef.current = null;
      focusedFieldRef.current = null;
      setActiveModule(key);
      setFocusedField(null);
      updateSelectionRange(null);
      setCompactMode('edit');
      setPreviewFocus(false);
    },
    [updateSelectionRange],
  );

  const { appendCustomSection } = editor;

  const createCustomModule = useCallback(
    (title?: string, mode?: ResumeCustomSectionMode) => {
      const newKey = appendCustomSection(title, mode);
      if (newKey) {
        selectModule(newKey);
      }
      return newKey;
    },
    [appendCustomSection, selectModule],
  );

  useEffect(() => {
    if (!isCustomSectionKey(activeModule)) return;
    const customId = extractCustomSectionId(activeModule);
    const exists = (editor.resume.customSections ?? []).some((item) => item.id === customId);
    if (!exists) {
      selectModule('personal');
    }
  }, [activeModule, editor.resume.customSections, selectModule]);

  const openAI = useCallback(() => {
    if (previewFocus || compactMode === 'preview') pendingFocusRestoreRef.current = true;
    setPreviewFocus(false);
    setCompactMode('edit');
    setAIopen(true);
  }, [compactMode, previewFocus]);

  const closeAI = useCallback((returnToPreview = false) => {
    setAIopen(false);
    if (returnToPreview) setCompactMode('preview');
  }, []);

  return {
    ...editor,
    activeModule,
    fieldContext,
    modules,
    moduleTitle,
    modulesController,
    selectModule,
    moveSection,
    createCustomModule,
    removeCustomSection: editor.removeCustomSection,
    captureEditorSelection,
    aiOpen,
    openAI,
    closeAI,
    templateOpen,
    setTemplateOpen,
    previewFocus,
    enterPreviewFocus,
    exitPreviewFocus,
    enterCompactPreview,
    selectionRange,
    compactMode,
    setCompactMode,
  };
};
