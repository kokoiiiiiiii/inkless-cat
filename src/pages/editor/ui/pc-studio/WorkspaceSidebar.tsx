/* eslint-disable tailwindcss/no-custom-classname -- PC Studio uses scoped CSS classes defined in pc-studio.css. */
import { extractCustomSectionId, isCustomSectionKey } from '@entities/module';
import type { ActiveSectionKey } from '@entities/resume';
import { useI18n } from '@shared/i18n';
import { StudioIcon, type StudioIconName } from '@shared/ui/icons';
import { useEffect, useRef } from 'react';

import type { LocalSaveStatus } from '../../model/pc-studio/useLocalSaveStatus';
import type { StudioModuleKey } from '../../model/pc-studio/usePCStudioController';

type SidebarModule = {
  key: StudioModuleKey;
  label: string;
  count: number;
};

type WorkspaceSidebarProps = {
  modules: SidebarModule[];
  selectedModule: StudioModuleKey;
  activeSections: ActiveSectionKey[];
  saveStatus: LocalSaveStatus;
  resumeName: string;
  aiConfigured?: boolean;
  onSelect: (key: StudioModuleKey) => void;
  onToggleSection: (key: string, included: boolean) => void;
  onMoveSection?: (key: ActiveSectionKey, direction: 'up' | 'down') => void;
  onAddCustomModule?: (trigger: HTMLButtonElement) => void;
  onDeleteCustomModule?: (sectionId: string) => void;
  onOpenAIInterview?: (trigger: HTMLButtonElement) => void;
  onOpenProviderSettings?: (trigger: HTMLButtonElement) => void;
};

const moduleIcons: Record<string, StudioIconName> = {
  personal: 'user',
  experience: 'briefcase',
  education: 'graduation-cap',
  projects: 'folder',
  skills: 'sliders',
  languages: 'globe',
  interests: 'compass',
  awards: 'award',
  socials: 'link',
};

const getModuleIcon = (key: StudioModuleKey): StudioIconName =>
  moduleIcons[key.split(':')[0] ?? ''] ?? 'layers';

