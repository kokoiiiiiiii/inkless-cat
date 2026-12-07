import { createCustomSection } from '@entities/module';
import { I18nProvider } from '@shared/i18n';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { resolveVariant } from '../../lib/variants';
import { CustomSection } from './CustomSection';

const wrapper = ({ children }: { children: ReactNode }) => <I18nProvider>{children}</I18nProvider>;

describe('CustomSection preview', () => {
  it('shows empty state in fields and text modes instead of falling through to hidden items', () => {
    const section = createCustomSection('Custom Notes', 'fields');
    section.items = ['Old hidden bullet'];
    section.fields = [];
    section.text = '';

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

    expect(screen.getByText('暂无内容')).toBeTruthy();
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

    expect(screen.getByText('暂无内容')).toBeTruthy();
    expect(screen.queryByText('Old hidden bullet')).toBeNull();
  });

  it('renders duplicate list items cleanly without key collisions', () => {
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

    expect(screen.getAllByText('Duplicate')).toHaveLength(2);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });
});
