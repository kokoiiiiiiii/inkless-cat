import { createEmptyResume, useResumeStore } from '@entities/resume';
import { I18nProvider } from '@shared/i18n';
import { FeedbackProvider, useFeedbackStore } from '@shared/ui/feedback';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useEditorPageController } from './useEditorPageController';

const wrapper = ({ children }: { children: ReactNode }) => (
  <I18nProvider>
    <FeedbackProvider>{children}</FeedbackProvider>
  </I18nProvider>
);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.removeItem('inkless-cat/pending-destructive-undo');
  act(() => {
    useFeedbackStore.getState().clearFeedback();
    useResumeStore.setState({
      resume: createEmptyResume(),
      activeSections: [],
      hasResumeChanges: false,
    });
  });
});

describe('useEditorPageController custom section deletion', () => {
  it('confirms once and offers 12-second undo when deleting a custom section', () => {
    const seeded = createEmptyResume();
    seeded.customSections = [
      {
        id: 'cert-1',
        title: 'Certifications',
        mode: 'list',
        items: ['AWS SAA'],
        fields: [],
        text: '',
      },
    ];
    act(() => {
      useResumeStore.getState().replaceState(seeded, ['custom:cert-1']);
    });

    const confirmSpy = vi.fn(() => true);
    vi.stubGlobal('confirm', confirmSpy);
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: true,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
    const { result } = renderHook(() => useEditorPageController(), { wrapper });

    act(() => {
      result.current.removeCustomSection('cert-1');
    });

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(useResumeStore.getState().resume.customSections).toHaveLength(0);

    const undoAction = useFeedbackStore.getState().items.find((item) => item.action)?.action;
    expect(undoAction).toBeDefined();

    act(() => {
      undoAction?.onClick();
    });

    expect(useResumeStore.getState().resume.customSections).toHaveLength(1);
    expect(useResumeStore.getState().resume.customSections[0]?.title).toBe('Certifications');
  });
});
