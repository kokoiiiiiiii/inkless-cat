import { cleanListInput } from '@features/edit-module';
import { fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ListTextarea } from './ListTextarea';

type ControlledHarnessProps = {
  initialItems?: string[];
  resetKey?: string;
  rejectChanges?: boolean;
};

const ControlledListTextarea = ({
  initialItems = [],
  resetKey = 'list-1',
  rejectChanges = false,
}: ControlledHarnessProps) => {
  const [items, setItems] = useState<string[]>(initialItems);
  return (
    <div>
      <ListTextarea
        aria-label="List items"
        items={items}
        resetKey={resetKey}
        onValueChange={(value) => {
          if (rejectChanges) {
            return;
          }
          setItems(cleanListInput(value));
        }}
      />
      <output data-testid="cleaned-items">{JSON.stringify(items)}</output>
      <button type="button" onClick={() => setItems(['External 1', 'External 2'])}>
        Apply external update
      </button>
    </div>
  );
};

describe('ListTextarea', () => {
  it('preserves trailing newlines, intermediate blank lines, and trailing spaces while keeping stored items clean', () => {
    const { getByLabelText, getByTestId } = render(
      <ControlledListTextarea initialItems={['Item 1']} />,
    );

    const textarea = getByLabelText('List items') as HTMLTextAreaElement;
    expect(textarea.value).toBe('Item 1');

    // Pressing Enter at the end of a line
    fireEvent.change(textarea, { target: { value: 'Item 1\n' } });
    expect(textarea.value).toBe('Item 1\n');
    expect(getByTestId('cleaned-items').textContent).toBe(JSON.stringify(['Item 1']));

    // Pressing Enter again to leave an empty line, then typing a second item
    fireEvent.change(textarea, { target: { value: 'Item 1\n\nItem 2 ' } });
    expect(textarea.value).toBe('Item 1\n\nItem 2 ');
    expect(getByTestId('cleaned-items').textContent).toBe(JSON.stringify(['Item 1', 'Item 2']));

    // Typing after trailing space
    fireEvent.change(textarea, { target: { value: 'Item 1\n\nItem 2 updated\n' } });
    expect(textarea.value).toBe('Item 1\n\nItem 2 updated\n');
    expect(getByTestId('cleaned-items').textContent).toBe(
      JSON.stringify(['Item 1', 'Item 2 updated']),
    );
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

  it('reverts to stored items if the parent rejects the change (e.g. limit exceeded)', () => {
    const { getByLabelText } = render(
      <ControlledListTextarea initialItems={['Item 1']} rejectChanges />,
    );

    const textarea = getByLabelText('List items') as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'Item 1\nItem 2' } });
    expect(textarea.value).toBe('Item 1');
  });
});
