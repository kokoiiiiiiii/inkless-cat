import { cleanListInput } from '@features/edit-module';
import {
  type ChangeEvent,
  type FocusEvent,
  memo,
  type TextareaHTMLAttributes,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

type ListTextareaProps = Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  'value' | 'defaultValue' | 'onChange'
> & {
  items: string[];
  onChange: (value: string) => boolean | void;
};

const formatItems = (items: string[]): string =>
  Array.isArray(items) ? items.filter(Boolean).join('\n') : '';

const areListsEqual = (left: string[], right: string[]): boolean =>
  left.length === right.length && left.every((value, index) => value === right[index]);

const ListTextarea = memo(({ items, onChange, onBlur, ...props }: ListTextareaProps) => {
  const formattedPropValue = useMemo(() => formatItems(items), [items]);
  const normalizedPropItems = useMemo(
    () => cleanListInput(formattedPropValue),
    [formattedPropValue],
  );
  const [draft, setDraft] = useState<string>(formattedPropValue);
  const draftRef = useRef<string>(formattedPropValue);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  draftRef.current = draft;

  useEffect(() => {
    if (!areListsEqual(cleanListInput(draftRef.current), normalizedPropItems)) {
      draftRef.current = formattedPropValue;
      setDraft(formattedPropValue);
    }
  }, [formattedPropValue, normalizedPropItems]);

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    const rawValue = event.target.value;
    const result = onChange(rawValue);
    if (result === false) {
      draftRef.current = formattedPropValue;
      setDraft(formattedPropValue);
      if (textareaRef.current && textareaRef.current.value !== formattedPropValue) {
        textareaRef.current.value = formattedPropValue;
      }
      return;
    }
    draftRef.current = rawValue;
    setDraft(rawValue);
  };

  const handleBlur = (event: FocusEvent<HTMLTextAreaElement>) => {
    draftRef.current = formattedPropValue;
    setDraft(formattedPropValue);
    onBlur?.(event);
  };

  return (
    <textarea
      {...props}
      ref={textareaRef}
      value={draft}
      onChange={handleChange}
      onBlur={handleBlur}
    />
  );
});

ListTextarea.displayName = 'ListTextarea';

export default ListTextarea;
