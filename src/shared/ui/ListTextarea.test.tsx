import { fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ListTextarea } from './ListTextarea';

type ControlledHarnessProps = {
  initialItems?: string[];
  resetKey?: string;
  rejectWithFalse?: boolean;
  rejectSilently?: boolean;
  onBlurSpy?: () => void;
};

const ControlledListTextarea = ({
  initialItems = [],
  resetKey = 'list-1',
  rejectWithFalse = false,
  rejectSilently = false,
  onBlurSpy,
}: ControlledHarnessProps) => {
  const [items, setItems] = useState<string[]>(initialItems);
  return (
    <div>
      <ListTextarea
        aria-label="List items"
        data-studio-field-id="experience.exp-1.highlights"
        items={items}
        resetKey={resetKey}
        onBlur={onBlurSpy}
        onValueChange={(nextItems) => {
          if (rejectWithFalse) {
            return false;
          }
          if (rejectSilently) {
            return;
          }
          setItems(nextItems);
          return true;
        }}
      />
      <output data-testid="cleaned-items">{JSON.stringify(items)}</output>
      <button type="button" onClick={() => setItems(['External 1', 'External 2'])}>
        Apply external update
      </button>
    </div>
  );
};

describe('shared ListTextarea', () => {
  it('preserves trailing spaces and newlines while typing and normalizes on blur', () => {
    const onBlurSpy = vi.fn();
    const { getByLabelText, getByTestId } = render(
      <ControlledListTextarea initialItems={['Item 1']} onBlurSpy={onBlurSpy} />,
    );

    const textarea = getByLabelText('List items') as HTMLTextAreaElement;
    expect(textarea.value).toBe('Item 1');
    expect(textarea.dataset.studioFieldId).toBe('experience.exp-1.highlights');

    fireEvent.change(textarea, { target: { value: 'Item 1\n' } });
    expect(textarea.value).toBe('Item 1\n');
    expect(getByTestId('cleaned-items').textContent).toBe(JSON.stringify(['Item 1']));

    fireEvent.change(textarea, { target: { value: 'Item 1\n\nItem 2  \n' } });
    expect(textarea.value).toBe('Item 1\n\nItem 2  \n');
    expect(getByTestId('cleaned-items').textContent).toBe(JSON.stringify(['Item 1', 'Item 2']));

    fireEvent.blur(textarea);
    expect(textarea.value).toBe('Item 1\nItem 2');
    expect(onBlurSpy).toHaveBeenCalledTimes(1);
  });

  it('syncs immediately when items are updated externally (e.g. AI enhance or undo)', () => {
    const { getByLabelText, getByRole } = render(
      <ControlledListTextarea initialItems={['Item 1']} />,
    );

    const textarea = getByLabelText('List items') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'Item 1\n\n' } });
    expect(textarea.value).toBe('Item 1\n\n');

    fireEvent.click(getByRole('button', { name: 'Apply external update' }));
    expect(textarea.value).toBe('External 1\nExternal 2');
  });

  it('resets draft when resetKey changes even if both lists are empty', () => {
    const onValueChange = vi.fn();
    const { getByLabelText, rerender } = render(
      <ListTextarea
        aria-label="List items"
        items={[]}
        resetKey="section-a"
        onValueChange={onValueChange}
      />,
    );

    const textarea = getByLabelText('List items') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: '\n\n' } });
    expect(textarea.value).toBe('\n\n');

    rerender(
      <ListTextarea
        aria-label="List items"
        items={[]}
        resetKey="section-b"
        onValueChange={onValueChange}
      />,
    );
    expect(textarea.value).toBe('');
  });

  it('reverts draft when onValueChange explicitly returns false (even for whitespace edits)', () => {
    const { getByLabelText } = render(
      <ControlledListTextarea initialItems={['Item 1']} rejectWithFalse />,
    );

    const textarea = getByLabelText('List items') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'Item 1\n   ' } });
    expect(textarea.value).toBe('Item 1');

    fireEvent.change(textarea, { target: { value: 'Item 1\nItem 2' } });
    expect(textarea.value).toBe('Item 1');
  });

  it('reverts draft if the parent ignores the update without returning false', () => {
    const { getByLabelText } = render(
      <ControlledListTextarea initialItems={['Item 1']} rejectSilently />,
    );

    const textarea = getByLabelText('List items') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'Item 1\nItem 2' } });
    expect(textarea.value).toBe('Item 1');
  });

  it('passes both cleaned items and raw text to onValueChange and supports custom cleanList', () => {
    const onValueChange = vi.fn();
    const { getByLabelText } = render(
      <ListTextarea
        aria-label="List items"
        items={[]}
        resetKey="custom-clean"
        cleanList={(raw) =>
          raw
            .split(',')
            .map((entry) => entry.trim())
            .filter(Boolean)
        }
        onValueChange={onValueChange}
      />,
    );

    const textarea = getByLabelText('List items') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'React, TypeScript, ' } });
    expect(onValueChange).toHaveBeenCalledWith(['React', 'TypeScript'], 'React, TypeScript, ');
  });
});
