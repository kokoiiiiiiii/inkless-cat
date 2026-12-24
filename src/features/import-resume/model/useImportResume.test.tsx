import { createEmptyResume, useResumeStore } from '@entities/resume';
import { DEFAULT_TEMPLATE_ID, type ResumeTemplate } from '@entities/template';
import { useUIStore } from '@entities/ui';
import {
  createDefaultWorkspace,
  getPersistenceHealth,
  resetWorkspacePersistence,
  type WorkspaceData,
} from '@entities/workspace';
import { RESUME_STORE_PERSIST_KEY, UI_STORE_PERSIST_KEY } from '@shared/lib/storage';
import { useFeedbackStore } from '@shared/ui/feedback';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useImportResume } from './useImportResume';

const setupStores = () => {
  resetWorkspacePersistence();
  const resume = createEmptyResume();
  resume.personal.fullName = 'Existing resume';
  useResumeStore.getState().replaceState(resume, ['projects'], { history: 'clear' });
  useUIStore.getState().replaceUIState({
    theme: 'light',
    templateId: DEFAULT_TEMPLATE_ID,
    customTemplates: [],
    resetPanels: true,
    mobileView: 'editor',
  });
};

const createWorkspace = (): WorkspaceData => {
  const workspace = createDefaultWorkspace();
  workspace.resume.personal.fullName = 'Imported resume';
  workspace.resume.personal.summary = 'Imported summary';
  workspace.activeSections = [];
  workspace.theme = 'dark';
  workspace.templateId = 'custom-imported';
  const template: ResumeTemplate = {
    id: 'custom-imported',
    name: 'Imported template',
    sample: workspace.resume,
  };
  workspace.customTemplates = [template];
  return workspace;
};

