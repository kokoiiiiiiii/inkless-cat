import { createCustomSection } from '@entities/module';
import { I18nProvider } from '@shared/i18n';
import { FeedbackProvider } from '@shared/ui/feedback';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import CustomSectionEditor from './CustomSectionEditor';

const wrapper = ({ children }: { children: ReactNode }) => (
  <I18nProvider>
    <FeedbackProvider>{children}</FeedbackProvider>
  </I18nProvider>
);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('CustomSectionEditor', () => {
  it('preserves trailing space and Enter in list mode and delegates delete without an ad-hoc confirm', () => {
    const confirmSpy = vi.fn(() => true);
    vi.stubGlobal('confirm', confirmSpy);
    const section = createCustomSection('Notes', 'list');
    section.items = ['First'];
    const onItemsChange = vi.fn();
    const onRemove = vi.fn();

    render(
      <CustomSectionEditor
        sectionKey={`custom:${section.id}`}
        section={section}
        onTitleChange={vi.fn()}
        onModeChange={vi.fn()}
        onItemsChange={onItemsChange}
        onFieldChange={vi.fn()}
        onFieldAdd={vi.fn()}
        onFieldRemove={vi.fn()}
        onTextChange={vi.fn()}
        onRemove={onRemove}
        notifyFocus={vi.fn()}
      />,
      { wrapper },
    );

    const listInput = screen.getByRole<HTMLTextAreaElement>('textbox', { name: '内容条目' });
    fireEvent.change(listInput, { target: { value: 'First ' } });
    expect(listInput.value).toBe('First ');
    fireEvent.change(listInput, { target: { value: 'First\n' } });
    expect(listInput.value).toBe('First\n');
    expect(onItemsChange).toHaveBeenLastCalledWith(section.id, 'First\n');

    fireEvent.click(screen.getByRole('button', { name: '删除模块' }));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(onRemove).toHaveBeenCalledWith(section.id);
  });
});
