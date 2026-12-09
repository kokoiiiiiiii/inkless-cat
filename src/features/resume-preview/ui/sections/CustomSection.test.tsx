import { createCustomSection } from '@entities/module';
import { I18nProvider } from '@shared/i18n';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { resolveVariant } from '../../lib/variants';
import { CustomSection } from './CustomSection';

const wrapper = ({ children }: { children: ReactNode }) => <I18nProvider>{children}</I18nProvider>;

describe('CustomSection preview', () => {
  afterEach(() => {
    cleanup();
  });

  it('shows print-hidden empty state in fields and text modes instead of falling through to hidden items', () => {
    const section = createCustomSection('Custom Notes', 'fields');
    section.items = ['Old hidden bullet'];
    section.fields = [];
    section.text = '';

    const variant = resolveVariant('modern');
    const { container, rerender } = render(
      <CustomSection
        sectionKey={`custom:${section.id}`}
        section={section}
        variant={variant}
        themeStyles={{}}
        setSectionRef={() => vi.fn()}
      />,
      { wrapper },
    );

    const emptyCopyFields = screen.getByText('暂无内容');
    expect(emptyCopyFields.className).toContain('print:hidden');
    expect(container.querySelector('section')?.className).toContain('print:hidden');
    expect(screen.queryByText('Old hidden bullet')).toBeNull();

    rerender(
      <CustomSection
        sectionKey={`custom:${section.id}`}
        section={{ ...section, mode: 'text', text: '   ' }}
        variant={variant}
        themeStyles={{}}
        setSectionRef={() => vi.fn()}
      />,
    );

    const emptyCopyText = screen.getByText('暂无内容');
    expect(emptyCopyText.className).toContain('print:hidden');
    expect(container.querySelector('section')?.className).toContain('print:hidden');
    expect(screen.queryByText('Old hidden bullet')).toBeNull();
  });

  it('hides field value placeholder in print and preserves pre-wrap in text mode', () => {
    const section = createCustomSection('Details', 'fields');
    section.fields = [{ id: 'f-1', label: 'Role', value: '' }];

    const variant = resolveVariant('modern');
    const { rerender } = render(
      <CustomSection
        sectionKey={`custom:${section.id}`}
        section={section}
        variant={variant}
        themeStyles={{}}
        setSectionRef={() => vi.fn()}
      />,
      { wrapper },
    );

    const valuePlaceholder = screen.getByText('例如：负责团队管理与项目规划');
    expect(valuePlaceholder.className).toContain('print:hidden');

    rerender(
      <CustomSection
        sectionKey={`custom:${section.id}`}
        section={{ ...section, mode: 'text', text: 'First paragraph\nSecond line' }}
        variant={variant}
        themeStyles={{}}
        setSectionRef={() => vi.fn()}
      />,
    );

    const paragraph = screen.getByText(/First paragraph/);
    expect(paragraph.className).toContain('whitespace-pre-wrap');
    expect(paragraph.className).toContain('break-words');
  });

  it('renders duplicate list items cleanly without key collisions and with overflow wrapping', () => {
    const section = createCustomSection('Highlights', 'list');
    section.items = ['Duplicate', 'Duplicate'];
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <CustomSection
        sectionKey={`custom:${section.id}`}
        section={section}
        variant={resolveVariant('modern')}
        themeStyles={{}}
        setSectionRef={() => vi.fn()}
      />,
      { wrapper },
    );

    const renderedItems = screen.getAllByText('Duplicate');
    expect(renderedItems).toHaveLength(2);
    for (const item of renderedItems) {
      expect(item.className).toContain('min-w-0');
      expect(item.className).toContain('break-words');
    }
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });
});
