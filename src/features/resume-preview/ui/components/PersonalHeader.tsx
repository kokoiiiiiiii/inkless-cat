import type { ResumeData } from '@entities/resume';
import { useI18n } from '@shared/i18n';
import { normalizePhotoDataUrl } from '@shared/lib/urls';
import type { CSSProperties } from 'react';

import { cn } from '../../lib/cn';
import type { ThemeStyles, VariantConfig } from '../../lib/variants';
import type { RegisterSectionRef } from '../../model/useResumePreviewState';
import { SectionContainer } from './SectionContainer';

type ContactItem = {
  id: string;
  label: string;
  value: string;
};

type PersonalSettingsState = {
  showPhoto: boolean;
  photoSize: number;
  photoPosition: 'left' | 'right';
  shouldShowPhoto: boolean;
};

type PersonalHeaderProps = {
  personal: NonNullable<ResumeData['personal']>;
  contactItems: ContactItem[];
  personalSettings: PersonalSettingsState;
  variant: VariantConfig;
  themeStyles: ThemeStyles;
  accentStyle?: CSSProperties;
  resolvedAccent?: string;
  registerSectionRef?: RegisterSectionRef;
};

export const PersonalHeader = ({
  personal,
  contactItems,
  personalSettings,
  variant,
  themeStyles,
  accentStyle,
  resolvedAccent,
  registerSectionRef,
}: PersonalHeaderProps) => {
  const { t } = useI18n();
  const { photoSize, photoPosition, shouldShowPhoto } = personalSettings;
  const photoSource = normalizePhotoDataUrl(personal.photo);
  const fullName = personal.fullName?.trim();
  const title = personal.title?.trim();
  const hasName = Boolean(fullName);
  const hasTitle = Boolean(title);

  const handleSectionRef = (node: HTMLDivElement | null) => {
    registerSectionRef?.('personal', '__section__', node);
  };

  return (
    <div
      ref={handleSectionRef}
      className={cn('flex min-w-0 flex-col gap-6 pb-6', variant.divider)}
      style={themeStyles.divider}
    >
      <div className="flex min-w-0 flex-col gap-6">
        <div
          className={cn(
            'flex min-w-0 flex-col gap-4 sm:items-center sm:justify-between sm:gap-6 print:items-center print:justify-between',
            shouldShowPhoto
              ? photoPosition === 'left'
                ? 'sm:flex-row-reverse print:flex-row-reverse'
                : 'sm:flex-row print:flex-row'
              : 'sm:flex-row print:flex-row',
          )}
        >
          <div className="min-w-0 space-y-2 sm:flex-1">
            <h1
              className={cn(
                'text-3xl font-semibold tracking-tight break-words',
                variant.heading,
                !hasName && 'italic opacity-45 print:hidden',
              )}
              style={themeStyles.heading}
              data-placeholder={hasName ? undefined : 'true'}
            >
              {hasName ? fullName : t('preview.nameFallback')}
            </h1>
            <p
              className={cn(
                'text-base font-medium break-words',
                variant.subheading,
                !hasTitle && 'italic opacity-45 print:hidden',
              )}
              style={themeStyles.subheading}
              data-placeholder={hasTitle ? undefined : 'true'}
            >
              {hasTitle ? title : t('preview.titleFallback')}
            </p>
          </div>
          {shouldShowPhoto && photoSource && (
            <img
              src={photoSource}
              alt={t('preview.candidatePhoto')}
              loading="eager"
              decoding="sync"
              className="shrink-0 rounded-3xl object-cover shadow-lg ring-4 shadow-slate-300/30 ring-slate-200/50 dark:ring-slate-700/40 print:border print:border-slate-200 print:shadow-none print:ring-0"
              style={{
                width: `${photoSize}px`,
                height: `${photoSize}px`,
                boxShadow:
                  accentStyle && resolvedAccent ? `0 18px 40px -22px ${resolvedAccent}` : undefined,
              }}
            />
          )}
        </div>
        {contactItems.length > 0 && (
          <div className={cn('min-w-0 text-sm', variant.metaWrapper)} style={themeStyles.muted}>
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 print:grid-cols-2">
              {contactItems.map((item) => (
                <div
                  key={item.id}
                  ref={(node) => {
                    registerSectionRef?.('personal', item.id, node);
                  }}
                  className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2"
                >
                  <dt
                    className={cn('shrink-0 font-medium', variant.metaLabel)}
                    style={themeStyles.heading}
                  >
                    {item.label}
                  </dt>
                  <dd
                    className={cn('min-w-0 break-words', variant.metaValue)}
                    style={themeStyles.text}
                  >
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
      {personal.summary && (
        <SectionContainer
          title={t('preview.personalSummary')}
          sectionKey="summary"
          registerSectionRef={registerSectionRef}
          accentStyle={accentStyle}
          variant={variant}
          headingStyle={themeStyles.heading}
        >
          <p
            className={cn('text-base leading-7 break-words whitespace-pre-wrap', variant.metaValue)}
            style={themeStyles.text}
          >
            {personal.summary}
          </p>
        </SectionContainer>
      )}
    </div>
  );
};
