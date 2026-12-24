import { type ComponentPropsWithoutRef, type FocusEvent, useState } from 'react';

export const cleanListLines = (value: string): string[] =>
  value
    .replaceAll('\r\n', '\n')
    .replaceAll('\r', '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

export type ListTextareaProps = Omit<ComponentPropsWithoutRef<'textarea'>, 'value' | 'onChange'> & {
  items: readonly string[];
  resetKey: string;
  onValueChange: (items: string[], rawValue: string) => boolean | void;
  cleanList?: (value: string) => string[];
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

/**
 * Shared line-based list textarea with synchronous derived display state.
 * Preserves trailing spaces and blank lines while typing, resets cleanly when `resetKey`
 * changes, reverts if `onValueChange` returns `false`, and normalizes whitespace on blur.
 */
export const ListTextarea = ({
  items,
  resetKey,
  onValueChange,
  cleanList = cleanListLines,
  onBlur,
  ...textareaProps
}: ListTextareaProps) => {
  const [draft, setDraft] = useState<DraftState | null>(null);
  const normalizedItems = normalizePropItems(items);
  const isDraftSynced =
    draft !== null &&
    draft.key === resetKey &&
    areStringArraysEqual(cleanList(draft.value), normalizedItems);
  const displayValue = isDraftSynced ? draft.value : normalizedItems.join('\n');

  const handleBlur = (event: FocusEvent<HTMLTextAreaElement>) => {
    setDraft(null);
    onBlur?.(event);
  };

  return (
    <textarea
      {...textareaProps}
      value={displayValue}
      onChange={(event) => {
        const nextValue = event.target.value;
        const nextItems = cleanList(nextValue);
        const accepted = onValueChange(nextItems, nextValue);
        if (accepted === false) {
          setDraft(null);
          return;
        }
        setDraft({ key: resetKey, value: nextValue });
      }}
      onBlur={handleBlur}
    />
  );
};
