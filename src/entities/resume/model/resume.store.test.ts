import { RESUME_STORE_PERSIST_KEY } from '@shared/lib/storage';
import { unblockPersistenceWrites } from '@shared/lib/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createEmptyResume } from '../lib/factory';
import { normalizeResumeSchema } from '../lib/normalizers';
import type { ActiveSectionKey } from '../selectors';
import { deriveSectionsFromResume } from '../selectors';
import { MAX_RESUME_HISTORY, RESUME_HISTORY_COALESCE_MS, useResumeStore } from './resume.store';

const resetResumeStoreState = () => {
  unblockPersistenceWrites(RESUME_STORE_PERSIST_KEY);
  const baseResume = normalizeResumeSchema(createEmptyResume(), { clone: true });
  useResumeStore.setState({
    resume: baseResume,
    activeSections: deriveSectionsFromResume(baseResume),
    hasResumeChanges: false,
    workspaceGeneration: 0,
    workspaceRevision: 0,
    personalSummaryRevision: 0,
    past: [],
    future: [],
    canUndo: false,
    canRedo: false,
  });
  useResumeStore.persist?.clearStorage();
};

describe('resume store', () => {
  beforeEach(() => {
    resetResumeStoreState();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    unblockPersistenceWrites(RESUME_STORE_PERSIST_KEY);
  });

  it('updates resume draft and marks store as dirty by default', () => {
    const { updateResume } = useResumeStore.getState();
    updateResume((draft) => {
      draft.personal.fullName = 'Test User';
    });
    const state = useResumeStore.getState();
    expect(state.resume.personal.fullName).toBe('Test User');
    expect(state.hasResumeChanges).toBe(true);
  });

  it('keeps all sections disabled when the name is edited', () => {
    useResumeStore.setState({ activeSections: [] });

    useResumeStore.getState().updateResume((draft) => {
      draft.personal.fullName = 'Name with no enabled sections';
    });

    expect(useResumeStore.getState().activeSections).toEqual([]);
  });

  it('keeps all sections disabled when the personal summary is edited', () => {
    useResumeStore.setState({ activeSections: [] });

    useResumeStore.getState().updateResume((draft) => {
      draft.personal.summary = 'A fictional summary';
    });

    expect(useResumeStore.getState().activeSections).toEqual([]);
  });

  it('preserves an explicitly selected section order when resume content changes', () => {
    const selectedOrder: ActiveSectionKey[] = ['projects', 'experience', 'socials'];
    useResumeStore.setState({ activeSections: selectedOrder });

    useResumeStore.getState().updateResume((draft) => {
      draft.personal.summary = 'Updated without changing module order';
    });

    expect(useResumeStore.getState().activeSections).toEqual(selectedOrder);
  });

  it('initializes default modules from the default resume', () => {
    const initialState = useResumeStore.getInitialState();

    expect(initialState.activeSections).toEqual(deriveSectionsFromResume(initialState.resume));
  });

  it('respects markDirty flag when updating resume', () => {
    const { updateResume } = useResumeStore.getState();
    updateResume(
      (draft) => {
        draft.personal.fullName = 'Clean User';
      },
      { markDirty: false },
    );
    const state = useResumeStore.getState();
    expect(state.hasResumeChanges).toBe(false);
  });

  it('tracks resume edits separately from workspace replacements without persisting either marker', () => {
    const initialGeneration = useResumeStore.getState().workspaceGeneration;
    const initialRevision = useResumeStore.getState().workspaceRevision;
    useResumeStore.getState().updateResume((draft) => {
      draft.personal.summary = 'A regular edit';
    });
    expect(useResumeStore.getState().workspaceGeneration).toBe(initialGeneration);
    expect(useResumeStore.getState().workspaceRevision).toBe(initialRevision + 1);

    useResumeStore.getState().updateActiveSections((sections) => sections);
    expect(useResumeStore.getState().workspaceRevision).toBe(initialRevision + 1);

    useResumeStore.getState().updateActiveSections([], { allowEmpty: true });
    expect(useResumeStore.getState().workspaceRevision).toBe(initialRevision + 2);

    const stored = localStorage.getItem(RESUME_STORE_PERSIST_KEY);
    expect(stored).not.toBeNull();
    expect(stored).not.toContain('workspaceGeneration');
    expect(stored).not.toContain('workspaceRevision');
    expect(stored).not.toContain('"past"');
    expect(stored).not.toContain('"future"');

    useResumeStore.getState().replaceState(createEmptyResume());
    expect(useResumeStore.getState().workspaceGeneration).toBe(initialGeneration + 1);
    expect(useResumeStore.getState().workspaceRevision).toBe(initialRevision + 3);

    useResumeStore.getState().resetState(createEmptyResume());
    expect(useResumeStore.getState().workspaceGeneration).toBe(initialGeneration + 2);
    expect(useResumeStore.getState().workspaceRevision).toBe(initialRevision + 4);
  });

  it('sanitizes active sections when updating', () => {
    const { updateActiveSections } = useResumeStore.getState();
    updateActiveSections(['non-existent' as ActiveSectionKey], { allowEmpty: false });
    const state = useResumeStore.getState();
    expect(state.activeSections.length).toBeGreaterThan(0);
  });

  it('persists updates into storage and skips writes for ephemeral setHasResumeChanges', () => {
    const { updateResume, setHasResumeChanges } = useResumeStore.getState();
    updateResume((draft) => {
      draft.personal.fullName = 'Persisted User';
    });
    const stored = localStorage.getItem(RESUME_STORE_PERSIST_KEY);
    expect(stored).not.toBeNull();
    expect(stored ?? '').toContain('Persisted User');
    expect(stored ?? '').not.toContain('hasResumeChanges');

    const setItemSpy = vi.spyOn(localStorage, 'setItem');
    setHasResumeChanges(false);
    setHasResumeChanges(true);
    expect(setItemSpy).not.toHaveBeenCalled();
  });

  it('resets state to a clean baseline and allows undoing the reset', () => {
    const { updateResume, resetState, setHasResumeChanges, undoResume } = useResumeStore.getState();
    updateResume((draft) => {
      draft.personal.fullName = 'Dirty state';
    });
    setHasResumeChanges(true);
    resetState();
    const state = useResumeStore.getState();
    expect(state.hasResumeChanges).toBe(false);
    expect(state.activeSections).toEqual(deriveSectionsFromResume(state.resume));
    expect(state.canUndo).toBe(true);

    expect(undoResume()).toBe(true);
    expect(useResumeStore.getState().resume.personal.fullName).toBe('Dirty state');
  });

  it('supports bounded undo/redo with rapid-typing coalescing and never persists history', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));

    const store = useResumeStore.getState();
    expect(store.canUndo).toBe(false);
    expect(store.canRedo).toBe(false);

    // Rapid typing within coalesce window collapses into 1 undo step
    store.updateResume((draft) => {
      draft.personal.fullName = 'A';
    });
    vi.advanceTimersByTime(100);
    store.updateResume((draft) => {
      draft.personal.fullName = 'Al';
    });
    vi.advanceTimersByTime(100);
    store.updateResume((draft) => {
      draft.personal.fullName = 'Alice';
    });
    expect(useResumeStore.getState().past).toHaveLength(1);
    expect(useResumeStore.getState().canUndo).toBe(true);

    // Pausing longer than coalesce window starts a new undo entry
    vi.advanceTimersByTime(RESUME_HISTORY_COALESCE_MS + 50);
    store.updateResume((draft) => {
      draft.personal.title = 'Staff Engineer';
    });
    expect(useResumeStore.getState().past).toHaveLength(2);

    // Undo twice, then redo twice
    expect(useResumeStore.getState().undoResume()).toBe(true);
    expect(useResumeStore.getState().resume.personal.title).toBe('');
    expect(useResumeStore.getState().resume.personal.fullName).toBe('Alice');
    expect(useResumeStore.getState().canRedo).toBe(true);

    expect(useResumeStore.getState().undoResume()).toBe(true);
    expect(useResumeStore.getState().resume.personal.fullName).toBe('');
    expect(useResumeStore.getState().canUndo).toBe(false);
    expect(useResumeStore.getState().undoResume()).toBe(false);

    expect(useResumeStore.getState().redoResume()).toBe(true);
    expect(useResumeStore.getState().resume.personal.fullName).toBe('Alice');

    // Editing after undo clears the redo stack
    vi.advanceTimersByTime(RESUME_HISTORY_COALESCE_MS + 50);
    useResumeStore.getState().updateResume((draft) => {
      draft.personal.title = 'Principal Engineer';
    });
    expect(useResumeStore.getState().canRedo).toBe(false);
    expect(useResumeStore.getState().future).toHaveLength(0);

    // Verify bounded history cap
    for (let i = 0; i < MAX_RESUME_HISTORY + 15; i += 1) {
      vi.advanceTimersByTime(RESUME_HISTORY_COALESCE_MS + 10);
      useResumeStore.getState().updateResume((draft) => {
        draft.personal.fullName = `User ${i}`;
      });
    }
    expect(useResumeStore.getState().past).toHaveLength(MAX_RESUME_HISTORY);

    // clearHistory resets stacks without writing to localStorage
    const setItemSpy = vi.spyOn(localStorage, 'setItem');
    useResumeStore.getState().clearHistory();
    expect(useResumeStore.getState().canUndo).toBe(false);
    expect(useResumeStore.getState().canRedo).toBe(false);
    expect(setItemSpy).not.toHaveBeenCalled();

    const stored = localStorage.getItem(RESUME_STORE_PERSIST_KEY) ?? '';
    expect(stored).not.toContain('canUndo');
    expect(stored).not.toContain('past');
  });

  it('preserves invalid same-version data instead of overwriting it with defaults', async () => {
    const raw = JSON.stringify({
      state: { resume: { personal: 'invalid' }, activeSections: [] },
      version: 1,
    });
    localStorage.setItem(RESUME_STORE_PERSIST_KEY, raw);

    await useResumeStore.persist?.rehydrate();
    useResumeStore.getState().updateResume((draft) => {
      draft.personal.fullName = 'In memory only';
    });

    expect(localStorage.getItem(RESUME_STORE_PERSIST_KEY)).toBe(raw);
  });

  it('blocks writes and preserves future-version and malformed envelopes without overwriting', async () => {
    const futureRaw = JSON.stringify({
      state: { resume: createEmptyResume(), activeSections: [], futureField: 'keep-me' },
      version: 2,
    });
    localStorage.setItem(RESUME_STORE_PERSIST_KEY, futureRaw);

    await useResumeStore.persist?.rehydrate();
    useResumeStore.getState().updateResume((draft) => {
      draft.personal.fullName = 'Should not downgrade future version';
    });
    expect(localStorage.getItem(RESUME_STORE_PERSIST_KEY)).toBe(futureRaw);

    unblockPersistenceWrites(RESUME_STORE_PERSIST_KEY);
    const malformedRaw = '{}';
    localStorage.setItem(RESUME_STORE_PERSIST_KEY, malformedRaw);

    await useResumeStore.persist?.rehydrate();
    useResumeStore.getState().updateResume((draft) => {
      draft.personal.fullName = 'Should not overwrite malformed envelope';
    });
    expect(localStorage.getItem(RESUME_STORE_PERSIST_KEY)).toBe(malformedRaw);
  });
});
