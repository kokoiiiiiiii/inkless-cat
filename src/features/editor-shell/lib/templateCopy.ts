import type { ResumeTemplate } from '@entities/template';
import type { TranslationKey } from '@shared/i18n';

export type TemplateCopyTranslator = <K extends string>(key: TranslationKey | K) => string;

const SYSTEM_TEMPLATE_IDS = new Set([
  'modern-blue',
  'dark-contrast',
  'creative-pastel',
  'customizable',
]);

export const resolveTemplateCopy = (
  template: Pick<ResumeTemplate, 'id' | 'name' | 'description'>,
  isCustom: boolean,
  t: TemplateCopyTranslator,
): { name: string; description: string } => {
  if (!isCustom && SYSTEM_TEMPLATE_IDS.has(template.id)) {
    const nameKey = `template.systems.${template.id}.name`;
    const descKey = `template.systems.${template.id}.description`;
    const translatedName = t(nameKey);
    const translatedDesc = t(descKey);
    return {
      name: translatedName === nameKey ? template.name : translatedName,
      description: translatedDesc === descKey ? (template.description ?? '') : translatedDesc,
    };
  }
  return {
    name: template.name,
    description: template.description ?? '',
  };
};