const WorkspaceSidebar = ({
  modules,
  selectedModule,
  activeSections,
  saveStatus,
  resumeName,
  aiConfigured = false,
  onSelect,
  onToggleSection,
  onMoveSection,
  onAddCustomModule,
  onDeleteCustomModule,
  onOpenAIInterview,
  onOpenProviderSettings,
}: WorkspaceSidebarProps) => {
  const { t } = useI18n();
  const moduleListRef = useRef<HTMLElement | null>(null);
  const isSaved = saveStatus === 'saved';
  const settingsStatusLabel = aiConfigured
    ? t('editor.pcStudio.aiConfigured')
    : t('editor.pcStudio.aiUnconfigured');
  const settingsAccessibleLabel = `${t('editor.pcStudio.aiSettings')} · ${settingsStatusLabel}`;

  useEffect(() => {
    const selectedRow = moduleListRef.current?.querySelector<HTMLElement>(
      '.pc-module-row.is-selected',
    );
    if (typeof selectedRow?.scrollIntoView === 'function') {
      selectedRow.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedModule, modules.length]);

  const handleDeleteCustomModule = (sectionId: string) => {
    onDeleteCustomModule?.(sectionId);
  };

  return (
    <aside className="pc-workspace-sidebar" aria-label={t('editor.pcStudio.navRail')}>
      <div className="pc-sidebar-resume-card">
        <span className="pc-eyebrow">{t('editor.pcStudio.localWorkspace')}</span>
        <strong>{resumeName}</strong>
        <span>
          {t('editor.pcStudio.modules')} · {modules.length}
        </span>
      </div>
      <div className="pc-sidebar-section-heading">
        <span>{t('editor.pcStudio.modules')}</span>
      </div>
      <nav ref={moduleListRef} className="pc-module-list" aria-label={t('editor.pcStudio.modules')}>
        {modules.map((module) => {
          const isPersonal = module.key === 'personal';
          const isCustom = isCustomSectionKey(module.key);
          const customId = extractCustomSectionId(module.key);
          const activeIndex = isPersonal
            ? -1
            : activeSections.indexOf(module.key as ActiveSectionKey);
          const included = isPersonal || activeIndex !== -1;
          const selected = module.key === selectedModule;
          return (
            <div
              className={`pc-module-row ${selected ? 'is-selected' : ''} ${included ? '' : 'is-excluded'} ${isCustom ? 'is-custom' : ''}`.trim()}
              key={module.key}
            >
              <button
                className="pc-module-select"
                type="button"
                onClick={() => onSelect(module.key)}
                aria-current={selected ? 'page' : undefined}
                aria-label={module.label}
                title={module.label}
                data-module-key={module.key}
              >
                <span className="pc-module-icon" aria-hidden="true">
                  <StudioIcon name={getModuleIcon(module.key)} size={15} />
                </span>
                <span className="pc-module-label">{module.label}</span>
                {module.count > 0 && <span className="pc-module-count">{module.count}</span>}
              </button>
              {!isPersonal && (
                <div className="pc-module-row-actions">
                  {included && onMoveSection && activeSections.length > 1 && (
                    <>
                      <button
                        className="pc-module-reorder"
                        type="button"
                        disabled={activeIndex <= 0}
                        data-testid={`pc-module-move-up-${module.key}`}
                        onClick={() => onMoveSection(module.key as ActiveSectionKey, 'up')}
                        aria-label={`${t('editor.pcStudio.moveUp')} ${module.label}`}
                        title={`${t('editor.pcStudio.moveUp')} ${module.label}`}
                      >
                        <StudioIcon name="arrow-up" size={12} />
                      </button>
                      <button
                        className="pc-module-reorder"
                        type="button"
                        disabled={activeIndex >= activeSections.length - 1}
                        data-testid={`pc-module-move-down-${module.key}`}
                        onClick={() => onMoveSection(module.key as ActiveSectionKey, 'down')}
                        aria-label={`${t('editor.pcStudio.moveDown')} ${module.label}`}
                        title={`${t('editor.pcStudio.moveDown')} ${module.label}`}
                      >
                        <StudioIcon name="arrow-down" size={12} />
                      </button>
                    </>
                  )}
                  <button
                    className={`pc-module-visibility ${included ? 'is-included' : ''}`}
                    type="button"
                    onClick={() => onToggleSection(module.key, !included)}
                    aria-label={`${included ? t('modules.toggle.hide') : t('modules.toggle.show')} ${module.label} ${t('editor.pcStudio.previewModule')}`}
                    title={`${included ? t('modules.toggle.hide') : t('modules.toggle.show')} ${module.label}`}
                  >
                    <StudioIcon name={included ? 'eye' : 'eye-off'} size={14} />
                  </button>
                  {isCustom && customId && onDeleteCustomModule && (
                    <button
                      className="pc-module-delete"
                      type="button"
                      data-testid={`pc-module-delete-${customId}`}
                      onClick={() => handleDeleteCustomModule(customId)}
                      aria-label={`${t('editor.pcStudio.deleteCustomModule')} ${module.label}`}
                      title={`${t('editor.pcStudio.deleteCustomModule')} ${module.label}`}
                    >
                      <StudioIcon name="trash" size={13} />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {onAddCustomModule && (
        <div className="pc-sidebar-add-module-wrap">
          <button
            type="button"
            className="pc-sidebar-add-module"
            data-testid="pc-sidebar-add-module"
            aria-haspopup="dialog"
            aria-label={t('editor.pcStudio.addCustomModule')}
            title={t('editor.pcStudio.addCustomModule')}
            onClick={(event) => onAddCustomModule(event.currentTarget)}
          >
            <StudioIcon name="plus" size={14} />
            <span className="pc-sidebar-add-module-label">
              {t('editor.pcStudio.addCustomModule')}
            </span>
          </button>
        </div>
      )}

      {(onOpenAIInterview || onOpenProviderSettings) && (
        <div className="pc-sidebar-tools">
          <div className="pc-sidebar-section-heading pc-sidebar-tools-heading">
            <span>{t('editor.pcStudio.tools')}</span>
          </div>
          <div className="pc-sidebar-tools-list">
            {onOpenAIInterview && (
              <button
                type="button"
                className="pc-sidebar-tool-button pc-sidebar-tool-button--interview"
                data-testid="pc-sidebar-ai-interview"
                aria-haspopup="dialog"
                aria-label={t('editor.pcStudio.aiInterview')}
                title={t('editor.pcStudio.aiInterview')}
                onClick={(event) => onOpenAIInterview(event.currentTarget)}
              >
                <span className="pc-sidebar-tool-icon" aria-hidden="true">
                  <StudioIcon name="message-sparkles" size={15} />
                </span>
                <span className="pc-sidebar-tool-label">{t('editor.pcStudio.aiInterview')}</span>
              </button>
            )}
            {onOpenProviderSettings && (
              <button
                type="button"
                className="pc-sidebar-tool-button pc-sidebar-tool-button--settings"
                data-testid="pc-sidebar-ai-settings"
                aria-haspopup="dialog"
                aria-label={settingsAccessibleLabel}
                title={settingsAccessibleLabel}
                onClick={(event) => onOpenProviderSettings(event.currentTarget)}
              >
                <span className="pc-sidebar-tool-icon" aria-hidden="true">
                  <StudioIcon name="settings" size={15} />
                </span>
                <span className="pc-sidebar-tool-label">{t('editor.pcStudio.aiSettings')}</span>
                <span
                  className={`pc-sidebar-tool-badge ${aiConfigured ? 'is-ready' : 'is-setup'}`}
                  data-configured={aiConfigured ? 'true' : 'false'}
                >
                  <span className="pc-sidebar-tool-dot" aria-hidden="true" />
                  <span className="pc-sidebar-tool-badge-text">{settingsStatusLabel}</span>
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      <div className="pc-sidebar-footer">
        <span
          className={`pc-status-dot ${isSaved ? 'is-success' : saveStatus === 'error' ? 'is-error' : ''}`}
          aria-hidden="true"
        />
        <div>
          <strong>
            {isSaved
              ? t('editor.pcStudio.localSaved')
              : saveStatus === 'error'
                ? t('editor.pcStudio.saveUnavailable')
                : t('editor.pcStudio.localWorkspace')}
          </strong>
          <span>{t('editor.pcStudio.localOnlyNote')}</span>
        </div>
      </div>
    </aside>
  );
};

export default WorkspaceSidebar;
