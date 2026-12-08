import type {
  ResumeCustomField,
  ResumeCustomSection,
  ResumeCustomSectionMode,
} from '@entities/resume';
import type { SectionFocusHandler } from '@features/modules-panel';
import { useI18n } from '@shared/i18n';
import { StudioIcon } from '@shared/ui/icons';
import { memo, useId } from 'react';

import {
  cardClass,
  customModeOptions,
  dangerButtonClass,
  inputClass,
  labelClass,
  labelTextClass,
  subtleButtonClass,
  textareaClass,
} from './constants';
import { ListTextarea } from './ListTextarea';
import styles from './PCStudioSection.module.css';
import type { SectionPresentation } from './sectionFieldRenderers';

type CustomSectionEditorProps = {
  sectionKey: string;
  section: ResumeCustomSection;
  onTitleChange: (sectionId: string, value: string) => void;
  onModeChange: (sectionId: string, mode: ResumeCustomSection['mode']) => void;
  onItemsChange: (sectionId: string, value: string) => void;
  onFieldChange: (
    sectionId: string,
    fieldId: string,
    key: keyof ResumeCustomField,
    value: string,
  ) => void;
  onFieldAdd: (sectionId: string) => void;
  onFieldRemove: (sectionId: string, fieldId: string) => void;
  onTextChange: (sectionId: string, value: string) => void;
  onRemove: (sectionId: string) => void;
  notifyFocus: SectionFocusHandler;
  stableFieldIdentity?: boolean;
  presentation?: SectionPresentation;
  sectionRef?: (node: HTMLElement | null) => void;
};

