import type { ResumeData } from '@entities/resume';
import { useI18n } from '@shared/i18n';
import { normalizeExternalUrl } from '@shared/lib/urls';

import { cn } from '../../lib/cn';
import { SectionContainer } from '../components/SectionContainer';
import type { SectionCollectionProps } from './types';

type SocialItem = NonNullable<ResumeData['socials']>[number];

export type SocialsSectionProps = SectionCollectionProps<SocialItem>;

export const SocialsSection = ({
  items: socials,
  visible,
  variant,
  themeStyles,
  registerSectionRef,
  accentStyle,
  setSectionRef,
}: SocialsSectionProps) => {
  const { t } = useI18n();
  if (!visible) return null;

  return (
    <SectionContainer
      title={t('preview.sections.socials')}
      sectionKey="socials"
      registerSectionRef={registerSectionRef}
      accentStyle={accentStyle}
      variant={variant}
      headingStyle={themeStyles.heading}
    >
      <ul className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">
        {socials.map((social) => {
          const safeUrl = normalizeExternalUrl(social.url);

          return (
            <li
              key={social.id}
              ref={setSectionRef('socials', social.id)}
              data-print-avoid-break="true"
              className={cn(
                'min-w-0 rounded-2xl border border-transparent px-4 py-3 text-sm shadow-xs transition hover:-translate-y-0.5 print:shadow-none',
                variant.card,
                variant.link,
              )}
              style={themeStyles.card}
            >
              <p
                className={cn('font-semibold break-words', variant.heading)}
                style={themeStyles.heading}
              >
                {social.label || social.url || t('preview.sections.socials')}
              </p>
              {social.url &&
                (safeUrl ? (
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      'mt-1 block truncate text-xs underline underline-offset-4 print:overflow-visible print:break-all print:text-clip print:whitespace-normal',
                      variant.link,
                    )}
                    style={themeStyles.link}
                  >
                    {safeUrl}
                  </a>
                ) : (
                  <span
                    className={cn(
                      'mt-1 block truncate text-xs print:overflow-visible print:break-all print:text-clip print:whitespace-normal',
                      variant.metaValue,
                    )}
                    style={themeStyles.text}
                  >
                    {social.url}
                  </span>
                ))}
            </li>
          );
        })}
      </ul>
    </SectionContainer>
  );
};
