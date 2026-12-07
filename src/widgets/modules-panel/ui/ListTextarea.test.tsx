import { cleanListInput } from '@features/edit-module';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import ListTextarea from './ListTextarea';

const StatefulListTextarea = ({
  initialItems = ['Built'],
  onReject,
}: {
  initialItems?: string[];
  onReject?: (raw: string) => boolean | void;
}) => {
  const [items, setItems] = useState<string[]>(initialItems);
  return (
    <>
      <ListTextarea
        aria-label="Highlights"
        items={items}
        onChange={(raw) => {
          if (onReject) {
            const decision = onReject(raw);
            if (decision === false) return false;
          }
          setItems(cleanListInput(raw));
          return true;
        }}
      />
      <div data-testid="items-json">{JSON.stringify(items)}</div>
    </>
  );
};

describe('ListTextarea', () => {
  it('preserves trailing spaces and newlines while typing and normalizes on blur', () => {
    render(<StatefulListTextarea initialItems={['Built']} />);
    const textarea = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Highlights' });

    fireEvent.change(textarea, { target: { value: 'Built ' } });
    expect(textarea.value).toBe('Built ');
    expect(screen.getByTestId('items-json').textContent).toBe('["Built"]');

    fireEvent.change(textarea, { target: { value: 'Built\n' } });
    expect(textarea.value).toBe('Built\n');
    expect(screen.getByTestId('items-json').textContent).toBe('["Built"]');

    fireEvent.change(textarea, { target: { value: 'Built\nScaled ' } });
    expect(textarea.value).toBe('Built\nScaled ');
    expect(screen.getByTestId('items-json').textContent).toBe('["Built","Scaled"]');

    fireEvent.blur(textarea);
    expect(textarea.value).toBe('Built\nScaled');
  });

  it('syncs the textarea draft when external items prop changes', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <ListTextarea aria-label="Highlights" items={['Built']} onChange={onChange} />,
    );
    const textarea = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Highlights' });

    fireEvent.change(textarea, { target: { value: 'Built ' } });
    expect(textarea.value).toBe('Built ');

    rerender(
      <ListTextarea
        aria-label="Highlights"
        items={['Polished: Built', 'Shipped v2']}
        onChange={onChange}
      />,
    );
    expect(textarea.value).toBe('Polished: Built\nShipped v2');

    rerender(<ListTextarea aria-label="Highlights" items={[]} onChange={onChange} />);
    expect(textarea.value).toBe('');
  });

  it('handles rejected commits cleanly and preserves draft when onChange is deferred or mocked', () => {
    const rejectFalse = vi.fn(() => false);
    const { unmount } = render(
      <StatefulListTextarea initialItems={['Built']} onReject={rejectFalse} />,
    );
    const statefulTextarea = screen.getByRole<HTMLTextAreaElement>('textbox', {
      name: 'Highlights',
    });

    fireEvent.change(statefulTextarea, { target: { value: 'Built\nTooLong' } });
    expect(statefulTextarea.value).toBe('Built');
    expect(screen.getByTestId('items-json').textContent).toBe('["Built"]');
    unmount();

    const deferredOnChange = vi.fn();
    render(<ListTextarea aria-label="Highlights" items={['Built']} onChange={deferredOnChange} />);
    const deferredTextarea = screen.getByRole<HTMLTextAreaElement>('textbox', {
      name: 'Highlights',
    });

    fireEvent.change(deferredTextarea, { target: { value: 'Built\nPending ' } });
    expect(deferredTextarea.value).toBe('Built\nPending ');

    fireEvent.blur(deferredTextarea);
    expect(deferredTextarea.value).toBe('Built');
  });
});