const CustomSectionEditor = memo(
  ({
    sectionKey,
    section,
    onTitleChange,
    onModeChange,
    onItemsChange,
    onFieldChange,
    onFieldAdd,
    onFieldRemove,
    onTextChange,
    onRemove,
    notifyFocus,
    stableFieldIdentity = false,
    presentation = 'standard',
    sectionRef,
  }: CustomSectionEditorProps) => {
    const { t, locale } = useI18n();
    const listFieldId = useId();
    const textFieldId = useId();
    const mode: ResumeCustomSectionMode = section.mode ?? 'list';
    const itemsArray = Array.isArray(section.items) ? section.items : [];
    const fieldsValue = Array.isArray(section.fields) ? section.fields : [];
    const textValue = typeof section.text === 'string' ? section.text : '';
    const fallbackTitle = section.title || t('modules.customSection.defaultTitle');
    const isStudio = presentation === 'pc-studio';

    const notifyFieldFocus = (itemKey: string, fieldPath: string) => {
      if (stableFieldIdentity) {
        notifyFocus(sectionKey, itemKey, fieldPath);
        return;
      }
      notifyFocus(sectionKey, itemKey);
    };

    const handleDeleteModule = () => {
      const shouldRemove =
        typeof globalThis === 'undefined' ||
        globalThis.confirm(
          t('modules.customSection.confirmDelete', {
            name: section.title || t('modules.customSection.untitled'),
          }),
        );
      if (shouldRemove) {
        onRemove?.(section.id);
      }
    };

    if (isStudio) {
      const nonEmptyItemCount = itemsArray.filter(Boolean).length;
      const listCountText =
        locale === 'en'
          ? `${nonEmptyItemCount} ${nonEmptyItemCount === 1 ? 'line' : 'lines'}`
          : `${nonEmptyItemCount} 行`;
      const textCountText = t('editor.pcStudio.characterCount', {
        count: [...textValue].length,
      });

      return (
        <section ref={sectionRef} className={styles.root} data-studio-presentation="pc-studio">
          <header className={styles.sectionHeader}>
            <div className={styles.sectionTitleRow}>
              <h3 className={styles.sectionTitle}>{fallbackTitle}</h3>
            </div>
            <button
              type="button"
              className={styles.dangerOutlineButton}
              onClick={handleDeleteModule}
            >
              {t('modules.customSection.deleteModule')}
            </button>
          </header>

          <div className={styles.itemCard}>
            <div className={styles.grid2}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>{t('modules.customSection.nameLabel')}</span>
                <input
                  className={styles.input}
                  type="text"
                  value={section.title || ''}
                  placeholder={t('modules.customSection.namePlaceholder')}
                  data-studio-field-id={
                    stableFieldIdentity ? `customSections.${section.id}.title` : undefined
                  }
                  onChange={(event) => onTitleChange(section.id, event.target.value)}
                  onFocus={() => notifyFieldFocus(section.id, `customSections.${section.id}.title`)}
                />
              </label>

              <label className={styles.field}>
                <span className={styles.fieldLabel}>{t('modules.customSection.modeLabel')}</span>
                <select
                  className={styles.select}
                  value={mode}
                  data-studio-field-id={
                    stableFieldIdentity ? `customSections.${section.id}.mode` : undefined
                  }
                  onChange={(event) =>
                    onModeChange(section.id, event.target.value as ResumeCustomSectionMode)
                  }
                  onFocus={() => notifyFieldFocus(section.id, `customSections.${section.id}.mode`)}
                >
                  {customModeOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {t(option.labelKey)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {mode === 'list' && (
              <div className={styles.richCard}>
                <div className={styles.richCardHeader}>
                  <div className={styles.richCardTitle}>
                    <label htmlFor={listFieldId}>{t('modules.customSection.listLabel')}</label>
                    <p>{t('modules.customSection.listPlaceholder')}</p>
                  </div>
                  <div className={styles.richCardActions}>
                    <output className={styles.richCardCount}>{listCountText}</output>
                  </div>
                </div>
                <ListTextarea
                  id={listFieldId}
                  className={styles.richTextarea}
                  rows={4}
                  items={itemsArray}
                  resetKey={section.id}
                  placeholder={t('modules.customSection.listPlaceholder')}
                  data-studio-field-id={
                    stableFieldIdentity ? `customSections.${section.id}.items` : undefined
                  }
                  onValueChange={(value) => onItemsChange(section.id, value)}
                  onFocus={() => notifyFieldFocus(section.id, `customSections.${section.id}.items`)}
                />
                <div className={styles.richCardFooter}>
                  <span>{t('editor.pcStudio.personalHelp')}</span>
                </div>
              </div>
            )}

            {mode === 'fields' && (
              <div className={styles.subSection}>
                <div className={styles.subSectionHeader}>
                  <span className={styles.fieldLabel}>
                    {t('modules.customSection.fieldsLabel')}
                  </span>
                  <button
                    type="button"
                    className={styles.addSubButton}
                    onClick={() => onFieldAdd(section.id)}
                  >
                    <StudioIcon name="plus" size={13} />
                    <span>{t('modules.customSection.addField')}</span>
                  </button>
                </div>

                {fieldsValue.length === 0 ? (
                  <p className={styles.emptyState}>{t('modules.customSection.fieldsEmpty')}</p>
                ) : (
                  <div className={styles.nestedList}>
                    {fieldsValue.map((field, index) => (
                      <div key={field.id} className={styles.nestedCard}>
                        <div className={styles.nestedCardHeader}>
                          <div className={styles.itemHeaderLeft}>
                            <span className={styles.indexPill}>
                              #{String(index + 1).padStart(2, '0')}
                            </span>
                            <strong className={styles.itemSummary}>
                              {field.label?.trim() || `#${index + 1}`}
                            </strong>
                          </div>
                          <button
                            type="button"
                            className={styles.deleteButton}
                            onClick={() => onFieldRemove(section.id, field.id)}
                          >
                            {t('modules.customSection.removeField')}
                          </button>
                        </div>
                        <div className={styles.grid2}>
                          <label className={styles.field}>
                            <span className={styles.fieldLabel}>
                              {t('modules.customSection.fieldNameLabel')}
                            </span>
                            <input
                              className={styles.input}
                              type="text"
                              value={field.label || ''}
                              placeholder={t('modules.customSection.fieldNamePlaceholder')}
                              data-studio-field-id={
                                stableFieldIdentity
                                  ? `customSections.${section.id}.fields.${field.id}.label`
                                  : undefined
                              }
                              onChange={(event) =>
                                onFieldChange(section.id, field.id, 'label', event.target.value)
                              }
                              onFocus={() =>
                                notifyFieldFocus(
                                  field.id,
                                  `customSections.${section.id}.fields.${field.id}.label`,
                                )
                              }
                            />
                          </label>
                          <label className={styles.field}>
                            <span className={styles.fieldLabel}>
                              {t('modules.customSection.fieldValueLabel')}
                            </span>
                            <input
                              className={styles.input}
                              type="text"
                              value={field.value || ''}
                              placeholder={t('modules.customSection.fieldValuePlaceholder')}
                              data-studio-field-id={
                                stableFieldIdentity
                                  ? `customSections.${section.id}.fields.${field.id}.value`
                                  : undefined
                              }
                              onChange={(event) =>
                                onFieldChange(section.id, field.id, 'value', event.target.value)
                              }
                              onFocus={() =>
                                notifyFieldFocus(
                                  field.id,
                                  `customSections.${section.id}.fields.${field.id}.value`,
                                )
                              }
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {mode === 'text' && (
              <div className={styles.richCard}>
                <div className={styles.richCardHeader}>
                  <div className={styles.richCardTitle}>
                    <label htmlFor={textFieldId}>{t('modules.customSection.textLabel')}</label>
                    <p>{t('modules.customSection.textPlaceholder')}</p>
                  </div>
                  <div className={styles.richCardActions}>
                    <output className={styles.richCardCount}>{textCountText}</output>
                  </div>
                </div>
                <textarea
                  id={textFieldId}
                  className={styles.richTextarea}
                  rows={5}
                  value={textValue}
                  placeholder={t('modules.customSection.textPlaceholder')}
                  data-studio-field-id={
                    stableFieldIdentity ? `customSections.${section.id}.text` : undefined
                  }
                  onChange={(event) => onTextChange(section.id, event.target.value)}
                  onFocus={() => notifyFieldFocus(section.id, `customSections.${section.id}.text`)}
                />
                <div className={styles.richCardFooter}>
                  <span>{t('editor.pcStudio.personalHelp')}</span>
                </div>
              </div>
            )}
          </div>
        </section>
      );
    }

    return (
      <section ref={sectionRef} className="space-y-4">
        <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            {fallbackTitle}
          </h3>
          <button type="button" className={dangerButtonClass} onClick={handleDeleteModule}>
            {t('modules.customSection.deleteModule')}
          </button>
        </header>
        <div className={cardClass}>
          <div className="space-y-4">
            <label className={labelClass}>
              <span className={labelTextClass}>{t('modules.customSection.nameLabel')}</span>
              <input
                className={inputClass}
                type="text"
                value={section.title || ''}
                placeholder={t('modules.customSection.namePlaceholder')}
                data-studio-field-id={
                  stableFieldIdentity ? `customSections.${section.id}.title` : undefined
                }
                onChange={(event) => onTitleChange(section.id, event.target.value)}
                onFocus={() => notifyFieldFocus(section.id, `customSections.${section.id}.title`)}
              />
            </label>
            <label className={labelClass}>
              <span className={labelTextClass}>{t('modules.customSection.modeLabel')}</span>
              <select
                className={inputClass}
                value={mode}
                data-studio-field-id={
                  stableFieldIdentity ? `customSections.${section.id}.mode` : undefined
                }
                onChange={(event) =>
                  onModeChange(section.id, event.target.value as ResumeCustomSectionMode)
                }
                onFocus={() => notifyFieldFocus(section.id, `customSections.${section.id}.mode`)}
              >
                {customModeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {t(option.labelKey)}
                  </option>
                ))}
              </select>
            </label>
            {mode === 'list' && (
              <label className={labelClass}>
                <span className={labelTextClass}>{t('modules.customSection.listLabel')}</span>
                <ListTextarea
                  className={textareaClass}
                  rows={4}
                  items={itemsArray}
                  resetKey={section.id}
                  placeholder={t('modules.customSection.listPlaceholder')}
                  data-studio-field-id={
                    stableFieldIdentity ? `customSections.${section.id}.items` : undefined
                  }
                  onValueChange={(value) => onItemsChange(section.id, value)}
                  onFocus={() => notifyFieldFocus(section.id, `customSections.${section.id}.items`)}
                />
              </label>
            )}
            {mode === 'fields' && (
              <div className="space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className={labelTextClass}>{t('modules.customSection.fieldsLabel')}</span>
                  <button
                    type="button"
                    className={subtleButtonClass}
                    onClick={() => onFieldAdd(section.id)}
                  >
                    {t('modules.customSection.addField')}
                  </button>
                </div>
                {fieldsValue.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300/70 bg-white/60 px-3 py-4 text-sm text-slate-500 dark:border-slate-700/70 dark:bg-slate-900/60 dark:text-slate-400">
                    {t('modules.customSection.fieldsEmpty')}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {fieldsValue.map((field) => (
                      <div
                        key={field.id}
                        className="rounded-xl border border-slate-200/70 bg-white/80 p-3 shadow-xs dark:border-slate-700/60 dark:bg-slate-900/60"
                      >
                        <div className="flex flex-col gap-3 md:flex-row">
                          <label className={`${labelClass} md:flex-1`}>
                            <span className={labelTextClass}>
                              {t('modules.customSection.fieldNameLabel')}
                            </span>
                            <input
                              className={inputClass}
                              type="text"
                              value={field.label || ''}
                              placeholder={t('modules.customSection.fieldNamePlaceholder')}
                              data-studio-field-id={
                                stableFieldIdentity
                                  ? `customSections.${section.id}.fields.${field.id}.label`
                                  : undefined
                              }
                              onChange={(event) =>
                                onFieldChange(section.id, field.id, 'label', event.target.value)
                              }
                              onFocus={() =>
                                notifyFieldFocus(
                                  field.id,
                                  `customSections.${section.id}.fields.${field.id}.label`,
                                )
                              }
                            />
                          </label>
                          <label className={`${labelClass} md:flex-1`}>
                            <span className={labelTextClass}>
                              {t('modules.customSection.fieldValueLabel')}
                            </span>
                            <input
                              className={inputClass}
                              type="text"
                              value={field.value || ''}
                              placeholder={t('modules.customSection.fieldValuePlaceholder')}
                              data-studio-field-id={
                                stableFieldIdentity
                                  ? `customSections.${section.id}.fields.${field.id}.value`
                                  : undefined
                              }
                              onChange={(event) =>
                                onFieldChange(section.id, field.id, 'value', event.target.value)
                              }
                              onFocus={() =>
                                notifyFieldFocus(
                                  field.id,
                                  `customSections.${section.id}.fields.${field.id}.value`,
                                )
                              }
                            />
                          </label>
                        </div>
                        <div className="mt-3 flex justify-end">
                          <button
                            type="button"
                            className={dangerButtonClass}
                            onClick={() => onFieldRemove(section.id, field.id)}
                          >
                            {t('modules.customSection.removeField')}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            {mode === 'text' && (
              <label className={labelClass}>
                <span className={labelTextClass}>{t('modules.customSection.textLabel')}</span>
                <textarea
                  className={textareaClass}
                  rows={5}
                  value={textValue}
                  placeholder={t('modules.customSection.textPlaceholder')}
                  data-studio-field-id={
                    stableFieldIdentity ? `customSections.${section.id}.text` : undefined
                  }
                  onChange={(event) => onTextChange(section.id, event.target.value)}
                  onFocus={() => notifyFieldFocus(section.id, `customSections.${section.id}.text`)}
                />
              </label>
            )}
          </div>
        </div>
      </section>
    );
  },
);

CustomSectionEditor.displayName = 'CustomSectionEditor';

export default CustomSectionEditor;
