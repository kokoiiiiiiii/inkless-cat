import type { ResumeCustomField } from '@entities/resume';

export const escapeMarkdownText = (value: string): string =>
  value
    .replaceAll('\r\n', '\n')
    .replaceAll('\r', '\n')
    .split('\n')
    .map((line) => {
      const escaped = line
        .replaceAll(/([\\`*_{}\[\]])/gu, String.raw`\$1`)
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;');
      return escaped
        .replace(/^(\s*)(\d+)\.(\s)/u, String.raw`$1$2\.$3`)
        .replace(/^(\s*)(#{1,6}|[-+*]\s)/u, String.raw`$1\$2`);
    })
    .join('\n');

export const escapeMarkdownInline = (value: string): string =>
  escapeMarkdownText(value.replaceAll(/\r?\n+/gu, ' ').trim());

export const formatList = (items: string[] = [], indent = ''): string =>
  items
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .map((item) => {
      const escaped = escapeMarkdownText(item).replaceAll('\n', `\n${indent}  `);
      return `${indent}- ${escaped}`;
    })
    .join('\n');

export const formatDateRange = (start?: string, end?: string): string => {
  if (!start && !end) return '';
  if (start && end) return `${start} — ${end}`;
  return start || end || '';
};

export const normalizeField = (
  field: ResumeCustomField | null | undefined,
): { label: string; value: string } => ({
  label: typeof field?.label === 'string' ? field.label.trim() : '',
  value: typeof field?.value === 'string' ? field.value.trim() : '',
});
