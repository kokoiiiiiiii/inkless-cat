import { sectionDefinitions, type StandardSectionKey } from '@entities/module';
import { AIEnhancementAction } from '@features/ai-resume-enhancement';
import type { ResumeSectionItem } from '@features/edit-module';
import type { SectionFocusHandler } from '@features/modules-panel';
import { type Locale, useI18n } from '@shared/i18n';
import { StudioIcon } from '@shared/ui/icons';
import { memo, type ReactNode, useId } from 'react';

import {
  cardClass,
  dangerButtonClass,
  emptyStateClass,
  inputClass,
  labelClass,
  labelMap,
  labelTextClass,
  subtleButtonClass,
  textareaClass,
} from './constants';
import { ListTextarea } from './ListTextarea';
import styles from './PCStudioSection.module.css';
import type { FieldHelpers, SectionPresentation } from './sectionFieldRenderers';
import { renderSectionFields } from './sectionFieldRenderers';

type ResumeSectionProps = {
  sectionKey: StandardSectionKey;
  items: ResumeSectionItem[];
  onAddItem: (sectionKey: StandardSectionKey) => void;
  onRemoveItem: (sectionKey: StandardSectionKey, index: number) => void;
  onFieldChange: (
    sectionKey: StandardSectionKey,
    index: number,
    field: string,
    value: string,
  ) => void;
  onListChange: (
    sectionKey: StandardSectionKey,
    index: number,
    field: string,
    value: string,
  ) => boolean | void;
  notifyFocus: SectionFocusHandler;
  stableFieldIdentity?: boolean;
  presentation?: SectionPresentation;
  sectionRef?: (node: HTMLElement | null) => void;
};

const toStringValue = (value: unknown): string => (typeof value === 'string' ? value : '');

const parseStringList = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.map((entry) => (typeof entry === 'string' ? entry.trim() : '')).filter(Boolean)
    : [];

const formatLineCount = (count: number, locale: Locale): string =>
  locale === 'en' ? `${count} ${count === 1 ? 'line' : 'lines'}` : `${count} 行`;

const formatSkillCount = (count: number, locale: Locale): string =>
  locale === 'en' ? `${count} ${count === 1 ? 'skill' : 'skills'}` : `${count} 项`;

const formatItemSummary = (
  sectionKey: StandardSectionKey,
  item: ResumeSectionItem,
  index: number,
): { title: string; skillCount: number | null } => {
  const joinNonEmpty = (...fields: string[]) =>
    fields
      .map((field) => toStringValue(item[field]).trim())
      .filter(Boolean)
      .join(' · ');

  let derived = '';
  let skillCount: number | null = null;

  switch (sectionKey) {
    case 'experience': {
      derived = joinNonEmpty('company', 'role');
      break;
    }
    case 'projects': {
      derived = joinNonEmpty('name', 'role');
      break;
    }
    case 'education': {
      derived = joinNonEmpty('school', 'degree');
      break;
    }
    case 'skills': {
      derived = joinNonEmpty('title');
      skillCount = parseStringList(item.items).length;
      break;
    }
    case 'awards': {
      derived = joinNonEmpty('name', 'issuer');
      break;
    }
    case 'languages': {
      derived = joinNonEmpty('name', 'level');
      break;
    }
    case 'socials': {
      derived = joinNonEmpty('label');
      break;
    }
    case 'interests': {
      derived = joinNonEmpty('name');
      break;
    }
  }

  return {
    title: derived || `#${index + 1}`,
    skillCount,
  };
};

type FieldHelperFactoryProps = {
  sectionKey: StandardSectionKey;
  item: ResumeSectionItem;
  index: number;
  itemId: string;
  defaultFocusId: string;
  fieldDomIdPrefix: string;
  presentation: SectionPresentation;
  locale: Locale;
  liveSyncNote: string;
  formatCharacterCount: (count: number) => string;
  notifyFocus: SectionFocusHandler;
  stableFieldIdentity: boolean;
  onFieldChange: ResumeSectionProps['onFieldChange'];
  onListChange: ResumeSectionProps['onListChange'];
  resolveLabel: (field: string) => string;
  placeholder: (field: string, fallback: string) => string;
};

type FieldLabelProps = { label: string; children: ReactNode; action?: ReactNode };

