import { useI18n } from '@shared/i18n';

import { cn } from '../../lib/cn';
import { SectionContainer } from '../components/SectionContainer';
import type { LanguageItem, SectionCollectionProps } from './types';

export type LanguagesSectionProps = SectionCollectionProps<LanguageItem>;

export const LanguagesSection = ({
  items: languages,
  visible,
  variant,
  themeStyles,
  registerSectionRef,
  accentStyle,
  setSectionRef,
}: LanguagesSectionProps) => {
  const { t } = useI18n();
  if (!visible) return null;

  return (
    <SectionContainer
      title={t('preview.sections.languages')}
      sectionKey="languages"
      registerSectionRef={registerSectionRef}
      accentStyle={accentStyle}
      variant={variant}
      headingStyle={themeStyles.heading}
    >
      <ul className="grid gap-2 sm:grid-cols-2 print:grid-cols-2">
        {languages.map((language) => (
          <li
            key={language.id}
            ref={setSectionRef('languages', language.id)}
            data-print-avoid-break="true"
            className={cn('flex min-w-0 flex-col gap-1 text-sm', variant.metaValue)}
            style={themeStyles.text}
          >
            <span className="font-semibold break-words">{language.name}</span>
            {language.level && (
              <span
                className={cn('text-xs break-words uppercase', variant.timelineMeta)}
                style={themeStyles.muted}
              >
                {language.level}
              </span>
            )}
          </li>
        ))}
      </ul>
    </SectionContainer>
  );
};
