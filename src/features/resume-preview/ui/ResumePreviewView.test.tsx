import { createEmptyResume } from '@entities/resume';
import { I18nProvider } from '@shared/i18n';
import { render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { useResumePreviewState } from '../model/useResumePreviewState';
import { ResumePreviewView } from './ResumePreviewView';

const wrapper = ({ children }: { children: ReactNode }) => <I18nProvider>{children}</I18nProvider>;

describe('ResumePreviewView and useResumePreviewState', () => {
  it('registers personal section and contact refs and preserves line breaks in summary and education details', () => {
    const resume = createEmptyResume();
    resume.personal.fullName = 'Jane Doe';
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

    const detailsEl = screen.getByText(/GPA 3\.9/);
    expect(detailsEl.className).toContain('whitespace-pre-wrap');
  });

  it('sets shouldShowPhoto to false when personal.photo is invalid', () => {
    const resume = createEmptyResume();
    resume.personal.photo = 'javascript:alert(1)';
    resume.settings = {
      ...resume.settings,
      personal: {
        showPhoto: true,
        photoSize: 120,
        photoPosition: 'right',
      },
    };

    const { result } = renderHook(() => useResumePreviewState({ resume }), { wrapper });
    expect(result.current.personalSettings.shouldShowPhoto).toBe(false);
  });
});
