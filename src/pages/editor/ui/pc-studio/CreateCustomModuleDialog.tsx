/* eslint-disable tailwindcss/no-custom-classname -- PC Studio uses scoped CSS classes defined in pc-studio.css. */
import type { ResumeCustomSectionMode } from '@entities/resume';
import { useI18n } from '@shared/i18n';
import { acquireBodyScrollLock } from '@shared/lib/scrollLock';
import { StudioIcon, type StudioIconName } from '@shared/ui/icons';
import {
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

type CreateCustomModuleDialogProps = {
  open: boolean;
  onClose: () => void;
  onCreate: (title: string, mode: ResumeCustomSectionMode) => void;
};

type ModeOption = {
  value: ResumeCustomSectionMode;
  icon: StudioIconName;
  labelKey: 'modules.customModes.list' | 'modules.customModes.fields' | 'modules.customModes.text';
  descKey:
    | 'editor.pcStudio.customModuleModeListDesc'
    | 'editor.pcStudio.customModuleModeFieldsDesc'
    | 'editor.pcStudio.customModuleModeTextDesc';
};

const MODE_OPTIONS: readonly ModeOption[] = [
  {
    value: 'list',
    icon: 'layers',
    labelKey: 'modules.customModes.list',
    descKey: 'editor.pcStudio.customModuleModeListDesc',
  },
  {
    value: 'fields',
    icon: 'sliders',
    labelKey: 'modules.customModes.fields',
    descKey: 'editor.pcStudio.customModuleModeFieldsDesc',
  },
  {
    value: 'text',
    icon: 'file',
    labelKey: 'modules.customModes.text',
    descKey: 'editor.pcStudio.customModuleModeTextDesc',
  },
] as const;

const PRESET_INDICES = [0, 1, 2, 3, 4] as const;

const focusableSelector =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const CreateCustomModuleDialog = ({ open, onClose, onCreate }: CreateCustomModuleDialogProps) => {
  const { t } = useI18n();
  const titleId = useId();
  const descId = useId();
  const nameInputId = useId();
  const nameErrorId = useId();
  const modeGroupId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [title, setTitle] = useState('');
  const [nameError, setNameError] = useState(false);
  const [mode, setMode] = useState<ResumeCustomSectionMode>('list');

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setNameError(false);
    setMode('list');
    const dialog = dialogRef.current;
    if (!dialog) return;
    const releaseScrollLock = acquireBodyScrollLock();
    let isComposing = false;
    inputRef.current?.focus();

    const handleCompositionStart = () => {
      isComposing = true;
    };
    const handleCompositionEnd = () => {
      isComposing = false;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (isComposing || event.isComposing || event.keyCode === 229) {
          return;
        }
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const elements = [...dialog.querySelectorAll<HTMLElement>(focusableSelector)].filter(
        (element) => element.offsetParent !== null,
      );
      const first = elements[0];
      const last = elements.at(-1);
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      const activeElement = document.activeElement;
      if (!activeElement || !dialog.contains(activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('compositionstart', handleCompositionStart, true);
    document.addEventListener('compositionend', handleCompositionEnd, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('compositionstart', handleCompositionStart, true);
      document.removeEventListener('compositionend', handleCompositionEnd, true);
      document.removeEventListener('keydown', handleKeyDown);
      releaseScrollLock();
    };
  }, [onClose, open]);

  if (!open) return null;

  const presets = PRESET_INDICES.map((index) => t(`editor.pcStudio.customModulePresets.${index}`));
  const trimmedTitle = title.trim();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!trimmedTitle) {
      setNameError(true);
      inputRef.current?.focus();
      return;
    }
    setNameError(false);
    onCreate(trimmedTitle, mode);
  };

  const handleModeKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % MODE_OPTIONS.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + MODE_OPTIONS.length) % MODE_OPTIONS.length;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    const nextOption = MODE_OPTIONS[nextIndex];
    if (!nextOption) return;
    setMode(nextOption.value);
    const nextButton = dialogRef.current?.querySelector<HTMLButtonElement>(
      `[data-custom-mode-option="${nextOption.value}"]`,
    );
    nextButton?.focus();
  };

  return (
    <div
      className="pc-modal-backdrop"
      data-testid="pc-custom-module-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="pc-custom-module-dialog"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        data-testid="pc-custom-module-dialog"
      >
        <header className="pc-custom-module-dialog-header">
          <div className="pc-custom-module-dialog-title-group">
            <span className="pc-custom-module-dialog-badge" aria-hidden="true">
              <StudioIcon name="layers" size={18} />
            </span>
            <div className="pc-custom-module-dialog-heading">
              <span className="pc-eyebrow">{t('editor.pcStudio.createCustomModuleEyebrow')}</span>
              <h2 id={titleId}>{t('editor.pcStudio.createCustomModuleTitle')}</h2>
              <p id={descId}>{t('editor.pcStudio.createCustomModuleDesc')}</p>
            </div>
          </div>
          <button
            type="button"
            className="pc-panel-close"
            onClick={onClose}
            aria-label={t('editor.pcStudio.close')}
          >
            <StudioIcon name="close" size={16} />
          </button>
        </header>

        <form className="pc-custom-module-form" onSubmit={handleSubmit}>
          <div className="pc-custom-module-dialog-body">
            <div className="pc-custom-module-field">
              <label className="pc-custom-module-label" htmlFor={nameInputId}>
                {t('modules.customSection.nameLabel')}
              </label>
              <input
                ref={inputRef}
                id={nameInputId}
                className="pc-custom-module-input"
                type="text"
                autoComplete="off"
                value={title}
                aria-invalid={nameError || undefined}
                aria-describedby={nameError ? nameErrorId : undefined}
                onChange={(event) => {
                  setTitle(event.target.value);
                  if (nameError) setNameError(false);
                }}
                placeholder={t('modules.customSection.namePlaceholder')}
                data-testid="pc-custom-module-name-input"
              />
              {nameError && (
                <p
                  id={nameErrorId}
                  role="alert"
                  className="pc-custom-module-error"
                  data-testid="pc-custom-module-name-error"
                >
                  {t('editor.pcStudio.customModuleNameRequired')}
                </p>
              )}
            </div>

            <div className="pc-custom-module-field">
              <span className="pc-custom-module-label">
                {t('editor.pcStudio.customModulePresetsLabel')}
              </span>
              <div className="pc-custom-module-presets">
                {presets.map((preset) => {
                  const active = trimmedTitle === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      className={`pc-custom-module-preset ${active ? 'is-active' : ''}`.trim()}
                      aria-pressed={active}
                      onClick={() => {
                        setTitle(preset);
                        if (nameError) setNameError(false);
                      }}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pc-custom-module-field">
              <span id={modeGroupId} className="pc-custom-module-label">
                {t('modules.customSection.modeLabel')}
              </span>
              <div
                className="pc-custom-module-modes"
                role="radiogroup"
                aria-labelledby={modeGroupId}
              >
                {MODE_OPTIONS.map((option, index) => {
                  const selected = mode === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      tabIndex={selected ? 0 : -1}
                      className={`pc-custom-module-mode-card ${selected ? 'is-selected' : ''}`.trim()}
                      data-custom-mode-option={option.value}
                      onClick={() => setMode(option.value)}
                      onKeyDown={(event) => handleModeKeyDown(event, index)}
                    >
                      <span className="pc-custom-module-mode-icon" aria-hidden="true">
                        <StudioIcon name={option.icon} size={16} />
                      </span>
                      <span className="pc-custom-module-mode-copy">
                        <strong>{t(option.labelKey)}</strong>
                        <span>{t(option.descKey)}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <footer className="pc-custom-module-dialog-footer">
            <button type="button" className="pc-custom-module-cancel" onClick={onClose}>
              {t('editor.pcStudio.cancel')}
            </button>
            <button
              type="submit"
              className="pc-custom-module-submit"
              data-testid="pc-custom-module-submit"
            >
              <StudioIcon name="plus" size={14} />
              <span>{t('editor.pcStudio.createAndEdit')}</span>
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
};

export default CreateCustomModuleDialog;
