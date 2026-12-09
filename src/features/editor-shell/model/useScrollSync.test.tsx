import { fireEvent, render, screen } from '@testing-library/react';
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

afterEach(() => {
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

  it('cancels pending focus animation frame on unmount without scrolling the outer window', () => {
    const requestAnimationFrame = vi.fn(() => 99);
    const cancelAnimationFrame = vi.fn();
    const windowScrollSpy = vi.spyOn(globalThis, 'scrollTo').mockImplementation(() => {});
    vi.stubGlobal('requestAnimationFrame', requestAnimationFrame);
    vi.stubGlobal('cancelAnimationFrame', cancelAnimationFrame);

    const FocusProbe = () => {
      const { registerPreviewRef, handleFieldFocus } = useScrollSync({
        activeSections: ['experience'],
      });
      return (
        <>
          <div ref={(node) => registerPreviewRef('experience', '__section__', node)} />
          <button type="button" onClick={() => handleFieldFocus('experience', 'item-1')}>
            Focus
          </button>
        </>
      );
    };

    const { unmount } = render(<FocusProbe />);
    fireEvent.click(screen.getByRole('button', { name: 'Focus' }));
    expect(requestAnimationFrame).toHaveBeenCalledTimes(1);
    unmount();

    expect(cancelAnimationFrame).toHaveBeenCalledWith(99);
    expect(windowScrollSpy).not.toHaveBeenCalled();
    windowScrollSpy.mockRestore();
  });
});
