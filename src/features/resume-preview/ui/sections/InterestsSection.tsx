import { useI18n } from '@shared/i18n';

import { cn } from '../../lib/cn';
import { SectionContainer } from '../components/SectionContainer';
import type { InterestItem, SectionCollectionProps } from './types';

export type InterestsSectionProps = SectionCollectionProps<InterestItem>;

export const InterestsSection = ({
  items: interests,
  visible,
  variant,
  themeStyles,
  registerSectionRef,
  accentStyle,
}: InterestsSectionProps) => {
  const { t } = useI18n();
  if (!visible) return null;

  const names = interests.map((interest) => interest.name?.trim()).filter(Boolean);
  if (names.length === 0) return null;

  return (
    <SectionContainer
      title={t('preview.sections.interests')}
      sectionKey="interests"
      registerSectionRef={registerSectionRef}
      accentStyle={accentStyle}
      variant={variant}
      headingStyle={themeStyles.heading}
    >
      <p className={cn('text-sm break-words', variant.metaValue)} style={themeStyles.text}>
        {names.join(' ｜ ')}
      </p>
    </SectionContainer>
  );
};
