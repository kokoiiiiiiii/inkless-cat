import { sectionOrder } from '@entities/module';
import { createEmptyResume } from '@entities/resume';
import { I18nProvider } from '@shared/i18n';
import { FeedbackProvider } from '@shared/ui/feedback';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { useModulesPanelController } from './useModulesPanelController';

const wrapper = ({ children }: { children: ReactNode }) => (
  <I18nProvider>
    <FeedbackProvider>{children}</FeedbackProvider>
  </I18nProvider>
);

describe('useModulesPanelController', () => {
  it('keeps an explicit empty activeSections array empty instead of restoring defaults', () => {
    const { result } = renderHook(
      () =>
        useModulesPanelController({
          resume: createEmptyResume(),
          onChange: vi.fn(),
          activeSections: [],
        }),
      { wrapper },
    );

    expect(result.current.resolvedActiveSections).toEqual([]);
  });

  it('falls back to sectionOrder when activeSections is undefined', () => {
    const { result } = renderHook(
      () =>
        useModulesPanelController({
          resume: createEmptyResume(),
          onChange: vi.fn(),
          activeSections: undefined,
        }),
      { wrapper },
    );

    expect(result.current.resolvedActiveSections).toEqual([...sectionOrder]);
  });
});
