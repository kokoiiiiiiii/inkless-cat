import { createEmptyResume, useResumeStore } from '@entities/resume';
import { useUIStore } from '@entities/ui';
import { resetWorkspacePersistence } from '@entities/workspace';
import { RESUME_STORE_PERSIST_KEY, UI_STORE_PERSIST_KEY } from '@shared/lib/storage';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useLocalSaveDetails, useLocalSaveStatus } from './useLocalSaveStatus';

describe('useLocalSaveStatus', () => {
  beforeEach(() => {
    localStorage.clear();
    resetWorkspacePersistence();
    useResumeStore.setState({
      resume: createEmptyResume(),
      activeSections: ['experience'],
      hasResumeChanges: false,
      workspaceGeneration: 0,
      workspaceRevision: 0,
      personalSummaryRevision: 0,
      past: [],
      future: [],
      canUndo: false,
      canRedo: false,
    });
    useUIStore.setState({
      theme: 'light',
      templateId: 'modern-blue',
      customTemplates: [],
      templatePanelOpen: false,
      modulePanelOpen: false,
      mobileView: 'editor',
      uiRevision: 0,
    });
    useResumeStore.persist?.clearStorage();
    useUIStore.persist?.clearStorage();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
    resetWorkspacePersistence();
  });

  it('starts ready on clean storage and transitions to saved on edit without parsing localStorage', () => {
    const getItemSpy = vi.spyOn(Storage.prototype, 'getItem');
    const parseSpy = vi.spyOn(JSON, 'parse');

    const { result } = renderHook(() => useLocalSaveStatus());
    expect(result.current).toBe('ready');

    getItemSpy.mockClear();
    parseSpy.mockClear();

    act(() => {
      useResumeStore.getState().updateResume((draft) => {
        draft.personal.fullName = 'Fast Save Candidate';
      });
    });

    expect(result.current).toBe('saved');
    // O(1) health subscription: zero JSON.parse calls during edits!
    expect(parseSpy).not.toHaveBeenCalled();
  });

  it('transitions to error (and never gets stuck on checking) when rehydration fails on corrupt data', async () => {
    localStorage.setItem(RESUME_STORE_PERSIST_KEY, '{corrupt-json');

    await act(async () => {
      await useResumeStore.persist?.rehydrate();
    });

    const { result } = renderHook(() => useLocalSaveDetails());
    expect(result.current.status).toBe('error');
    expect(result.current.detailedStatus).toBe('blocked');
    expect(result.current.isBlocked).toBe(true);
    expect(result.current.health.hydration).toBe('error');
  });

  it('reports error immediately on QuotaExceededError for either resume or UI store', () => {
    const { result } = renderHook(() => useLocalSaveDetails());
    expect(result.current.status).toBe('ready');

    const originalSetItem = localStorage.setItem.bind(localStorage);
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === UI_STORE_PERSIST_KEY) {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }
      return originalSetItem(key, value);
    });

    act(() => {
      useUIStore.getState().setTheme('dark');
    });

    expect(result.current.status).toBe('error');
    expect(result.current.detailedStatus).toBe('error');
    expect(result.current.health.lastErrorKind).toBe('quota');
  });

  it('reports error when localStorage becomes unavailable during edits', () => {
    const { result } = renderHook(() => useLocalSaveDetails());
    expect(result.current.status).toBe('ready');

    vi.stubGlobal('localStorage', null);

    act(() => {
      useResumeStore.getState().updateResume((draft) => {
        draft.personal.fullName = 'Unavailable Storage User';
      });
    });

    expect(result.current.status).toBe('error');
    expect(result.current.health.status).toBe('unavailable');
    expect(result.current.health.lastErrorKind).toBe('unavailable');
  });
});
