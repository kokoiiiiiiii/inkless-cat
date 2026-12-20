import { I18nProvider } from '@shared/i18n';
import { LOCALE_KEY } from '@shared/i18n/config';
import { FeedbackProvider, useFeedbackStore } from '@shared/ui/feedback';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import PhotoUpload from './PhotoUpload';

const wrapper = ({ children }: { children: ReactNode }) => (
  <I18nProvider>
    <FeedbackProvider>{children}</FeedbackProvider>
  </I18nProvider>
);

const VALID_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+8e8AAAAASUVORK5CYII=';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.removeItem(LOCALE_KEY);
  act(() => {
    useFeedbackStore.getState().clearFeedback();
  });
});

describe('PhotoUpload', () => {
  it('uses candidateName for the rendered photo alt text', () => {
    localStorage.setItem(LOCALE_KEY, 'zh-CN');
    render(<PhotoUpload value={VALID_PNG_DATA_URL} candidateName="林知行" onChange={vi.fn()} />, {
      wrapper,
    });

    const img = screen.getByRole('img', { name: '林知行 的照片' });
    expect(img.getAttribute('src')).toBe(VALID_PNG_DATA_URL);
  });

  it('falls back to generic candidatePhoto alt text when candidateName is blank', () => {
    localStorage.setItem(LOCALE_KEY, 'zh-CN');
    render(<PhotoUpload value={VALID_PNG_DATA_URL} candidateName="   " onChange={vi.fn()} />, {
      wrapper,
    });

    const img = screen.getByRole('img', { name: '候选人照片' });
    expect(img.getAttribute('src')).toBe(VALID_PNG_DATA_URL);
  });

  it('reports specific localized error messages via messageKey for invalid photo types', () => {
    localStorage.setItem(LOCALE_KEY, 'en');
    const { container } = render(<PhotoUpload onChange={vi.fn()} />, { wrapper });
    const input = container.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('File input missing');

    const badFile = new File(['<svg/>'], 'avatar.svg', { type: 'image/svg+xml' });
    fireEvent.change(input, { target: { files: [badFile] } });

    const feedback = useFeedbackStore.getState().items.at(-1);
    expect(feedback?.tone).toBe('error');
    expect(feedback?.message).toMatch(/JPG|PNG|WebP|GIF/i);
  });

  it('ignores stale async FileReader callbacks after unmount or supersede', () => {
    const listeners: Array<() => void> = [];
    const abortSpy = vi.fn();

    class MockFileReader {
      static LOADING = 1;
      readyState = 1;
      result: string | null = VALID_PNG_DATA_URL;
      onerror: (() => void) | null = null;
      onabort: (() => void) | null = null;
      addEventListener(event: string, cb: () => void) {
        if (event === 'load') listeners.push(cb);
      }
      readAsDataURL() {
        this.readyState = 1;
      }
      abort = abortSpy;
    }

    vi.stubGlobal('FileReader', MockFileReader);
    const onChange = vi.fn();
    const { container, unmount } = render(<PhotoUpload onChange={onChange} />, { wrapper });
    const input = container.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('File input missing');

    const file = new File(['png'], 'photo.png', { type: 'image/png' });
    fireEvent.change(input, { target: { files: [file] } });
    unmount();

    expect(abortSpy).toHaveBeenCalledTimes(1);
    for (const triggerLoad of listeners) {
      triggerLoad();
    }
    expect(onChange).not.toHaveBeenCalled();
  });
});
