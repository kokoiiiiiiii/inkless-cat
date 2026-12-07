import { act, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useScrollSync } from './useScrollSync';

const ScrollSyncProbe = () => {
  const { editorScrollContainerRef, previewScrollContainerRef } = useScrollSync({
    activeSections: ['experience'],
  });

  return (
    <>
      <div ref={editorScrollContainerRef} data-testid="editor-scroll" />
      <div ref={previewScrollContainerRef} data-testid="preview-scroll" />
    </>
  );
};

const FocusSyncProbe = ({
  onReady,
}: {
  onReady: (api: {
    handleFieldFocus: (sectionKey: string, itemKey: string) => void;
    editor: HTMLDivElement | null;
    preview: HTMLDivElement | null;
  }) => void;
}) => {
  const {
    editorScrollContainerRef,
    previewScrollContainerRef,
    registerPreviewRef,
    registerEditorSectionRef,
    handleFieldFocus,
  } = useScrollSync({ activeSections: ['experience'] });

  useEffect(() => {
    onReady({
      handleFieldFocus,
      editor: editorScrollContainerRef.current,
      preview: previewScrollContainerRef.current,
    });
  }, [editorScrollContainerRef, handleFieldFocus, onReady, previewScrollContainerRef]);

  return (
    <>
      <div ref={editorScrollContainerRef} data-testid="editor-scroll">
        <section ref={(node) => registerEditorSectionRef('personal', node)} data-testid="ed-p" />
        <section ref={(node) => registerEditorSectionRef('experience', node)} data-testid="ed-e" />
      </div>
      <div ref={previewScrollContainerRef} data-testid="preview-scroll">
        <div
          ref={(node) => registerPreviewRef('personal', '__section__', node)}
          data-testid="pv-p"
        />
        <section
          ref={(node) => registerPreviewRef('experience', '__section__', node)}
          data-testid="pv-e"
        />
      </div>
    </>
  );
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('useScrollSync', () => {
  it('removes the scroll listener and cancels its pending animation frame on unmount', () => {
    const requestAnimationFrame = vi.fn(() => 42);
    const cancelAnimationFrame = vi.fn();
    vi.stubGlobal('requestAnimationFrame', requestAnimationFrame);
    vi.stubGlobal('cancelAnimationFrame', cancelAnimationFrame);

    const { unmount } = render(<ScrollSyncProbe />);
    const editor = screen.getByTestId('editor-scroll');
    const removeEventListener = vi.spyOn(editor, 'removeEventListener');

    fireEvent.scroll(editor);

    expect(requestAnimationFrame).toHaveBeenCalledOnce();
    unmount();

    expect(removeEventListener).toHaveBeenCalledWith('scroll', expect.any(Function));
    expect(cancelAnimationFrame).toHaveBeenCalledWith(42);
  });

  it('cancels a pending focus animation frame on unmount', () => {
    const requestAnimationFrame = vi.fn(() => 77);
    const cancelAnimationFrame = vi.fn();
    vi.stubGlobal('requestAnimationFrame', requestAnimationFrame);
    vi.stubGlobal('cancelAnimationFrame', cancelAnimationFrame);

    let focusApi: ((sectionKey: string, itemKey: string) => void) | undefined;
    const { unmount } = render(
      <FocusSyncProbe
        onReady={({ handleFieldFocus }) => {
          focusApi = handleFieldFocus;
        }}
      />,
    );

    act(() => {
      focusApi?.('experience', '__section__');
    });
    expect(requestAnimationFrame).toHaveBeenCalledOnce();

    unmount();
    expect(cancelAnimationFrame).toHaveBeenCalledWith(77);
  });

  it('scrolls the preview container smoothly when independently scrollable without calling window.scrollTo', () => {
    const windowScrollSpy = vi.fn();
    vi.stubGlobal('scrollTo', windowScrollSpy);
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });

    let api:
      | {
          handleFieldFocus: (sectionKey: string, itemKey: string) => void;
          preview: HTMLDivElement | null;
        }
      | undefined;

    render(
      <FocusSyncProbe
        onReady={(next) => {
          api = next;
        }}
      />,
    );

    const preview = screen.getByTestId('preview-scroll');
    const target = screen.getByTestId('pv-e');
    Object.defineProperty(preview, 'scrollHeight', { value: 1200, configurable: true });
    Object.defineProperty(preview, 'clientHeight', { value: 400, configurable: true });
    Object.defineProperty(preview, 'scrollTop', { value: 50, writable: true, configurable: true });
    preview.getBoundingClientRect = () => ({ top: 100, height: 400 }) as DOMRect;
    target.getBoundingClientRect = () => ({ top: 650, height: 200 }) as DOMRect;
    const previewScrollTo = vi.fn();
    preview.scrollTo = previewScrollTo;
    const targetScrollIntoView = vi.fn();
    target.scrollIntoView = targetScrollIntoView;

    act(() => {
      api?.handleFieldFocus('experience', '__section__');
    });

    expect(previewScrollTo).toHaveBeenCalledWith({
      top: 500,
      behavior: 'smooth',
    });
    expect(targetScrollIntoView).not.toHaveBeenCalled();
    expect(windowScrollSpy).not.toHaveBeenCalled();
  });

  it('falls back to scrollIntoView without window.scrollTo when preview is not independently scrollable', () => {
    const windowScrollSpy = vi.fn();
    vi.stubGlobal('scrollTo', windowScrollSpy);
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });

    let api:
      | {
          handleFieldFocus: (sectionKey: string, itemKey: string) => void;
        }
      | undefined;

    render(
      <FocusSyncProbe
        onReady={(next) => {
          api = next;
        }}
      />,
    );

    const preview = screen.getByTestId('preview-scroll');
    const target = screen.getByTestId('pv-e');
    Object.defineProperty(preview, 'scrollHeight', { value: 400, configurable: true });
    Object.defineProperty(preview, 'clientHeight', { value: 400, configurable: true });
    const targetScrollIntoView = vi.fn();
    target.scrollIntoView = targetScrollIntoView;

    act(() => {
      api?.handleFieldFocus('experience', '__section__');
    });

    expect(targetScrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'center',
      inline: 'nearest',
    });
    expect(windowScrollSpy).not.toHaveBeenCalled();
  });

  it('computes section tops using getBoundingClientRect relative to container during scroll sync', () => {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });

    render(<FocusSyncProbe onReady={() => {}} />);

    const editor = screen.getByTestId('editor-scroll');
    const preview = screen.getByTestId('preview-scroll');
    const editorPersonal = screen.getByTestId('ed-p');
    const editorExperience = screen.getByTestId('ed-e');
    const previewPersonal = screen.getByTestId('pv-p');
    const previewExperience = screen.getByTestId('pv-e');

    Object.defineProperty(editor, 'scrollHeight', { value: 1000, configurable: true });
    Object.defineProperty(editor, 'clientHeight', { value: 400, configurable: true });
    Object.defineProperty(editor, 'scrollTop', { value: 300, writable: true, configurable: true });

    Object.defineProperty(preview, 'scrollHeight', { value: 1200, configurable: true });
    Object.defineProperty(preview, 'clientHeight', { value: 400, configurable: true });
    Object.defineProperty(preview, 'scrollTop', { value: 0, writable: true, configurable: true });
    const previewScrollTo = vi.fn();
    preview.scrollTo = previewScrollTo;

    editor.getBoundingClientRect = () => ({ top: 100, height: 400 }) as DOMRect;
    editorPersonal.getBoundingClientRect = () => ({ top: -200, height: 200 }) as DOMRect; // relative top = 0
    editorExperience.getBoundingClientRect = () => ({ top: 0, height: 400 }) as DOMRect; // relative top = 200

    preview.getBoundingClientRect = () => ({ top: 100, height: 400 }) as DOMRect;
    previewPersonal.getBoundingClientRect = () => ({ top: 100, height: 300 }) as DOMRect; // relative top = 0
    previewExperience.getBoundingClientRect = () => ({ top: 400, height: 600 }) as DOMRect; // relative top = 300

    fireEvent.scroll(editor);

    // editorScrollTop=300 is 25% into editorExperience (200..600) => previewExperience 300 + 0.25*600 = 450
    expect(previewScrollTo).toHaveBeenCalledWith({ top: 450, behavior: 'auto' });
  });
});
