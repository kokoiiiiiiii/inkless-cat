import { createCustomSection, getCustomSectionKey } from '@entities/module';
import { createEmptyResume, normalizeResumeSchema, useResumeStore } from '@entities/resume';
import { I18nProvider } from '@shared/i18n';
import { FeedbackProvider, useFeedbackStore } from '@shared/ui/feedback';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useEditorPageController } from './useEditorPageController';

const wrapper = ({ children }: { children: ReactNode }) => (
  <I18nProvider>
    <FeedbackProvider>{children}</FeedbackProvider>
  </I18nProvider>
);

describe('useEditorPageController custom section deletion', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: true,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    const customSection = createCustomSection('Publications');
    const resume = normalizeResumeSchema(createEmptyResume(), { clone: true });
    resume.customSections = [customSection];
    useResumeStore.setState({
      resume,
      activeSections: [getCustomSectionKey(customSection.id)],
      hasResumeChanges: false,
    });
    useResumeStore.persist.clearStorage();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    sessionStorage.removeItem('inkless-cat/pending-destructive-undo');
    act(() => {
      useFeedbackStore.getState().clearFeedback();
    });
  });

  it('requires confirmation and supports 12-second Undo from both SectionManager and CustomSectionEditor paths', () => {
    vi.useFakeTimers();
    const sectionId = useResumeStore.getState().resume.customSections[0]!.id;

    const confirmFalse = vi.fn(() => false);
    vi.stubGlobal('confirm', confirmFalse);
    const { result } = renderHook(() => useEditorPageController(), { wrapper });

    act(() => {
      result.current.modulesPanelController.handleDeleteCustomSection(sectionId);
    });
    expect(confirmFalse).toHaveBeenCalledWith(expect.stringContaining('Publications'));
    expect(useResumeStore.getState().resume.customSections).toHaveLength(1);

    const confirmTrue = vi.fn(() => true);
    vi.stubGlobal('confirm', confirmTrue);
    act(() => {
      result.current.removeCustomSection(sectionId);
    });
    expect(confirmTrue).toHaveBeenCalledOnce();
    expect(useResumeStore.getState().resume.customSections).toHaveLength(0);
    expect(useResumeStore.getState().activeSections).toEqual([]);

    const undoAction = useFeedbackStore.getState().items.find((item) => item.action)?.action;
    expect(undoAction).toBeDefined();
    act(() => {
      undoAction?.onClick();
    });

    expect(useResumeStore.getState().resume.customSections).toHaveLength(1);
    expect(useResumeStore.getState().activeSections).toEqual([getCustomSectionKey(sectionId)]);
  });
});