describe('workspace import transaction', () => {
  beforeEach(() => {
    localStorage.clear();
    useFeedbackStore.getState().clearFeedback();
    setupStores();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
    resetWorkspacePersistence();
  });

  it('validates the full workspace before replacing either store and writes at most once per store', () => {
    const { result } = renderHook(() => useImportResume());
    const prepared = result.current.prepareImportFromObject(createWorkspace());

    expect(prepared.ok).toBe(true);
    expect(useResumeStore.getState().resume.personal.fullName).toBe('Existing resume');
    expect(useUIStore.getState().theme).toBe('light');

    const setItemSpy = vi.spyOn(localStorage, 'setItem');
    if (prepared.ok) {
      let outcome: ReturnType<typeof result.current.commitPreparedImport> | undefined;
      act(() => {
        outcome = result.current.commitPreparedImport(prepared.value);
      });
      expect(outcome?.ok).toBe(true);
      if (outcome?.ok) {
        expect(outcome.value.persisted).toBe(true);
      }
    }

    const resumeWrites = setItemSpy.mock.calls.filter(([key]) => key === RESUME_STORE_PERSIST_KEY);
    const uiWrites = setItemSpy.mock.calls.filter(([key]) => key === UI_STORE_PERSIST_KEY);
    expect(resumeWrites).toHaveLength(1);
    expect(uiWrites).toHaveLength(1);

    expect(useResumeStore.getState().resume.personal.fullName).toBe('Imported resume');
    expect(useResumeStore.getState().activeSections).toEqual([]);
    expect(useUIStore.getState().theme).toBe('dark');
    expect(useUIStore.getState().templateId).toBe('custom-imported');
    expect(useUIStore.getState().customTemplates[0]?.name).toBe('Imported template');
  });

  it('restores all in-memory state including generation and revision counters if commit throws', () => {
    const beforeState = useResumeStore.getState();
    const beforeGeneration = beforeState.workspaceGeneration;
    const beforeRevision = beforeState.workspaceRevision;
    const beforeSummaryRevision = beforeState.personalSummaryRevision;

    const { result } = renderHook(() => useImportResume());
    const prepared = result.current.prepareImportFromObject(createWorkspace());
    const replaceUIState = vi
      .spyOn(useUIStore.getState(), 'replaceUIState')
      .mockImplementation(() => {
        throw new Error('simulated commit failure');
      });

    expect(prepared.ok).toBe(true);
    if (prepared.ok) {
      let outcome: ReturnType<typeof result.current.commitPreparedImport> | undefined;
      act(() => {
        outcome = result.current.commitPreparedImport(prepared.value);
      });

      expect(outcome?.ok).toBe(false);
    }

    const afterState = useResumeStore.getState();
    expect(afterState.resume.personal.fullName).toBe('Existing resume');
    expect(afterState.activeSections).toEqual(['projects']);
    expect(afterState.workspaceGeneration).toBe(beforeGeneration);
    expect(afterState.workspaceRevision).toBe(beforeRevision);
    expect(afterState.personalSummaryRevision).toBe(beforeSummaryRevision);
    expect(useUIStore.getState().theme).toBe('light');
    expect(localStorage.getItem(RESUME_STORE_PERSIST_KEY)).toContain('Existing resume');
    expect(localStorage.getItem(RESUME_STORE_PERSIST_KEY)).not.toContain('Imported resume');
    expect(localStorage.getItem(UI_STORE_PERSIST_KEY)).toContain('"theme":"light"');
    replaceUIState.mockRestore();
  });

  it('rolls back both stores and persisted keys when only the UI store write fails', () => {
    const before = {
      resume: localStorage.getItem(RESUME_STORE_PERSIST_KEY),
      ui: localStorage.getItem(UI_STORE_PERSIST_KEY),
    };
    const { result } = renderHook(() => useImportResume());
    const prepared = result.current.prepareImportFromObject(createWorkspace());
    const originalSetItem = localStorage.setItem.bind(localStorage);
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === UI_STORE_PERSIST_KEY && value.includes('custom-imported')) {
        throw new DOMException('simulated UI store quota failure', 'QuotaExceededError');
      }
      return originalSetItem(key, value);
    });

    expect(prepared.ok).toBe(true);
    if (prepared.ok) {
      let outcome: ReturnType<typeof result.current.commitPreparedImport> | undefined;
      act(() => {
        outcome = result.current.commitPreparedImport(prepared.value);
      });
      expect(outcome?.ok).toBe(false);
    }

    expect(useResumeStore.getState().resume.personal.fullName).toBe('Existing resume');
    expect(useResumeStore.getState().activeSections).toEqual(['projects']);
    expect(useUIStore.getState().theme).toBe('light');
    expect(useUIStore.getState().templateId).toBe(DEFAULT_TEMPLATE_ID);
    expect(localStorage.getItem(RESUME_STORE_PERSIST_KEY)).toBe(before.resume);
    expect(localStorage.getItem(UI_STORE_PERSIST_KEY)).toBe(before.ui);
  });

  it('reports persisted: false and emits a warning when localStorage is unavailable', () => {
    const { result } = renderHook(() => useImportResume());
    const prepared = result.current.prepareImportFromObject(createWorkspace());
    vi.stubGlobal('localStorage', null);

    expect(prepared.ok).toBe(true);
    if (prepared.ok) {
      let outcome: ReturnType<typeof result.current.commitPreparedImport> | undefined;
      act(() => {
        outcome = result.current.commitPreparedImport(prepared.value);
      });
      expect(outcome?.ok).toBe(true);
      if (outcome?.ok) {
        expect(outcome.value.persisted).toBe(false);
      }
    }

    expect(useResumeStore.getState().resume.personal.fullName).toBe('Imported resume');
    expect(useFeedbackStore.getState().items.some((item) => item.tone === 'error')).toBe(true);
  });

  it('unblocks and recovers a write-blocked store on valid import, and restores block if recovery write fails', async () => {
    localStorage.setItem(RESUME_STORE_PERSIST_KEY, '{broken-json');
    await useResumeStore.persist?.rehydrate();
    expect(getPersistenceHealth().writesBlocked).toBe(true);

    const { result } = renderHook(() => useImportResume());
    const validWorkspaceJson = JSON.stringify(createWorkspace());

    // First simulate a failing recovery write: corrupt raw value & write block must be restored!
    const originalSetItem = localStorage.setItem.bind(localStorage);
    const setItemSpy = vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === RESUME_STORE_PERSIST_KEY && value.includes('Imported resume')) {
        throw new DOMException('quota exceeded', 'QuotaExceededError');
      }
      return originalSetItem(key, value);
    });

    let failedOutcome: ReturnType<typeof result.current.recoverWithImport> | undefined;
    act(() => {
      failedOutcome = result.current.recoverWithImport(validWorkspaceJson);
    });
    expect(failedOutcome?.ok).toBe(false);
    expect(localStorage.getItem(RESUME_STORE_PERSIST_KEY)).toBe('{broken-json');
    expect(getPersistenceHealth().writesBlocked).toBe(true);

    // Now allow storage writes: valid import unblocks, persists, and clears blocked health!
    setItemSpy.mockRestore();
    let recoveredOutcome: ReturnType<typeof result.current.recoverWithImport> | undefined;
    act(() => {
      recoveredOutcome = result.current.recoverWithImport(validWorkspaceJson);
    });
    expect(recoveredOutcome?.ok).toBe(true);
    if (recoveredOutcome?.ok) {
      expect(recoveredOutcome.value.persisted).toBe(true);
    }
    expect(getPersistenceHealth().writesBlocked).toBe(false);
    expect(getPersistenceHealth().status).toBe('ok');
    expect(localStorage.getItem(RESUME_STORE_PERSIST_KEY)).toContain('Imported resume');
  });

  it('rejects a workspace with any invalid custom template before changing either store', () => {
    const { result } = renderHook(() => useImportResume());
    const workspace = createWorkspace();
    const payload: unknown = {
      ...workspace,
      customTemplates: [
        ...workspace.customTemplates,
        { id: 'broken', name: 'Broken', sample: null },
      ],
    };

    const prepared = result.current.prepareImportFromObject(payload);

    expect(prepared.ok).toBe(false);
    expect(useResumeStore.getState().resume.personal.fullName).toBe('Existing resume');
    expect(useUIStore.getState().theme).toBe('light');
    expect(localStorage.getItem(RESUME_STORE_PERSIST_KEY)).toContain('Existing resume');
  });
});
