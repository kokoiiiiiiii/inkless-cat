import type { ResumeCustomSection } from '@entities/resume';
import { I18nProvider } from '@shared/i18n';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import CustomSectionEditor from './CustomSectionEditor';

afterEach(() => {
  vi.restoreAllMocks();
});

const CustomSectionHarness = ({
  onRemove,
}: {
  onRemove: (sectionId: string) => void;
}) => {
  const [section, setSection] = useState<ResumeCustomSection>({
    id: 'custom-1',
    title: 'Publications',
    mode: 'list',
    items: ['Paper 1'],
    fields: [],
    text: '',
  });

  return (
    <I18nProvider>
      <CustomSectionEditor
        sectionKey="custom:custom-1"
        section={section}
        onTitleChange={(_id, title) => setSection((prev) => ({ ...prev, title }))}
        onModeChange={(_id, mode) => setSection((prev) => ({ ...prev, mode }))}
        onItemsChange={(_id, value) => {
          setSection((prev) => ({
            ...prev,
            items: value
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean),
          }));
          return true;
        }}
        onFieldChange={vi.fn()}
        onFieldAdd={vi.fn()}
        onFieldRemove={vi.fn()}
        onTextChange={vi.fn()}
        onRemove={onRemove}
        notifyFocus={vi.fn()}
      />
    </I18nProvider>
  );
};

describe('CustomSectionEditor', () => {
  it('preserves trailing spaces and newlines while editing list mode', () => {
    render(<CustomSectionHarness onRemove={vi.fn()} />);
    const textarea = screen.getByRole<HTMLTextAreaElement>('textbox', { name: '内容条目' });

    fireEvent.change(textarea, { target: { value: 'Paper 1 \n\nPaper 2\n' } });
    expect(textarea.value).toBe('Paper 1 \n\nPaper 2\n');
  });

  it('delegates deletion directly to onRemove without calling window.confirm', () => {
    const confirmSpy = vi.spyOn(globalThis, 'confirm');
    const onRemove = vi.fn();
    render(<CustomSectionHarness onRemove={onRemove} />);

    fireEvent.click(screen.getByRole('button', { name: '删除模块' }));
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(onRemove).toHaveBeenCalledWith('custom-1');
  });
});
