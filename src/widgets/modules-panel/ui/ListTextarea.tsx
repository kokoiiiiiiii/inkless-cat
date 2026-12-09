import { cleanListInput } from '@features/edit-module';
import {
  ListTextarea as SharedListTextarea,
  type ListTextareaProps as SharedListTextareaProps,
} from '@shared/ui/ListTextarea';

type ListTextareaProps = Omit<SharedListTextareaProps, 'onValueChange' | 'cleanList'> & {
  onValueChange: (value: string) => boolean | void;
};

export const ListTextarea = ({ onValueChange, ...textareaProps }: ListTextareaProps) => (
  <SharedListTextarea
    {...textareaProps}
    cleanList={cleanListInput}
    onValueChange={(_items, rawValue) => onValueChange(rawValue)}
  />
);
