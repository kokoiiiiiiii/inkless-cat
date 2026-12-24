/* eslint-disable tailwindcss/no-custom-classname -- PC Studio uses scoped CSS classes defined in pc-studio.css. */
import { useResumeImportDialog } from '@features/editor-shell';
import { useI18n } from '@shared/i18n';
import { BrandLogo } from '@shared/ui/brand';
import { StudioIcon } from '@shared/ui/icons';
import { type KeyboardEvent, type RefObject, useCallback, useEffect, useRef } from 'react';

import type { LocalSaveStatus } from '../../model/pc-studio/useLocalSaveStatus';

type StudioHeaderProps = {
  saveStatus: LocalSaveStatus;
  resumeName: string;
  templateName: string;
  aiOpen: boolean;
  previewActive: boolean;
  templateCenterOpen: boolean;
  theme: 'light' | 'dark';
  templateButtonRef: RefObject<HTMLButtonElement | null>;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onImport?: (content: string) => void;
  onLoadSample?: () => void;
  onClear?: () => void;
  onToggleLocale?: () => void;
  onOpenTemplates: () => void;
  onToggleAI: () => void;
  onTogglePreview: () => void;
  onToggleTheme: () => void;
  onExportJson: () => void;
  onExportWorkspaceJson: () => void;
  onExportMarkdown: () => void;
  onPrint: () => void;
  onExit: () => void;
};

const iconButtonClass = 'pc-icon-button';

const SaveStatus = ({ status }: { status: LocalSaveStatus }) => {
  const { t } = useI18n();
  const labels: Record<LocalSaveStatus, string> = {
    checking: t('editor.pcStudio.checking'),
    ready: t('editor.pcStudio.localWorkspace'),
    saving: t('editor.pcStudio.saving'),
    saved: t('editor.pcStudio.localSaved'),
    error: t('editor.pcStudio.saveUnavailable'),
  };

  return (
    <div
      className={`pc-save-status pc-save-status--${status}`}
      data-testid="pc-save-status"
      data-save-state={status}
      role="status"
      aria-live="polite"
    >
      <span className="pc-status-dot" aria-hidden="true" />
      <span>{labels[status]}</span>
    </div>
  );
};

