import { cleanListInput } from '@features/edit-module';
import { type ComponentPropsWithoutRef, useState } from 'react';

type ListTextareaProps = Omit<ComponentPropsWithoutRef<'textarea'>, 'value' | 'onChange'> & {
  items: readonly string[];
  resetKey: string;
  onValueChange: (value: string) => void;
  'data-studio-field-id'?: string;
};

type DraftState = {
  key: string;
  value: string;
};

const areStringArraysEqual = (left: readonly string[], right: readonly string[]): boolean =>
  left.length === right.length && left.every((item, index) => item === right[index]);

const normalizePropItems = (items: readonly string[]): string[] =>
  items
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0);

export const ListTextarea = ({
  items,
  resetKey,
  onValueChange,
  ...textareaProps
}: ListTextareaProps) => {
  const [draft, setDraft] = useState<DraftState | null>(null);
  const normalizedItems = normalizePropItems(items);
  const isDraftSynced =
    draft !== null &&
    draft.key === resetKey &&
    areStringArraysEqual(cleanListInput(draft.value), normalizedItems);
  const displayValue = isDraftSynced ? draft.value : normalizedItems.join('\n');

  return (
    <textarea
      {...textareaProps}
      value={displayValue}
      onChange={(event) => {
        const nextValue = event.target.value;
        setDraft({ key: resetKey, value: nextValue });
        onValueChange(nextValue);
      }}
    />
  );
};
