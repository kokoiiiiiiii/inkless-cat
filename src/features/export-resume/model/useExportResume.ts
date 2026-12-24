import { useResumeState } from '@entities/resume';
import { useUIState } from '@entities/ui';
import { WORKSPACE_SCHEMA_VERSION } from '@entities/workspace';
import { useI18n } from '@shared/i18n';
import { useCallback } from 'react';

import { downloadBlob, resumeToJson } from '../lib/json';
import { resumeToMarkdown } from '../lib/markdown';
import { workspaceToJson } from '../lib/workspace';

type ExportOptions = {
  filename?: string;
};

const getLocalDateStamp = (date = new Date()): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getDefaultFilename = () => `resume-${getLocalDateStamp()}`;

export const useExportResume = (options: ExportOptions = {}) => {
  const { resume, activeSections } = useResumeState();
  const { theme, templateId, customTemplates } = useUIState();
  const { t } = useI18n();
  const customFilename = options.filename;

  const exportJson = useCallback(() => {
    const filename = customFilename ?? getDefaultFilename();
    const content = resumeToJson(resume);
    return downloadBlob(content, 'application/json', `${filename}.resume.json`);
  }, [resume, customFilename]);

  const exportWorkspaceJson = useCallback(() => {
    const filename = customFilename ?? getDefaultFilename();
    const content = workspaceToJson({
      version: WORKSPACE_SCHEMA_VERSION,
      resume,
      activeSections,
      theme,
      templateId,
      customTemplates,
    });
    return downloadBlob(content, 'application/json', `${filename}.workspace.json`);
  }, [activeSections, customFilename, customTemplates, resume, templateId, theme]);

  const exportMarkdown = useCallback(() => {
    const filename = customFilename ?? getDefaultFilename();
    const markdown = resumeToMarkdown(resume, { activeSections, t });
    return downloadBlob(markdown, 'text/markdown', `${filename}.md`);
  }, [resume, activeSections, customFilename, t]);

  return { exportJson, exportWorkspaceJson, exportMarkdown };
};
