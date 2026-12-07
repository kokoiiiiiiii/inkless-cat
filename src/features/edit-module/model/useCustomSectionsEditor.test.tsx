import { createCustomSection } from '@entities/module';
import { createEmptyResume } from '@entities/resume';
import { I18nProvider } from '@shared/i18n';
import { MAX_SECTION_ITEMS } from '@shared/lib/limits';
import { FeedbackProvider, useFeedbackStore } from '@shared/ui/feedback';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useCustomSectionsEditor } from './useCustomSectionsEditor';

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

describe('custom section editor limits', () => {
  it('does not add fields beyond the configured per-section maximum', () => {
    const resume = createEmptyResume();
    const section = createCustomSection('Details', 'fields');
    section.fields = Array.from({ length: MAX_SECTION_ITEMS }, (_, index) => ({
      id: `field-${index}`,
      label: `Field ${index}`,
      value: '',
    }));
    resume.customSections = [section];
    const updateDraft = vi.fn();
    const { result } = renderHook(() => useCustomSectionsEditor(resume, updateDraft), { wrapper });

    act(() => result.current.handleCustomFieldAdd(section.id));

    expect(updateDraft).not.toHaveBeenCalled();
    expect(useFeedbackStore.getState().items.at(-1)?.message).toContain(String(MAX_SECTION_ITEMS));
  });

  it('returns boolean status from handleCustomItemsChange when within or over limit', () => {
    const resume = createEmptyResume();
    const section = createCustomSection('Notes', 'list');
    resume.customSections = [section];
    const updateDraft = vi.fn();
    const { result } = renderHook(() => useCustomSectionsEditor(resume, updateDraft), { wrapper });

    const overLimitLines = Array.from(
      { length: MAX_SECTION_ITEMS + 1 },
      (_, index) => `Item ${index}`,
    ).join('\n');

    let accepted: boolean | undefined;
    let rejected: boolean | undefined;
    act(() => {
      accepted = result.current.handleCustomItemsChange(section.id, 'Item 1\n');
      rejected = result.current.handleCustomItemsChange(section.id, overLimitLines);
    });

    expect(accepted).toBe(true);
    expect(rejected).toBe(false);
    expect(useFeedbackStore.getState().items.at(-1)?.message).toContain(String(MAX_SECTION_ITEMS));
  });
});
