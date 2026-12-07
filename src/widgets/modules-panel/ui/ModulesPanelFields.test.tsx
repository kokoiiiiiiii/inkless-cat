import type { ResumePersonal } from '@entities/resume';
import { AIProviderProvider, useAIProviderClient } from '@features/ai-provider-settings';
import { AIResumeEnhancementProvider } from '@features/ai-resume-enhancement';
import { I18nProvider } from '@shared/i18n';
import { FeedbackProvider } from '@shared/ui/feedback';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import PersonalSection from './PersonalSection';
import ResumeSection from './ResumeSection';

const InnerWrapper = ({ children }: { children: ReactNode }) => {
  const provider = useAIProviderClient();
  return (
    <I18nProvider>
      <FeedbackProvider>
        <AIResumeEnhancementProvider provider={provider}>{children}</AIResumeEnhancementProvider>
      </FeedbackProvider>
    </I18nProvider>
  );
};

const wrapper = ({ children }: { children: ReactNode }) => (
  <AIProviderProvider>
    <InnerWrapper>{children}</InnerWrapper>
  </AIProviderProvider>
);

describe('PersonalSection', () => {
  it('keeps controlled inputs defined, associates the showPhoto checkbox, and passes candidateName to PhotoUpload', () => {
    const onSettingChange = vi.fn();
    const personal = {
      photo:
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    } as unknown as ResumePersonal;

    const { rerender } = render(
      <PersonalSection
        personal={personal}
        settings={{ showPhoto: true, photoSize: 120, photoPosition: 'right' }}
        onChange={vi.fn()}
        notifyFocus={vi.fn()}
        onExtraAdd={vi.fn()}
        onExtraChange={vi.fn()}
        onExtraRemove={vi.fn()}
        onSettingChange={onSettingChange}
      />,
      { wrapper },
    );

    expect(screen.getByRole<HTMLInputElement>('textbox', { name: '姓名' }).value).toBe('');
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: '头衔' }).value).toBe('');
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: '个人简介' }).value).toBe('');
    expect(screen.getByRole('img', { name: '候选人照片' })).toBeTruthy();

    const showPhotoCheckbox = screen.getByRole<HTMLInputElement>('checkbox', { name: '显示照片' });
    expect(showPhotoCheckbox.checked).toBe(true);
    fireEvent.click(showPhotoCheckbox);
    expect(onSettingChange).toHaveBeenCalledWith('showPhoto', false);

    rerender(
      <PersonalSection
        personal={{ ...personal, fullName: 'Alice' }}
        settings={{ showPhoto: true, photoSize: 120, photoPosition: 'right' }}
        onChange={vi.fn()}
        notifyFocus={vi.fn()}
        onExtraAdd={vi.fn()}
        onExtraChange={vi.fn()}
        onExtraRemove={vi.fn()}
        onSettingChange={onSettingChange}
      />,
    );

    expect(screen.getByRole('img', { name: 'Alice 的照片' })).toBeTruthy();
  });

  it('notifies focus with extra-${id} for personal extra fields matching PersonalHeader contact ids', () => {
    const notifyFocus = vi.fn();
    const personal = {
      fullName: 'Alice',
      title: 'Engineer',
      summary: '',
      email: '',
      phone: '',
      location: '',
      photo: '',
      extras: [{ id: 'github', label: 'GitHub', value: 'https://github.com/alice' }],
    } as ResumePersonal;

    render(
      <PersonalSection
        personal={personal}
        settings={{ showPhoto: true, photoSize: 120, photoPosition: 'right' }}
        onChange={vi.fn()}
        notifyFocus={notifyFocus}
        onExtraAdd={vi.fn()}
        onExtraChange={vi.fn()}
        onExtraRemove={vi.fn()}
        onSettingChange={vi.fn()}
      />,
      { wrapper },
    );

    fireEvent.focus(screen.getByDisplayValue('GitHub'));
    expect(notifyFocus).toHaveBeenLastCalledWith('personal', 'extra-github');

    fireEvent.focus(screen.getByDisplayValue('https://github.com/alice'));
    expect(notifyFocus).toHaveBeenLastCalledWith('personal', 'extra-github');
  });
});

describe('ResumeSection projects highlights', () => {
  it('renders projects[].highlights list field with localized label and placeholder', () => {
    const onListChange = vi.fn();
    render(
      <ResumeSection
        sectionKey="projects"
        items={[
          {
            id: 'proj-1',
            name: 'Resume Builder',
            role: 'Lead',
            summary: 'Built editor',
            highlights: ['Cut bundle by 30%'],
            link: '',
          },
        ]}
        onAddItem={vi.fn()}
        onRemoveItem={vi.fn()}
        onFieldChange={vi.fn()}
        onListChange={onListChange}
        notifyFocus={vi.fn()}
      />,
      { wrapper },
    );

    const highlights = screen.getByRole<HTMLTextAreaElement>('textbox', { name: '亮点与成果' });
    expect(highlights.placeholder).toBe('每行一个项目亮点或成果');
    expect(highlights.value).toBe('Cut bundle by 30%');

    fireEvent.change(highlights, { target: { value: 'Cut bundle by 30%\n' } });
    expect(highlights.value).toBe('Cut bundle by 30%\n');
    expect(onListChange).toHaveBeenCalledWith('projects', 0, 'highlights', 'Cut bundle by 30%\n');
  });
});
