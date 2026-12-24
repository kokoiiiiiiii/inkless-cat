export const DEFAULT_TEMPLATE_ID = 'modern-blue';

export const BUILT_IN_TEMPLATE_IDS = [
  DEFAULT_TEMPLATE_ID,
  'dark-contrast',
  'creative-pastel',
  'customizable',
] as const;

export const BUILT_IN_TEMPLATE_ID_SET: ReadonlySet<string> = new Set(BUILT_IN_TEMPLATE_IDS);
