import { useI18n } from '@shared/i18n';

import { cn } from '../../lib/cn';
import { SectionContainer } from '../components/SectionContainer';
import type { CustomSectionProps } from './types';

export const CustomSection = ({
  sectionKey,
  section,
  variant,
  themeStyles,
  registerSectionRef,
  accentStyle,
  accentBulletStyle,
}: CustomSectionProps) => {
  const { t } = useI18n();
  if (!section) {
    return null;
  }

  const title = section.title || t('modules.customSection.defaultTitle');
  const mode = section.mode || 'list';
  const items = Array.isArray(section.items)
    ? section.items.filter((item): item is string => typeof item === 'string' && item.trim() !== '')
    : [];
  const fields = Array.isArray(section.fields)
    ? section.fields.filter((field) => field && (field.label || field.value))
    : [];
  const text = typeof section.text === 'string' ? section.text.trim() : '';

  const hasFields = mode === 'fields' && fields.length > 0;
  const hasText = mode === 'text' && Boolean(text);
  const hasItems = mode === 'list' && items.length > 0;
  const isEmpty = !hasFields && !hasText && !hasItems;

  return (
    <SectionContainer
      title={title}
      sectionKey={sectionKey}
      registerSectionRef={registerSectionRef}
      accentStyle={accentStyle}
      variant={variant}
      headingStyle={themeStyles.heading}
      className={isEmpty ? 'print:hidden' : undefined}
    >
      {hasFields ? (
        <dl className="space-y-2">
          {fields.map((field) => (
            <div key={field.id} className="flex min-w-0 gap-2 text-sm">
              <dt
                className={cn('shrink-0 font-semibold tracking-wide uppercase', variant.metaLabel)}
                style={themeStyles.heading}
              >
                {field.label || t('modules.customSection.fieldNameLabel')}
              </dt>
              <dd
                className={cn('min-w-0 flex-1 break-words', variant.metaValue)}
                style={themeStyles.text}
              >
                {field.value || (
                  <span className="print:hidden">
                    {t('modules.customSection.fieldValuePlaceholder')}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      ) : hasText ? (
        <p
          className={cn('text-sm break-words whitespace-pre-wrap', variant.metaValue)}
          style={themeStyles.text}
        >
          {text}
        </p>
      ) : hasItems ? (
        <ul className="space-y-2">
          {items.map((item, index) => (
            <li
              key={`${index}-${item}`}
              data-print-avoid-break="true"
              className="flex min-w-0 gap-2"
            >
              <span
                className={cn('mt-[0.4rem] h-1.5 w-1.5 shrink-0 rounded-full', variant.bullet)}
                style={accentBulletStyle}
              />
              <span
                className={cn('min-w-0 flex-1 break-words', variant.metaValue)}
                style={themeStyles.text}
              >
                {item}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p
          className={cn('text-slate-500 print:hidden', variant.metaValue)}
          style={themeStyles.muted}
        >
          {t('modules.customSection.empty')}
        </p>
      )}
    </SectionContainer>
  );
};
