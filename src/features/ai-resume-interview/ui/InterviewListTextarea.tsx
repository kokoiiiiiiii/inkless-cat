import { type FocusEvent, type TextareaHTMLAttributes, useEffect, useRef, useState } from 'react';

type InterviewListTextareaProps = Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  'value' | 'onChange'
> & {
  items: string[];
  onCommit: (items: string[]) => void;
};

const splitListLines = (value: string): string[] =>
  value
    .replaceAll('\r\n', '\n')
    .replaceAll('\r', '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

const areStringArraysEqual = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && left.every((item, index) => item === right[index]);

/** Line-based textarea that preserves trailing whitespace and newlines while typing. */
const InterviewListTextarea = ({
  items,
  onCommit,
  onBlur,
  ...rest
}: InterviewListTextareaProps) => {
  const [localText, setLocalText] = useState(() => items.join('\n'));
  const lastCommittedItemsRef = useRef<string[]>(items);

  useEffect(() => {
    if (areStringArraysEqual(items, lastCommittedItemsRef.current)) return;
    lastCommittedItemsRef.current = items;
    setLocalText(items.join('\n'));
  }, [items]);

  const handleBlur = (event: FocusEvent<HTMLTextAreaElement>) => {
    const cleaned = splitListLines(localText);
    lastCommittedItemsRef.current = cleaned;
    setLocalText(cleaned.join('\n'));
    if (!areStringArraysEqual(cleaned, items)) {
      onCommit(cleaned);
    }
    onBlur?.(event);
  };

  return (
    <textarea
      {...rest}
      value={localText}
      onChange={(event) => {
        const nextText = event.currentTarget.value;
        setLocalText(nextText);
        const cleaned = splitListLines(nextText);
        lastCommittedItemsRef.current = cleaned;
        onCommit(cleaned);
      }}
      onBlur={handleBlur}
    />
  );
};

export default InterviewListTextarea;
