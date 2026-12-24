import { createEmptyResume } from '@entities/resume';
import { I18nProvider } from '@shared/i18n';
import { cleanup, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useResumePreviewState } from '../model/useResumePreviewState';
import { ResumePreviewView } from './ResumePreviewView';

const wrapper = ({ children }: { children: ReactNode }) => <I18nProvider>{children}</I18nProvider>;

const VALID_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

describe('ResumePreviewView and useResumePreviewState', () => {
  afterEach(() => {
    cleanup();
  });

  it('registers personal section and contact refs and preserves line breaks in summary and education details', () => {
    const resume = createEmptyResume();
    resume.personal.fullName = 'Jane Doe';
    resume.personal.title = 'Staff Engineer';
    resume.personal.email = 'jane@example.com';
    resume.personal.summary = 'Line one\nLine two';
    resume.education = [
      {
        id: 'edu-1',
        school: 'Example University',
        degree: 'BS CS',
        startDate: '2016',
        endDate: '2020',
        details: 'GPA 3.9\nDean List',
      },
    ];

    const registerSectionRef = vi.fn();
    const { result } = renderHook(
      () =>
        useResumePreviewState({
          resume,
          activeSections: ['education'],
          registerSectionRef,
        }),
      { wrapper },
    );

    render(<ResumePreviewView state={result.current} registerSectionRef={registerSectionRef} />, {
      wrapper,
    });

    expect(registerSectionRef).toHaveBeenCalledWith(
      'personal',
      '__section__',
      expect.any(HTMLDivElement),
    );
    expect(registerSectionRef).toHaveBeenCalledWith(
      'personal',
      'email',
      expect.any(HTMLDivElement),
    );

    const summaryEl = screen.getByText(/Line one/);
    expect(summaryEl.className).toContain('whitespace-pre-wrap');
    expect(summaryEl.className).toContain('break-words');

    const detailsEl = screen.getByText(/GPA 3\.9/);
    expect(detailsEl.className).toContain('whitespace-pre-wrap');
    expect(detailsEl.className).toContain('break-words');
  });

  it('sets shouldShowPhoto to false when personal.photo is invalid and prints valid photo without ring', () => {
    const invalidResume = createEmptyResume();
    invalidResume.personal.photo = 'javascript:alert(1)';
    invalidResume.settings = {
      ...invalidResume.settings,
      personal: {
        showPhoto: true,
        photoSize: 120,
        photoPosition: 'right',
      },
    };

    const { result: invalidResult } = renderHook(
      () => useResumePreviewState({ resume: invalidResume }),
      { wrapper },
    );
    expect(invalidResult.current.personalSettings.shouldShowPhoto).toBe(false);

    const validResume = createEmptyResume();
    validResume.personal.fullName = 'Ada Lovelace';
    validResume.personal.photo = VALID_PNG_DATA_URL;
    validResume.settings = {
      ...validResume.settings,
      personal: {
        showPhoto: true,
        photoSize: 120,
        photoPosition: 'right',
      },
    };

    const { result: validResult } = renderHook(
      () => useResumePreviewState({ resume: validResume }),
      { wrapper },
    );
    expect(validResult.current.personalSettings.shouldShowPhoto).toBe(true);

    render(<ResumePreviewView state={validResult.current} />, { wrapper });
    const photo = screen.getByRole('img');
    expect(photo.className).toContain('print:ring-0');
    expect(photo.className).toContain('print:shadow-none');
  });

  it('hides empty personal name and title placeholders for print', () => {
    const resume = createEmptyResume();
    resume.personal.fullName = '';
    resume.personal.title = '';

    const { result } = renderHook(() => useResumePreviewState({ resume }), { wrapper });
    const { container } = render(<ResumePreviewView state={result.current} />, { wrapper });

    const placeholders = container.querySelectorAll('[data-placeholder="true"]');
    expect(placeholders).toHaveLength(2);
    for (const element of placeholders) {
      expect(element.className).toContain('print:hidden');
    }
  });

  it('preserves clickable safe SocialsSection links for preview and print while blocking unsafe protocols', () => {
    const resume = createEmptyResume();
    resume.personal.fullName = 'Linus Example';
    resume.socials = [
      {
        id: 'soc-safe',
        label: 'GitHub',
        url: 'github.com/linus-example',
      },
      {
        id: 'soc-unsafe',
        label: 'Injected',
        url: 'javascript:alert(1)',
      },
    ];

    const { result } = renderHook(
      () =>
        useResumePreviewState({
          resume,
          activeSections: ['socials'],
        }),
      { wrapper },
    );

    render(<ResumePreviewView state={result.current} />, { wrapper });

    const safeLink = screen.getByRole('link', { name: 'https://github.com/linus-example' });
    expect(safeLink.getAttribute('href')).toBe('https://github.com/linus-example');
    expect(safeLink.getAttribute('target')).toBe('_blank');
    expect(safeLink.getAttribute('rel')).toBe('noopener noreferrer');
    expect(safeLink.className).not.toContain('print:hidden');

    const unsafeText = screen.getByText('javascript:alert(1)');
    expect(unsafeText.tagName).toBe('SPAN');
    expect(screen.queryByRole('link', { name: /javascript:/i })).toBeNull();
  });

  it('applies min-w-0 and break-words overflow guards and distinguishes plain vs tinted print surfaces', () => {
    const resume = createEmptyResume();
    resume.personal.fullName = 'Overflow Test';
    resume.personal.email = 'verylongemailaddresswithoutspaces@example-enterprise-domain.com';
    resume.experience = [
      {
        id: 'exp-1',
        company: 'Acme Corp',
        role: 'Engineer',
        startDate: '2022',
        endDate: '2025',
        location: 'Remote',
        highlights: ['https://example.com/' + 'a'.repeat(80)],
      },
    ];
    resume.awards = [
      {
        id: 'award-1',
        name: 'UltraLongUnbreakableAwardIdentifierWithoutSpaces',
        issuer: 'Org',
        year: '2025',
      },
    ];

    const { result: modernState } = renderHook(
      () =>
        useResumePreviewState({
          resume,
          templateStyle: 'modern',
          activeSections: ['experience', 'awards'],
        }),
      { wrapper },
    );

    const { container, rerender } = render(<ResumePreviewView state={modernState.current} />, {
      wrapper,
    });

    const article = container.querySelector('article.resume-preview');
    expect(article?.getAttribute('data-print-surface')).toBe('plain');

    const highlightSpan = screen.getByText(/^https:\/\/example\.com\/a+/);
    expect(highlightSpan.className).toContain('min-w-0');
    expect(highlightSpan.className).toContain('break-words');

    const awardSpan = screen.getByText('UltraLongUnbreakableAwardIdentifierWithoutSpaces');
    expect(awardSpan.className).toContain('min-w-0');
    expect(awardSpan.className).toContain('break-words');

    const { result: darkState } = renderHook(
      () =>
        useResumePreviewState({
          resume,
          templateStyle: 'classic',
          activeSections: ['experience'],
        }),
      { wrapper },
    );

    rerender(<ResumePreviewView state={darkState.current} />);
    expect(
      container.querySelector('article.resume-preview')?.getAttribute('data-print-surface'),
    ).toBe('tinted');
  });
});
