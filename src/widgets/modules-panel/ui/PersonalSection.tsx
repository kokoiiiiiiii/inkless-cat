import type { ResumeData, ResumePersonal, ResumePersonalExtra } from '@entities/resume';
import { AIEnhancementAction } from '@features/ai-resume-enhancement';
import { type PersonalSettings } from '@features/edit-module';
import type { SectionFocusHandler } from '@features/modules-panel';
import { useI18n } from '@shared/i18n';
import { memo, useId } from 'react';

import {
  cardClass,
  dangerButtonClass,
  inputClass,
  labelClass,
  labelTextClass,
  subtleButtonClass,
  textareaClass,
} from './constants';
import PhotoUpload from './PhotoUpload';

type PersonalSectionProps = {
  personal: ResumePersonal;
  settings: PersonalSettings;
  onChange: (field: Exclude<keyof ResumeData['personal'], 'extras'>, value: string) => void;
  notifyFocus: SectionFocusHandler;
  sectionRef?: (node: HTMLElement | null) => void;
  onExtraAdd: () => void;
  onExtraChange: (id: string, key: keyof ResumePersonalExtra, value: string) => void;
  onExtraRemove: (id: string) => void;
  onSettingChange: <Key extends keyof PersonalSettings>(
    key: Key,
    value: PersonalSettings[Key],
  ) => void;
  validateStudioFields?: boolean;
};

