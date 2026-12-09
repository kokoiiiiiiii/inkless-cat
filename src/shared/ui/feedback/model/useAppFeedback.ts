import { useI18n } from '@shared/i18n';
import type { AppError } from '@shared/lib/errors';
import { useCallback } from 'react';

import { useFeedbackActions } from './feedback.store';

let activeUndoFeedbackId: string | null = null;

const ERROR_MESSAGE_KEYS: Record<AppError['code'], string> = {
  INVALID_JSON: 'common.errors.invalidJson',
  INVALID_RESUME: 'common.errors.invalidResume',
  INVALID_WORKSPACE: 'common.errors.invalidWorkspace',
  UNSUPPORTED_RESUME_VERSION: 'common.errors.unsupportedResumeVersion',
  UNSUPPORTED_WORKSPACE_VERSION: 'common.errors.unsupportedWorkspaceVersion',
  IMPORT_FAILED: 'common.errors.importFailed',
  EXPORT_FAILED: 'common.errors.exportFailed',
  PRINT_FAILED: 'common.errors.printFailed',
  FILE_READ_FAILED: 'common.errors.fileReadFailed',
  FILE_TOO_LARGE: 'common.errors.fileTooLarge',
  LIMIT_EXCEEDED: 'common.errors.limitExceeded',
  OPERATION_FAILED: 'common.errors.operationFailed',
  STORAGE_FAILED: 'common.errors.storageFailed',
};

const GENERIC_ERROR_CODES = new Set<AppError['code']>(['OPERATION_FAILED', 'STORAGE_FAILED']);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value));

const toInterpolations = (
  value: unknown,
): Record<string, string | number | boolean> | undefined => {
  if (!isRecord(value)) return undefined;
  const entries = Object.entries(value).filter(
    (entry): entry is [string, string | number | boolean] => {
      const val = entry[1];
      return typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean';
    },
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
};

export const useAppFeedback = () => {
  const { t } = useI18n();
  const { pushFeedback, dismissFeedback } = useFeedbackActions();

  const resolveErrorMessage = useCallback(
    (error: AppError): string => {
      const details = isRecord(error.details) ? error.details : undefined;

      if (details && typeof details.messageKey === 'string') {
        const messageVars = toInterpolations(details.messageVars);
        const translated = t(details.messageKey, messageVars);
        if (translated !== details.messageKey && !translated.includes('{limit}')) {
          return translated;
        }
        if (error.message.trim().length > 0 && !error.message.includes('{limit}')) {
          return error.message;
        }
      }

      if (error.code === 'LIMIT_EXCEEDED') {
        if (details && typeof details.limit === 'number' && Number.isFinite(details.limit)) {
          const translated = t('common.errors.limitExceeded', { limit: details.limit });
          if (translated !== 'common.errors.limitExceeded') {
            return translated;
          }
        }
        if (error.message.trim().length > 0 && !error.message.includes('{limit}')) {
          return error.message;
        }
        const genericLimitMessage = t('common.errors.limitExceeded')
          .replaceAll(/\s*[（(]\s*\{limit\}\s*[）)]/g, '')
          .replaceAll('{limit}', '')
          .trim();
        if (genericLimitMessage && genericLimitMessage !== 'common.errors.limitExceeded') {
          return genericLimitMessage;
        }
        const fallback = t('common.errors.operationFailed');
        return fallback === 'common.errors.operationFailed'
          ? 'The content limit has been reached.'
          : fallback;
      }

      if (
        (details?.preferMessage === true ||
          (GENERIC_ERROR_CODES.has(error.code) && error.cause === undefined)) &&
        error.message.trim().length > 0 &&
        !error.message.includes('{limit}')
      ) {
        return error.message;
      }

      const key = ERROR_MESSAGE_KEYS[error.code];
      const translated = t(key);
      return translated === key ? error.message : translated;
    },
    [t],
  );

  const showError = useCallback(
    (error: AppError) => {
      pushFeedback({
        tone: 'error',
        title: t('common.feedback.errorTitle'),
        message: resolveErrorMessage(error),
      });
    },
    [pushFeedback, resolveErrorMessage, t],
  );

  const showSuccess = useCallback(
    (message: string) => {
      pushFeedback({
        tone: 'success',
        title: t('common.feedback.successTitle'),
        message,
      });
    },
    [pushFeedback, t],
  );

  const showInfo = useCallback(
    (message: string) => {
      pushFeedback({
        tone: 'info',
        title: t('common.feedback.infoTitle'),
        message,
      });
    },
    [pushFeedback, t],
  );

  const showUndo = useCallback(
    (message: string, onUndo: () => void, durationMs = 12_000) => {
      if (activeUndoFeedbackId) dismissFeedback(activeUndoFeedbackId);
      activeUndoFeedbackId = pushFeedback({
        tone: 'info',
        title: t('common.feedback.undoAvailableTitle'),
        message,
        action: { label: t('common.feedback.undo'), onClick: onUndo },
        durationMs,
      });
    },
    [dismissFeedback, pushFeedback, t],
  );

  return {
    showError,
    showSuccess,
    showInfo,
    showUndo,
  };
};
