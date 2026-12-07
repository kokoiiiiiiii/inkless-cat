import { createEmptyResume } from '@entities/resume';
import { I18nProvider } from '@shared/i18n';
import { MAX_RESUME_TEXT_LENGTH, MAX_SECTION_ITEMS } from '@shared/lib/limits';
import { FeedbackProvider, useFeedbackStore } from '@shared/ui/feedback';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useStandardSectionEditor } from './useStandardSectionEditor';

const wrapper = ({ children }: { children: ReactNode }) => (
  <I18nProvider>
    <FeedbackProvider>{children}</FeedbackProvider>
  </I18nProvider>
);

afterEach(() => {
  act(() => {
    useFeedbackStore.getState().clearFeedback();
  });
});

describe('standard section editor limits', () => {
  it('does not add items beyond the configured section maximum', () => {
    const resume = createEmptyResume();
    resume.experience = Array.from({ length: MAX_SECTION_ITEMS }, (_, index) => ({
      id: `experience-${index}`,
      company: '',
      role: '',
      location: '',
      startDate: '',
      endDate: '',
      highlights: [],
    }));
    const updateDraft = vi.fn();
    const { result } = renderHook(() => useStandardSectionEditor(resume, updateDraft), {
      wrapper,
    });

    act(() => result.current.handleAddSectionItem('experience'));

    expect(updateDraft).not.toHaveBeenCalled();
    expect(useFeedbackStore.getState().items.at(-1)?.message).toContain(String(MAX_SECTION_ITEMS));
  });

  it('returns boolean status from handleArrayListChange and reports formatted limit errors', () => {
    const resume = createEmptyResume();
    resume.projects = [
      {
        id: 'proj-1',
        name: 'App',
        role: '',
        summary: '',
        highlights: [],
        link: '',
      },
    ];
    const updateDraft = vi.fn();
    const { result } = renderHook(() => useStandardSectionEditor(resume, updateDraft), {
      wrapper,
    });

    let accepted: boolean | undefined;
    let rejected: boolean | undefined;
    act(() => {
      accepted = result.current.handleArrayListChange('projects', 0, 'highlights', 'Built v1\n');
      rejected = result.current.handleArrayListChange(
        'projects',
        0,
        'highlights',
        'x'.repeat(MAX_RESUME_TEXT_LENGTH + 1),
      );
    });

    expect(accepted).toBe(true);
    expect(rejected).toBe(false);
    expect(useFeedbackStore.getState().items.at(-1)?.message).toContain(
      String(MAX_RESUME_TEXT_LENGTH),
    );
  });
});