const StudioHeader = ({
  saveStatus,
  resumeName,
  templateName,
  aiOpen,
  previewActive,
  templateCenterOpen,
  theme,
  templateButtonRef,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onImport,
  onLoadSample,
  onClear,
  onToggleLocale,
  onOpenTemplates,
  onToggleAI,
  onTogglePreview,
  onToggleTheme,
  onExportJson,
  onExportWorkspaceJson,
  onExportMarkdown,
  onPrint,
  onExit,
}: StudioHeaderProps) => {
  const { t } = useI18n();
  const exportDetailsRef = useRef<HTMLDetailsElement | null>(null);
  const dataDetailsRef = useRef<HTMLDetailsElement | null>(null);
  const handleImportCallback = useCallback(
    (content: string) => {
      onImport?.(content);
    },
    [onImport],
  );
  const {
    inputRef: importInputRef,
    openPicker: openImportPicker,
    handleFileChange: handleImportFileChange,
  } = useResumeImportDialog(handleImportCallback);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (exportDetailsRef.current?.open && !exportDetailsRef.current.contains(target)) {
        exportDetailsRef.current.open = false;
      }
      if (dataDetailsRef.current?.open && !dataDetailsRef.current.contains(target)) {
        dataDetailsRef.current.open = false;
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, []);

  const menuLabels = [
    ['JSON', onExportJson],
    [t('topbar.exportWorkspace'), onExportWorkspaceJson],
    [t('topbar.exportMarkdown'), onExportMarkdown],
    [t('topbar.print'), onPrint],
  ] as const;

  const hasDataMenu = Boolean(onImport || onLoadSample || onClear);

  const handleDetailsKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const details = event.currentTarget.closest('details');
    if (event.key !== 'Escape' || !details?.open) return;
    details.open = false;
    details.querySelector('summary')?.focus();
    event.preventDefault();
    event.stopPropagation();
  };

  const previewButtonLabel = previewActive
    ? t('editor.pcStudio.edit')
    : t('editor.pcStudio.preview');
  const historyWired = Boolean(onUndo || onRedo);

  return (
    <header className="pc-studio-header">
      <div className="pc-brand-lockup" aria-label="Inkless Cat">
        <span className="pc-brand-mark" aria-hidden="true">
          <BrandLogo size={36} />
        </span>
        <span className="pc-brand-wordmark">
          <strong>inkless cat</strong>
          <small>CREATIVE STUDIO</small>
        </span>
      </div>

      <div className="pc-resume-context">
        <span>
          {t('editor.pcStudio.localWorkspace')} · {templateName}
        </span>
        <strong>{resumeName}</strong>
      </div>

      <SaveStatus status={saveStatus} />

      <nav className="pc-header-actions" aria-label={t('editor.pcStudio.workspace')}>
        <button
          ref={templateButtonRef}
          className="pc-header-button"
          type="button"
          aria-expanded={templateCenterOpen}
          aria-controls="pc-template-center"
          title={t('editor.pcStudio.template')}
          onClick={onOpenTemplates}
        >
          <StudioIcon name="layout-grid" size={15} />
          <span>{t('editor.pcStudio.template')}</span>
        </button>
        <button
          className={`pc-header-button pc-header-button--ai ${aiOpen ? 'is-active' : ''}`}
          type="button"
          onClick={onToggleAI}
          aria-expanded={aiOpen}
          title={t('editor.pcStudio.ai')}
        >
          <StudioIcon name="sparkles" size={15} />
          <span>{t('editor.pcStudio.ai')}</span>
        </button>
        <button
          className={`pc-header-button ${previewActive ? 'is-active' : ''}`}
          type="button"
          onClick={onTogglePreview}
          aria-pressed={previewActive}
          title={previewButtonLabel}
        >
          <StudioIcon name={previewActive ? 'edit' : 'eye'} size={15} />
          <span>{previewButtonLabel}</span>
        </button>
        <div className="pc-history-controls" aria-label={t('editor.pcStudio.historyControls')}>
          <button
            className={iconButtonClass}
            type="button"
            data-testid="pc-undo-button"
            disabled={!historyWired || !canUndo}
            onClick={() => onUndo?.()}
            title={historyWired ? t('editor.pcStudio.undo') : t('editor.pcStudio.unavailable')}
            aria-label={
              historyWired
                ? t('editor.pcStudio.undo')
                : `${t('editor.pcStudio.undo')} · ${t('editor.pcStudio.unavailable')}`
            }
          >
            <StudioIcon name="undo" size={15} />
          </button>
          <button
            className={iconButtonClass}
            type="button"
            data-testid="pc-redo-button"
            disabled={!historyWired || !canRedo}
            onClick={() => onRedo?.()}
            title={historyWired ? t('editor.pcStudio.redo') : t('editor.pcStudio.unavailable')}
            aria-label={
              historyWired
                ? t('editor.pcStudio.redo')
                : `${t('editor.pcStudio.redo')} · ${t('editor.pcStudio.unavailable')}`
            }
          >
            <StudioIcon name="redo" size={15} />
          </button>
        </div>
        <div className="pc-export-menu">
          <details ref={exportDetailsRef}>
            <summary
              className="pc-header-button pc-header-button--primary"
              title={t('editor.pcStudio.export')}
              onKeyDown={handleDetailsKeyDown}
            >
              <StudioIcon name="download" size={15} />
              <span>{t('editor.pcStudio.export')}</span>
            </summary>
            <div
              className="pc-export-options"
              role="menu"
              tabIndex={-1}
              onKeyDown={handleDetailsKeyDown}
            >
              {menuLabels.map(([label, action]) => (
                <button
                  key={label}
                  type="button"
                  role="menuitem"
                  onClick={(event) => {
                    action();
                    event.currentTarget.closest('details')?.removeAttribute('open');
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </details>
        </div>
        {hasDataMenu && (
          <div className="pc-data-menu" data-testid="pc-data-menu">
            <details ref={dataDetailsRef}>
              <summary
                className="pc-header-button pc-header-button--quiet pc-data-menu-trigger"
                aria-label={t('editor.pcStudio.dataMenu')}
                title={t('editor.pcStudio.dataMenu')}
                onKeyDown={handleDetailsKeyDown}
              >
                <StudioIcon name="menu" size={15} />
                <span>{t('editor.pcStudio.more')}</span>
              </summary>
              <div
                className="pc-data-options"
                role="menu"
                tabIndex={-1}
                onKeyDown={handleDetailsKeyDown}
              >
                {onImport && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="pc-import-action"
                    onClick={(event) => {
                      event.currentTarget.closest('details')?.removeAttribute('open');
                      openImportPicker();
                    }}
                  >
                    {t('editor.pcStudio.importData')}
                  </button>
                )}
                {onLoadSample && (
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="pc-load-sample-action"
                    onClick={(event) => {
                      onLoadSample();
                      event.currentTarget.closest('details')?.removeAttribute('open');
                    }}
                  >
                    {t('editor.pcStudio.loadSample')}
                  </button>
                )}
                {onClear && (
                  <button
                    type="button"
                    role="menuitem"
                    className="is-danger"
                    data-testid="pc-clear-resume-action"
                    onClick={(event) => {
                      onClear();
                      event.currentTarget.closest('details')?.removeAttribute('open');
                    }}
                  >
                    {t('editor.pcStudio.clearResume')}
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  data-testid="pc-menu-classic-action"
                  onClick={(event) => {
                    event.currentTarget.closest('details')?.removeAttribute('open');
                    onExit();
                  }}
                >
                  {t('editor.pcStudio.switchToClassic')}
                </button>
              </div>
            </details>
            {onImport && (
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                tabIndex={-1}
                aria-hidden="true"
                data-testid="pc-import-input"
                onChange={handleImportFileChange}
              />
            )}
          </div>
        )}
        {onToggleLocale && (
          <button
            className="pc-header-button pc-header-button--quiet pc-locale-toggle"
            type="button"
            data-testid="pc-locale-toggle"
            onClick={onToggleLocale}
            aria-label={t('editor.pcStudio.language')}
            title={t('editor.pcStudio.language')}
          >
            <StudioIcon name="globe" size={14} />
            <span>{t('topbar.toggleLang')}</span>
          </button>
        )}
        <button
          className="pc-header-button pc-header-button--quiet pc-theme-toggle"
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'light' ? t('topbar.themeDark') : t('topbar.themeLight')}
          title={theme === 'light' ? t('topbar.themeDark') : t('topbar.themeLight')}
        >
          <StudioIcon name={theme === 'light' ? 'moon' : 'sun'} size={15} />
        </button>
        <button
          className="pc-header-button pc-header-button--quiet pc-exit-button"
          type="button"
          title={t('editor.pcStudio.exit')}
          onClick={onExit}
        >
          <StudioIcon name="log-out" size={15} />
          <span>{t('editor.pcStudio.exit')}</span>
        </button>
      </nav>
    </header>
  );
};

export default StudioHeader;
