import { useI18n } from '@shared/i18n';

import { cn } from '../../lib/cn';
import { SectionContainer } from '../components/SectionContainer';
import type { ExperienceItem, SectionCollectionProps } from './types';

export type ExperienceSectionProps = SectionCollectionProps<ExperienceItem>;

export const ExperienceSection = ({
  items: experience,
  visible,
  variant,
  themeStyles,
  registerSectionRef,
  accentStyle,
  setSectionRef,
  accentBulletStyle,
}: ExperienceSectionProps) => {
  const { t } = useI18n();
  if (!visible) return null;

  return (
    <SectionContainer
      title={t('preview.sections.experience')}
      sectionKey="experience"
      registerSectionRef={registerSectionRef}
      accentStyle={accentStyle}
      variant={variant}
      headingStyle={themeStyles.heading}
    >
      <ul className="space-y-4">
        {experience.map((exp) => {
          const highlights = Array.isArray(exp.highlights)
            ? exp.highlights.filter((item) => item && item.trim())
            : [];
          return (
            <li
              key={exp.id}
              ref={setSectionRef('experience', exp.id)}
              className={cn(
                'min-w-0 rounded-2xl border border-transparent px-4 py-4 text-sm shadow-xs transition hover:-translate-y-0.5 print:shadow-none',
                variant.card,
              )}
              style={themeStyles.card}
            >
              <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between print:flex-row print:items-center print:justify-between">
                <div className="min-w-0">
                  <h4
                    className={cn('text-base font-semibold break-words', variant.heading)}
                    style={themeStyles.heading}
                  >
                    {exp.company || t('preview.placeholders.company')}
                  </h4>
                  <p
                    className={cn('text-sm break-words', variant.metaValue)}
                    style={themeStyles.text}
                  >
                    {exp.role || t('preview.placeholders.role')}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-start gap-1 text-xs tracking-[0.28em] uppercase sm:items-end sm:text-right print:items-end print:text-right">
                  <span className={cn(variant.timelineMeta)} style={themeStyles.muted}>
                    {[exp.startDate, exp.endDate].filter(Boolean).join(' – ') ||
                      t('preview.placeholders.date')}
                  </span>
                  {exp.location && (
                    <span className={cn(variant.timelineMeta)} style={themeStyles.muted}>
                      {exp.location}
                    </span>
                  )}
                </div>
              </div>
              {highlights.length > 0 && (
                <ul
                  className={cn('mt-3 space-y-2 text-sm', variant.metaValue)}
                  style={themeStyles.text}
                >
                  {highlights.map((item, index) => (
                    <li
                      key={`${index}-${item}`}
                      data-print-avoid-break="true"
                      className="flex min-w-0 gap-2"
                    >
                      <span
                        className={cn(
                          'mt-[0.4rem] h-1.5 w-1.5 shrink-0 rounded-full',
                          variant.bullet,
                        )}
                        style={accentBulletStyle}
                      />
                      <span className="min-w-0 flex-1 break-words">{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </SectionContainer>
  );
};