const PersonalSection = memo(
  ({
    personal,
    settings,
    onChange,
    notifyFocus,
    sectionRef,
    onExtraAdd,
    onExtraChange,
    onExtraRemove,
    onSettingChange,
    validateStudioFields = false,
  }: PersonalSectionProps) => {
    const { t } = useI18n();
    const summaryId = useId();
    const emailErrorId = useId();
    const extras = Array.isArray(personal.extras) ? personal.extras : [];
    const showPhoto = settings.showPhoto !== false;
    const photoSize = Math.max(80, Math.min(settings.photoSize ?? 120, 260));
    const photoPosition = settings.photoPosition === 'left' ? 'left' : 'right';
    const emailLabel = typeof personal.emailLabel === 'string' ? personal.emailLabel : undefined;
    const phoneLabel = typeof personal.phoneLabel === 'string' ? personal.phoneLabel : undefined;
    const locationLabel =
      typeof personal.locationLabel === 'string' ? personal.locationLabel : undefined;
    const contactCards = [
      {
        id: 'email',
        labelKey: 'emailLabel',
        valueKey: 'email',
        labelValue: emailLabel ?? t('modules.personal.fields.email.label'),
        value: personal.email || '',
        valuePlaceholder: t('modules.personal.fields.email.placeholder'),
        inputType: 'email',
      },
      {
        id: 'phone',
        labelKey: 'phoneLabel',
        valueKey: 'phone',
        labelValue: phoneLabel ?? t('modules.personal.fields.phone.label'),
        value: personal.phone || '',
        valuePlaceholder: t('modules.personal.fields.phone.placeholder'),
        inputType: 'text',
      },
      {
        id: 'location',
        labelKey: 'locationLabel',
        valueKey: 'location',
        labelValue: locationLabel ?? t('modules.personal.fields.location.label'),
        value: personal.location || '',
        valuePlaceholder: t('modules.personal.fields.location.placeholder'),
        inputType: 'text',
      },
    ] as const;
    const emailInvalid =
      validateStudioFields &&
      Boolean(personal.email) &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personal.email ?? '');

    return (
      <section ref={sectionRef} className="pc-personal-module space-y-4">
        <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            {t('modules.personal.title')}
          </h3>
        </header>
        <div className={cardClass}>
          <div className="pc-personal-layout space-y-6 lg:grid lg:grid-cols-[minmax(0,1fr)_260px] lg:items-start lg:gap-8">
            <div className="pc-personal-fields space-y-4">
              <label className={labelClass}>
                <span className={labelTextClass}>
                  {t('modules.personal.fields.fullName.label')}
                </span>
                <input
                  className={inputClass}
                  type="text"
                  value={personal.fullName ?? ''}
                  placeholder={t('modules.personal.fields.fullName.placeholder')}
                  onChange={(event) => onChange('fullName', event.target.value)}
                  onFocus={() => notifyFocus('personal', 'personal')}
                />
              </label>
              <label className={labelClass}>
                <span className={labelTextClass}>{t('modules.personal.fields.title.label')}</span>
                <input
                  className={inputClass}
                  type="text"
                  value={personal.title ?? ''}
                  placeholder={t('modules.personal.fields.title.placeholder')}
                  onChange={(event) => onChange('title', event.target.value)}
                  onFocus={() => notifyFocus('personal', 'personal')}
                />
              </label>
              <div className={labelClass} data-studio-summary>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor={summaryId} className={labelTextClass}>
                    {t('modules.personal.fields.summary.label')}
                  </label>
                  <AIEnhancementAction target={{ kind: 'personal-summary' }} />
                </div>
                <textarea
                  id={summaryId}
                  className={textareaClass}
                  value={personal.summary ?? ''}
                  placeholder={t('modules.personal.fields.summary.placeholder')}
                  onChange={(event) => onChange('summary', event.target.value)}
                  onFocus={() => notifyFocus('summary', 'summary')}
                />
              </div>
            </div>
            <div className="pc-personal-photo flex flex-col gap-4 lg:w-[260px] lg:shrink-0">
              {showPhoto && (
                <div className="self-center lg:self-stretch">
                  <PhotoUpload
                    value={personal.photo}
                    candidateName={personal.fullName}
                    onChange={(value) => onChange('photo', value)}
                    onFocus={() => notifyFocus('personal', 'personal')}
                    size={photoSize}
                  />
                </div>
              )}
              <div className="w-full space-y-3 rounded-2xl border border-slate-200/60 bg-white/80 p-4 text-left text-xs font-semibold text-slate-500 dark:border-slate-700/60 dark:bg-slate-900/60 dark:text-slate-400">
                <label className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span>{t('modules.personal.photo.show')}</span>
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-brand-500"
                    checked={showPhoto}
                    onChange={(event) => onSettingChange('showPhoto', event.target.checked)}
                  />
                </label>
                <label className="flex flex-col gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {t('modules.personal.photo.size', { size: photoSize })}
                  <input
                    type="range"
                    min="96"
                    max="240"
                    step="4"
                    value={photoSize}
                    onChange={(event) => onSettingChange('photoSize', Number(event.target.value))}
                  />
                </label>
                <div className="space-y-2">
                  <span>{t('modules.personal.photo.position')}</span>
                  <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    <label className="flex items-center gap-1">
                      <input
                        type="radio"
                        name="photo-position"
                        value="left"
                        checked={photoPosition === 'left'}
                        onChange={() => onSettingChange('photoPosition', 'left')}
                      />
                      {t('modules.personal.photo.left')}
                    </label>
                    <label className="flex items-center gap-1">
                      <input
                        type="radio"
                        name="photo-position"
                        value="right"
                        checked={photoPosition === 'right'}
                        onChange={() => onSettingChange('photoPosition', 'right')}
                      />
                      {t('modules.personal.photo.right')}
                    </label>
                  </div>
                </div>
              </div>
              <div className="rounded-2xl border border-dashed border-slate-300/60 bg-white/70 p-4 text-[11px] leading-relaxed text-slate-500 dark:border-slate-700/60 dark:bg-slate-900/50 dark:text-slate-300">
                <h4 className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-200">
                  {t('modules.personal.photo.tipsTitle')}
                </h4>
                <ul className="space-y-2">
                  {(['tip1', 'tip2', 'tip3'] as const).map((tip) => (
                    <li key={tip}>{t(`modules.personal.photo.tips.${tip}`)}</li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="pc-personal-extras space-y-3 lg:col-span-2">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span className={labelTextClass}>{t('modules.personal.extras.title')}</span>
                <button type="button" className={subtleButtonClass} onClick={onExtraAdd}>
                  {t('modules.personal.extras.add')}
                </button>
              </div>
              <div className="space-y-3">
                <div className="space-y-3 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
                  {contactCards.map((contact) => (
                    <div
                      key={contact.id}
                      className="rounded-xl border border-slate-200/60 bg-white/80 p-3 shadow-xs dark:border-slate-700/60 dark:bg-slate-900/60"
                    >
                      <div className="grid gap-3 md:grid-cols-2">
                        <label className={labelClass}>
                          <span className={labelTextClass}>
                            {t('modules.personal.extras.label.label')}
                          </span>
                          <input
                            className={inputClass}
                            type="text"
                            value={contact.labelValue}
                            placeholder={t('modules.personal.extras.label.placeholder')}
                            onChange={(event) => onChange(contact.labelKey, event.target.value)}
                            onFocus={() => notifyFocus('personal', contact.id)}
                          />
                        </label>
                        <label className={labelClass}>
                          <span className={labelTextClass}>
                            {t('modules.personal.extras.value.label')}
                          </span>
                          <input
                            className={inputClass}
                            type={contact.inputType}
                            value={contact.value}
                            placeholder={contact.valuePlaceholder}
                            onChange={(event) => onChange(contact.valueKey, event.target.value)}
                            onFocus={() => notifyFocus('personal', contact.id)}
                            aria-invalid={contact.id === 'email' && emailInvalid ? true : undefined}
                            aria-describedby={
                              contact.id === 'email' && emailInvalid ? emailErrorId : undefined
                            }
                          />
                          {contact.id === 'email' && emailInvalid && (
                            <span
                              id={emailErrorId}
                              className="pc-field-error"
                              data-testid="pc-email-error"
                            >
                              {t('editor.pcStudio.emailInvalid')}
                            </span>
                          )}
                        </label>
                      </div>
                      <div className="mt-2 flex justify-end">
                        <button
                          type="button"
                          className={dangerButtonClass}
                          onClick={() => {
                            onChange(contact.valueKey, '');
                            onChange(contact.labelKey, '');
                          }}
                        >
                          {t('modules.actions.delete')}
                        </button>
                      </div>
                    </div>
                  ))}
                  {extras.map((extra) => (
                    <div
                      key={extra.id}
                      className="rounded-xl border border-slate-200/60 bg-white/80 p-3 shadow-xs dark:border-slate-700/60 dark:bg-slate-900/60"
                    >
                      <div className="grid gap-3 md:grid-cols-2">
                        <label className={labelClass}>
                          <span className={labelTextClass}>
                            {t('modules.personal.extras.label.label')}
                          </span>
                          <input
                            className={inputClass}
                            type="text"
                            value={extra.label || ''}
                            placeholder={t('modules.personal.extras.label.placeholder')}
                            onChange={(event) =>
                              onExtraChange(extra.id, 'label', event.target.value)
                            }
                            onFocus={() => notifyFocus('personal', `extra-${extra.id}`)}
                          />
                        </label>
                        <label className={labelClass}>
                          <span className={labelTextClass}>
                            {t('modules.personal.extras.value.label')}
                          </span>
                          <input
                            className={inputClass}
                            type="text"
                            value={extra.value || ''}
                            placeholder={t('modules.personal.extras.value.placeholder')}
                            onChange={(event) =>
                              onExtraChange(extra.id, 'value', event.target.value)
                            }
                            onFocus={() => notifyFocus('personal', `extra-${extra.id}`)}
                          />
                        </label>
                      </div>
                      <div className="mt-2 flex justify-end">
                        <button
                          type="button"
                          className={dangerButtonClass}
                          onClick={() => onExtraRemove(extra.id)}
                        >
                          {t('modules.actions.delete')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                {extras.length === 0 && (
                  <p className="rounded-xl border border-dashed border-slate-300/60 bg-white/60 px-3 py-4 text-xs text-slate-500 dark:border-slate-700/70 dark:bg-slate-900/60 dark:text-slate-400">
                    {t('modules.personal.extras.empty')}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  },
);

PersonalSection.displayName = 'PersonalSection';

export default PersonalSection;