const FieldLabel = ({ label, children, action }: FieldLabelProps) =>
  action ? (
    <div className={labelClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={labelTextClass}>{label}</span>
        {action}
      </div>
      {children}
    </div>
  ) : (
    <label className={labelClass}>
      <span className={labelTextClass}>{label}</span>
      {children}
    </label>
  );

const createFieldHelpers = ({
  sectionKey,
  item,
  index,
  itemId,
  defaultFocusId,
  fieldDomIdPrefix,
  presentation,
  locale,
  liveSyncNote,
  formatCharacterCount,
  notifyFocus,
  stableFieldIdentity,
  onFieldChange,
  onListChange,
  resolveLabel,
  placeholder,
}: FieldHelperFactoryProps): FieldHelpers => {
  const isStudio = presentation === 'pc-studio';

  const handleFocus = (field: string, focusId?: string) => () => {
    if (stableFieldIdentity) {
      notifyFocus(sectionKey, focusId ?? defaultFocusId, `${sectionKey}.${itemId}.${field}`);
      return;
    }
    notifyFocus(sectionKey, focusId ?? defaultFocusId);
  };

  const getEnhancementAction: FieldHelpers['action'] = (field) => {
    if (sectionKey === 'experience' && field === 'highlights') {
      return <AIEnhancementAction target={{ kind: 'experience-highlights', itemId }} />;
    }
    if (sectionKey === 'projects' && field === 'summary') {
      return <AIEnhancementAction target={{ kind: 'project-summary', itemId }} />;
    }
    return null;
  };

  const input: FieldHelpers['input'] = (field, options = {}) => {
    if (isStudio) {
      return (
        <label className={styles.field}>
          <span className={styles.fieldLabel}>{resolveLabel(field)}</span>
          <input
            className={styles.input}
            type="text"
            value={toStringValue(item[field])}
            placeholder={options.placeholder ?? ''}
            data-studio-field-id={
              stableFieldIdentity ? `${sectionKey}.${itemId}.${field}` : undefined
            }
            onChange={(event) => onFieldChange(sectionKey, index, field, event.target.value)}
            onFocus={handleFocus(field, options.focusId)}
          />
        </label>
      );
    }

    return (
      <FieldLabel label={resolveLabel(field)}>
        <input
          className={inputClass}
          type="text"
          value={toStringValue(item[field])}
          placeholder={options.placeholder ?? ''}
          data-studio-field-id={
            stableFieldIdentity ? `${sectionKey}.${itemId}.${field}` : undefined
          }
          onChange={(event) => onFieldChange(sectionKey, index, field, event.target.value)}
          onFocus={handleFocus(field, options.focusId)}
        />
      </FieldLabel>
    );
  };

  const textarea: FieldHelpers['textarea'] = (field, options = {}) => {
    const value = toStringValue(item[field]);
    const label = resolveLabel(field);

    if (isStudio) {
      const domId = `${fieldDomIdPrefix}-${itemId}-${field}`;
      const countText = formatCharacterCount([...value].length);
      return (
        <div className={styles.richCard}>
          <div className={styles.richCardHeader}>
            <div className={styles.richCardTitle}>
              <label htmlFor={domId}>{label}</label>
              {options.placeholder && <p>{options.placeholder}</p>}
            </div>
            <div className={styles.richCardActions}>
              <output className={styles.richCardCount}>{countText}</output>
              {options.action}
            </div>
          </div>
          <textarea
            id={domId}
            className={styles.richTextarea}
            rows={options.rows ?? 3}
            value={value}
            placeholder={options.placeholder ?? ''}
            data-studio-field-id={
              stableFieldIdentity ? `${sectionKey}.${itemId}.${field}` : undefined
            }
            onChange={(event) => onFieldChange(sectionKey, index, field, event.target.value)}
            onFocus={handleFocus(field, options.focusId)}
          />
          <div className={styles.richCardFooter}>
            <span>{liveSyncNote}</span>
          </div>
        </div>
      );
    }

    return (
      <FieldLabel label={label} action={options.action}>
        <textarea
          className={textareaClass}
          aria-label={options.action ? label : undefined}
          rows={options.rows ?? 3}
          value={value}
          placeholder={options.placeholder ?? ''}
          data-studio-field-id={
            stableFieldIdentity ? `${sectionKey}.${itemId}.${field}` : undefined
          }
          onChange={(event) => onFieldChange(sectionKey, index, field, event.target.value)}
          onFocus={handleFocus(field, options.focusId)}
        />
      </FieldLabel>
    );
  };

  const list: FieldHelpers['list'] = (field, options = {}) => {
    const rawList = Array.isArray(item[field]) ? (item[field] as string[]).filter(Boolean) : [];
    const label = resolveLabel(field);

    if (isStudio) {
      const domId = `${fieldDomIdPrefix}-${itemId}-${field}`;
      const parsedChips = parseStringList(item[field]);
      const lineCount = options.previewChips ? parsedChips.length : rawList.length;
      const countText = formatLineCount(lineCount, locale);

      return (
        <div className={styles.richCard}>
          <div className={styles.richCardHeader}>
            <div className={styles.richCardTitle}>
              <label htmlFor={domId}>{label}</label>
              {options.placeholder && <p>{options.placeholder}</p>}
            </div>
            <div className={styles.richCardActions}>
              <output className={styles.richCardCount}>{countText}</output>
              {options.action}
            </div>
          </div>
          <ListTextarea
            id={domId}
            className={styles.richTextarea}
            rows={options.rows ?? 4}
            items={rawList}
            resetKey={`${sectionKey}:${itemId}:${field}`}
            placeholder={options.placeholder ?? ''}
            data-studio-field-id={
              stableFieldIdentity ? `${sectionKey}.${itemId}.${field}` : undefined
            }
            onValueChange={(value) => onListChange(sectionKey, index, field, value)}
            onFocus={handleFocus(field, options.focusId)}
          />
          {options.previewChips && parsedChips.length > 0 && (
            <ul className={styles.skillChips} aria-label={label}>
              {parsedChips.map((chip, chipIndex) => (
                <li key={`${chipIndex}-${chip}`} className={styles.skillChip}>
                  {chip}
                </li>
              ))}
            </ul>
          )}
          <div className={styles.richCardFooter}>
            <span>{liveSyncNote}</span>
          </div>
        </div>
      );
    }

    return (
      <FieldLabel label={label} action={options.action}>
        <ListTextarea
          className={textareaClass}
          aria-label={options.action ? label : undefined}
          rows={options.rows ?? 4}
          items={rawList}
          resetKey={`${sectionKey}:${itemId}:${field}`}
          placeholder={options.placeholder ?? ''}
          data-studio-field-id={
            stableFieldIdentity ? `${sectionKey}.${itemId}.${field}` : undefined
          }
          onValueChange={(value) => onListChange(sectionKey, index, field, value)}
          onFocus={handleFocus(field, options.focusId)}
        />
      </FieldLabel>
    );
  };

  return {
    input,
    textarea,
    list,
    placeholder,
    action: getEnhancementAction,
    itemId,
  };
};

const ResumeSection = memo(
  ({
    sectionKey,
    items,
    onAddItem,
    onRemoveItem,
    onFieldChange,
    onListChange,
    notifyFocus,
    stableFieldIdentity = false,
    presentation = 'standard',
    sectionRef,
  }: ResumeSectionProps) => {
    const { t, locale } = useI18n();
    const fieldDomIdPrefix = useId();
    const isStudio = presentation === 'pc-studio';

    const resolveFocusId = (item: ResumeSectionItem, fallback: string): string => {
      return typeof item.id === 'string' && item.id.trim().length > 0 ? item.id : fallback;
    };

    const resolveLabel = (field: string) => {
      if (isStudio) {
        if (sectionKey === 'experience' && field === 'highlights') {
          return t('editor.pcStudio.experienceHighlights');
        }
        if (sectionKey === 'projects' && field === 'summary') {
          return t('editor.pcStudio.projectSummary');
        }
        if (sectionKey === 'projects' && field === 'highlights') {
          return t('editor.pcStudio.projectHighlights');
        }
      }
      const key = labelMap[field];
      if (!key) return field;
      const value = t(key);
      return value === key ? field : value;
    };

    const resolvePlaceholder = (section: string, field: string, fallback: string) => {
      const key = `modules.resume.placeholders.${section}.${field}`;
      const value = t(key);
      return value === key ? fallback : value;
    };

    const titleKey = sectionDefinitions[sectionKey]?.titleKey;
    const titleValue = titleKey ? t(titleKey) : '';
    const resolvedTitle =
      titleKey && titleValue !== titleKey && titleValue.trim().length > 0 ? titleValue : sectionKey;

    const liveSyncNote = t('editor.pcStudio.personalHelp');
    const formatCharacterCount = (count: number) => t('editor.pcStudio.characterCount', { count });

    if (isStudio) {
      return (
        <section ref={sectionRef} className={styles.root} data-studio-presentation="pc-studio">
          <header className={styles.sectionHeader}>
            <div className={styles.sectionTitleRow}>
              <h3 className={styles.sectionTitle}>{resolvedTitle}</h3>
              <span className={styles.countBadge} data-testid={`pc-section-count-${sectionKey}`}>
                {items.length}
              </span>
            </div>
            <button
              type="button"
              className={styles.addButton}
              onClick={() => onAddItem(sectionKey)}
            >
              <StudioIcon name="plus" size={14} />
              <span>{t('modules.resume.add')}</span>
            </button>
          </header>

          {items.length === 0 ? (
            <p className={styles.emptyState}>{t('modules.resume.empty')}</p>
          ) : (
            <div className={styles.itemList}>
              {items.map((item, index) => {
                const itemId = resolveFocusId(item, `${sectionKey}-${index}`);
                const defaultFocusId = resolveFocusId(item, sectionKey);
                const placeholder = (field: string, fallback: string) =>
                  resolvePlaceholder(sectionKey, field, fallback);
                const helpers = createFieldHelpers({
                  sectionKey,
                  item,
                  index,
                  itemId,
                  defaultFocusId,
                  fieldDomIdPrefix,
                  presentation,
                  locale,
                  liveSyncNote,
                  formatCharacterCount,
                  notifyFocus,
                  stableFieldIdentity,
                  onFieldChange,
                  onListChange,
                  resolveLabel,
                  placeholder,
                });
                const sectionFields = renderSectionFields(sectionKey, helpers, presentation);
                const { title: summaryTitle, skillCount } = formatItemSummary(
                  sectionKey,
                  item,
                  index,
                );
                const indexPill = `#${String(index + 1).padStart(2, '0')}`;

                return (
                  <article key={itemId} className={styles.itemCard} data-studio-item-id={itemId}>
                    <div className={styles.itemHeader}>
                      <div className={styles.itemHeaderLeft}>
                        <span className={styles.indexPill}>{indexPill}</span>
                        <strong className={styles.itemSummary}>{summaryTitle}</strong>
                        {skillCount !== null && (
                          <span className={styles.skillCountPill}>
                            {formatSkillCount(skillCount, locale)}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className={styles.deleteButton}
                        onClick={() => onRemoveItem(sectionKey, index)}
                      >
                        {t('modules.actions.delete')}
                      </button>
                    </div>
                    {sectionFields && <div className={styles.itemFields}>{sectionFields}</div>}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      );
    }

    return (
      <section ref={sectionRef} className="space-y-4">
        <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            {resolvedTitle}
          </h3>
          <button type="button" className={subtleButtonClass} onClick={() => onAddItem(sectionKey)}>
            {t('modules.resume.add')}
          </button>
        </header>
        {items.length === 0 ? (
          <p className={emptyStateClass}>{t('modules.resume.empty')}</p>
        ) : (
          items.map((item, index) => {
            const itemId = resolveFocusId(item, `${sectionKey}-${index}`);
            const defaultFocusId = resolveFocusId(item, sectionKey);
            const placeholder = (field: string, fallback: string) =>
              resolvePlaceholder(sectionKey, field, fallback);
            const helpers = createFieldHelpers({
              sectionKey,
              item,
              index,
              itemId,
              defaultFocusId,
              fieldDomIdPrefix,
              presentation,
              locale,
              liveSyncNote,
              formatCharacterCount,
              notifyFocus,
              stableFieldIdentity,
              onFieldChange,
              onListChange,
              resolveLabel,
              placeholder,
            });
            const sectionFields = renderSectionFields(sectionKey, helpers, presentation);
            return (
              <div key={itemId} className={cardClass}>
                {sectionFields && <div className="grid gap-4">{sectionFields}</div>}
                <footer className="flex justify-end pt-2">
                  <button
                    type="button"
                    className={dangerButtonClass}
                    onClick={() => onRemoveItem(sectionKey, index)}
                  >
                    {t('modules.actions.delete')}
                  </button>
                </footer>
              </div>
            );
          })
        )}
      </section>
    );
  },
);

ResumeSection.displayName = 'ResumeSection';

export default ResumeSection;
