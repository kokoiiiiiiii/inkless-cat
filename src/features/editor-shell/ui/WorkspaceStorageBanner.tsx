import {
  dismissExternalUpdate,
  exportRawPersistenceBackup,
  getPersistenceHealth,
  reloadFromStorage,
  resetWorkspacePersistence,
  subscribePersistenceHealth,
  useExternalStorageUpdate,
} from '@entities/workspace';
import { useImportResume } from '@features/import-resume';
import { useI18n } from '@shared/i18n';
import { confirmDestructiveOperation } from '@shared/lib/confirm';
import { createAppError } from '@shared/lib/errors';
import { isErr } from '@shared/lib/result';
import { useAppFeedback } from '@shared/ui/feedback';
import { useCallback, useSyncExternalStore } from 'react';

import { useResumeImportDialog } from '../model/useResumeImportDialog';

type WorkspaceStorageBannerProps = {
  className?: string;
};

const downloadRawBackupJson = (payload: unknown) => {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `inkless-cat-raw-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.style.display = 'none';
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    globalThis.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }
};

export const WorkspaceStorageBanner = ({ className = '' }: WorkspaceStorageBannerProps) => {
  const { t } = useI18n();
  const { showError, showSuccess } = useAppFeedback();
  const { recoverWithImport } = useImportResume();
  const health = useSyncExternalStore(
    subscribePersistenceHealth,
    getPersistenceHealth,
    getPersistenceHealth,
  );
  const externalUpdate = useExternalStorageUpdate();

  const isBlocked = health.writesBlocked || health.status === 'blocked';

  const handleRecoverImport = useCallback(
    (content: string) => {
      const result = recoverWithImport(content);
      if (isErr(result)) {
        showError(result.error);
        return;
      }
      showSuccess(
        result.value.kind === 'workspace'
          ? t('common.feedback.importWorkspaceSuccess')
          : t('common.feedback.importResumeSuccess'),
      );
    },
    [recoverWithImport, showError, showSuccess, t],
  );

  const {
    inputRef: recoveryInputRef,
    openPicker: openRecoveryImport,
    handleFileChange: handleRecoveryFileChange,
  } = useResumeImportDialog(handleRecoverImport);

  const handleExportRawBackup = useCallback(() => {
    try {
      const backup = exportRawPersistenceBackup();
      downloadRawBackupJson(backup);
      showSuccess(t('common.storageRecovery.exportRawSuccess'));
    } catch (error) {
      showError(createAppError('EXPORT_FAILED', t('common.errors.exportFailed'), { cause: error }));
    }
  }, [showError, showSuccess, t]);

  const handleResetStorage = useCallback(() => {
    if (!confirmDestructiveOperation(t('common.storageRecovery.resetConfirm'))) {
      return;
    }
    const ok = resetWorkspacePersistence();
    if (ok) {
      showSuccess(t('common.storageRecovery.resetSuccess'));
    } else {
      showError(createAppError('STORAGE_FAILED', t('common.storageRecovery.resetFailed')));
    }
  }, [showError, showSuccess, t]);

  const handleReloadLatest = useCallback(() => {
    void reloadFromStorage().then((ok) => {
      if (ok) {
        showSuccess(t('common.multiTabSync.reloaded'));
      } else {
        showError(createAppError('STORAGE_FAILED', t('common.multiTabSync.reloadFailed')));
      }
    });
  }, [showError, showSuccess, t]);

  if (!isBlocked && !externalUpdate.hasExternalStorageUpdate) {
    return null;
  }

  return (
    <div
      data-storage-banner="true"
      className={`flex flex-col gap-2 print:hidden ${className}`.trim()}
    >
      {isBlocked && (
        <div
          role="alert"
          data-testid="storage-recovery-banner"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-300/80 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/75 dark:text-amber-100"
        >
          <div className="min-w-0 flex-1">
            <strong className="mr-2 font-semibold">{t('common.storageRecovery.title')}</strong>
            <span>{t('common.storageRecovery.description')}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportRawBackup}
              className="rounded-md border border-amber-400/80 bg-white px-2.5 py-1 font-medium text-amber-950 transition hover:bg-amber-100 dark:border-amber-500/50 dark:bg-amber-900/60 dark:text-amber-50 dark:hover:bg-amber-900"
            >
              {t('common.storageRecovery.exportRaw')}
            </button>
            <button
              type="button"
              onClick={openRecoveryImport}
              className="rounded-md border border-amber-400/80 bg-white px-2.5 py-1 font-medium text-amber-950 transition hover:bg-amber-100 dark:border-amber-500/50 dark:bg-amber-900/60 dark:text-amber-50 dark:hover:bg-amber-900"
            >
              {t('common.storageRecovery.importRecover')}
            </button>
            <button
              type="button"
              onClick={handleResetStorage}
              className="rounded-md bg-amber-700 px-2.5 py-1 font-medium text-white transition hover:bg-amber-600 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
            >
              {t('common.storageRecovery.resetStorage')}
            </button>
            <input
              ref={recoveryInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              data-testid="storage-recovery-import-input"
              onChange={handleRecoveryFileChange}
            />
          </div>
        </div>
      )}

      {externalUpdate.hasExternalStorageUpdate && (
        <div
          role="status"
          data-testid="multi-tab-sync-banner"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-300/80 bg-sky-50 px-4 py-2 text-xs text-sky-950 dark:border-sky-500/40 dark:bg-sky-950/75 dark:text-sky-100"
        >
          <span>{t('common.multiTabSync.message')}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReloadLatest}
              className="rounded-md bg-sky-600 px-2.5 py-1 font-medium text-white transition hover:bg-sky-500 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              {t('common.multiTabSync.reload')}
            </button>
            <button
              type="button"
              onClick={() => dismissExternalUpdate()}
              className="rounded-md border border-sky-300/80 bg-white px-2.5 py-1 font-medium text-sky-900 transition hover:bg-sky-100 dark:border-sky-500/40 dark:bg-sky-900/50 dark:text-sky-100 dark:hover:bg-sky-900"
            >
              {t('common.multiTabSync.dismiss')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
