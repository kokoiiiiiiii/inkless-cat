import { I18nProvider } from '@shared/i18n';
import { MAX_IMAGE_DIMENSION, MAX_IMAGE_FILE_BYTES } from '@shared/lib/limits';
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
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  act(() => {
    useFeedbackStore.getState().clearFeedback();
  });
});

describe('PhotoUpload', () => {
  it('renders candidate-specific alt text when candidateName is provided and fallback when blank', () => {
    const { rerender } = render(
      <PhotoUpload value={VALID_PNG_DATA_URL} candidateName="  Alice  " onChange={vi.fn()} />,
      { wrapper },
    );
    expect(screen.getByRole('img', { name: 'Alice 的照片' })).toBeTruthy();

    rerender(<PhotoUpload value={VALID_PNG_DATA_URL} candidateName="   " onChange={vi.fn()} />);
    expect(screen.getByRole('img', { name: '候选人照片' })).toBeTruthy();
  });

  it('reports messageKey details for oversize and invalid type errors', () => {
    const { container } = render(<PhotoUpload onChange={vi.fn()} />, { wrapper });
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;

    const oversizeFile = new File([new Uint8Array(MAX_IMAGE_FILE_BYTES + 1)], 'huge.png', {
      type: 'image/png',
    });
    fireEvent.change(fileInput, { target: { files: [oversizeFile] } });
    expect(useFeedbackStore.getState().items.at(-1)?.message).toContain('2MB');

    const badTypeFile = new File(['hello'], 'doc.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [badTypeFile] } });
    expect(useFeedbackStore.getState().items.at(-1)?.message).toContain('JPG、PNG');
  });

  it('ignores stale FileReader/Image callbacks after unmount or superseded upload', () => {
    const onChange = vi.fn();
    const readers: Array<{
      result: string | null;
      listeners: Record<string, Array<() => void>>;
      abort: ReturnType<typeof vi.fn>;
      readAsDataURL: ReturnType<typeof vi.fn>;
      addEventListener: (event: string, listener: () => void) => void;
    }> = [];

    class MockFileReader {
      result: string | null = VALID_PNG_DATA_URL;
      listeners: Record<string, Array<() => void>> = {};
      abort = vi.fn();
      readAsDataURL = vi.fn();
      addEventListener = (event: string, listener: () => void) => {
        this.listeners[event] ??= [];
        this.listeners[event].push(listener);
      };
      constructor() {
        readers.push(this);
      }
    }

    const images: Array<{
      naturalWidth: number;
      naturalHeight: number;
      listeners: Record<string, Array<() => void>>;
      addEventListener: (event: string, listener: () => void) => void;
      src: string;
    }> = [];

    class MockImage {
      naturalWidth = MAX_IMAGE_DIMENSION;
      naturalHeight = MAX_IMAGE_DIMENSION;
      listeners: Record<string, Array<() => void>> = {};
      src = '';
      addEventListener = (event: string, listener: () => void) => {
        this.listeners[event] ??= [];
        this.listeners[event].push(listener);
      };
      constructor() {
        images.push(this);
      }
    }

    vi.stubGlobal('FileReader', MockFileReader);
    vi.stubGlobal('Image', MockImage);

    const { container, unmount } = render(<PhotoUpload onChange={onChange} />, { wrapper });
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;

    const firstFile = new File(['a'], 'first.png', { type: 'image/png' });
    const secondFile = new File(['b'], 'second.png', { type: 'image/png' });

    fireEvent.change(fileInput, { target: { files: [firstFile] } });
    fireEvent.change(fileInput, { target: { files: [secondFile] } });

    expect(readers).toHaveLength(2);
    expect(readers[0]?.abort).toHaveBeenCalledOnce();

    // First stale reader completing should be ignored.
    act(() => {
      for (const fn of readers[0]?.listeners.load ?? []) {
        fn();
      }
    });
    expect(images).toHaveLength(0);

    // Second reader loads image, then component unmounts before image finishes loading.
    act(() => {
      for (const fn of readers[1]?.listeners.load ?? []) {
        fn();
      }
    });
    expect(images).toHaveLength(1);

    unmount();
    act(() => {
      for (const fn of images[0]?.listeners.load ?? []) {
        fn();
      }
    });

    expect(onChange).not.toHaveBeenCalled();
  });
});
