import { createEmptyResume, deriveSectionsFromResume, useResumeStore } from '@entities/resume';
import type { StoreLogger } from '@shared/lib/logger';
import {
  getPersistedValueSizeBytes,
  MAX_PERSISTED_ITEM_SIZE_BYTES,
  RESUME_STORE_PERSIST_KEY,
  StorageIssueError,
  UI_STORE_PERSIST_KEY,
} from '@shared/lib/storage';
import {
  clearRecoveryBackup,
  createBrowserStorage,
  getPersistenceHealth,
  readRecoveryBackup,
  subscribePersistenceHealth,
  unblockPersistenceWrites,
} from '@shared/lib/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearLegacyMigrationBlock,
  ensureLegacyStorageMigration,
  exportRawPersistenceBackup,
  isLegacyMigrationBlocked,
  resetLegacyStorageMigrationForTests,
  resetWorkspacePersistence,
  retryLegacyStorageMigration,
  sanitizePersistedResumeStoreState,
} from './persist';
import {
  dismissExternalUpdate,
  getExternalStorageUpdateState,
  reloadFromStorage,
  resetExternalStorageSyncForTests,
} from './storageSync';

const logger: StoreLogger = {
  scope: 'test',
  log: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
};

describe('workspace persistence safeguards', () => {
  beforeEach(() => {
    localStorage.clear();
    resetLegacyStorageMigrationForTests();
    resetExternalStorageSyncForTests();
    unblockPersistenceWrites();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
    resetLegacyStorageMigrationForTests();
    resetExternalStorageSyncForTests();
    unblockPersistenceWrites();
  });

  it('derives default modules when legacy persisted state has no module list', () => {
    const migrated = sanitizePersistedResumeStoreState({ resume: createEmptyResume() });

    expect(migrated.activeSections).toEqual(deriveSectionsFromResume(migrated.resume));
  });

  it('keeps legacy data and does not create a default envelope when migration fails', () => {
    const issueHandler = vi.fn();
    localStorage.setItem('inkless-cat-data', '{broken');

    expect(ensureLegacyStorageMigration(issueHandler)).toBe(false);
    expect(isLegacyMigrationBlocked()).toBe(true);
    expect(getPersistenceHealth().status).toBe('blocked');

    expect(localStorage.getItem('inkless-cat-data')).toBe('{broken');
    expect(localStorage.getItem(RESUME_STORE_PERSIST_KEY)).toBeNull();
    expect(localStorage.getItem(UI_STORE_PERSIST_KEY)).toBeNull();
    expect(issueHandler).toHaveBeenCalledWith(expect.any(StorageIssueError));
  });

  it('prefers valid current-format data to stale legacy data', () => {
    const currentResume = createEmptyResume();
    currentResume.personal.fullName = 'Current format';
    localStorage.setItem(
      RESUME_STORE_PERSIST_KEY,
      JSON.stringify({
        version: 1,
        state: { resume: currentResume, activeSections: [] },
      }),
    );
    localStorage.setItem('inkless-cat-data', JSON.stringify({ personal: { fullName: 'Legacy' } }));

    expect(ensureLegacyStorageMigration()).toBe(true);

    const migrated = JSON.parse(localStorage.getItem(RESUME_STORE_PERSIST_KEY) ?? 'null') as {
      state?: { resume?: { personal?: { fullName?: string } }; activeSections?: string[] };
    };
    expect(migrated.state?.resume?.personal?.fullName).toBe('Current format');
    expect(migrated.state?.activeSections).toEqual([]);
    expect(localStorage.getItem('inkless-cat-data')).toBeNull();
  });

  it('falls back to resume-studio-data when inkless-cat-data is an empty string', () => {
    const legacyResume = createEmptyResume();
    legacyResume.personal.fullName = 'Fallback Legacy User';
    localStorage.setItem('inkless-cat-data', '');
    localStorage.setItem('resume-studio-data', JSON.stringify(legacyResume));

    expect(ensureLegacyStorageMigration()).toBe(true);
    expect(localStorage.getItem(RESUME_STORE_PERSIST_KEY)).toContain('Fallback Legacy User');
  });

  it('retains old keys until both legacy store envelopes are written', () => {
    const resume = createEmptyResume();
    resume.personal.fullName = 'Migrated user';
    localStorage.setItem('inkless-cat-data', JSON.stringify(resume));
    localStorage.setItem('inkless-cat-theme', 'dark');

    expect(ensureLegacyStorageMigration()).toBe(true);
    expect(localStorage.getItem(RESUME_STORE_PERSIST_KEY)).not.toBeNull();
    expect(localStorage.getItem(UI_STORE_PERSIST_KEY)).not.toBeNull();
    expect(localStorage.getItem('inkless-cat-data')).toBeNull();
    expect(localStorage.getItem('inkless-cat-theme')).toBeNull();
  });

  it('classifies QuotaExceededError during legacy migration as quota (not corrupt) and supports retry', () => {
    const issueHandler = vi.fn();
    const resume = createEmptyResume();
    resume.personal.fullName = 'Recover after interruption';
    localStorage.setItem('inkless-cat-data', JSON.stringify(resume));
    localStorage.setItem('inkless-cat-theme', 'dark');
    const originalSetItem = localStorage.setItem.bind(localStorage);
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === UI_STORE_PERSIST_KEY) {
        throw new DOMException('quota exceeded', 'QuotaExceededError');
      }
      return originalSetItem(key, value);
    });

    expect(ensureLegacyStorageMigration(issueHandler)).toBe(false);
    expect(issueHandler).toHaveBeenCalledWith(expect.objectContaining({ kind: 'quota' }));
    expect(localStorage.getItem('inkless-cat-data')).not.toBeNull();
    expect(localStorage.getItem('inkless-cat-theme')).toBe('dark');
    expect(localStorage.getItem(RESUME_STORE_PERSIST_KEY)).not.toBeNull();
    expect(localStorage.getItem(UI_STORE_PERSIST_KEY)).toBeNull();

    setItem.mockRestore();
    expect(retryLegacyStorageMigration(issueHandler)).toBe(true);
    expect(isLegacyMigrationBlocked()).toBe(false);
    expect(localStorage.getItem(RESUME_STORE_PERSIST_KEY)).toContain('Recover after interruption');
    expect(localStorage.getItem(UI_STORE_PERSIST_KEY)).not.toBeNull();
    expect(localStorage.getItem('inkless-cat-data')).toBeNull();
  });

  it('classifies QuotaExceededError as quota and generic errors as write without throwing', () => {
    const issueHandler = vi.fn();
    const storage = createBrowserStorage(logger, 'test', issueHandler);
    vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('quota exceeded', 'QuotaExceededError');
    });

    expect(() => storage.setItem('key', 'resume')).not.toThrow();
    expect(issueHandler).toHaveBeenCalledWith(expect.objectContaining({ kind: 'quota' }));

    issueHandler.mockClear();
    vi.spyOn(localStorage, 'setItem').mockImplementationOnce(() => {
      throw new Error('disk i/o error');
    });
    expect(() => storage.setItem('key', 'resume')).not.toThrow();
    expect(issueHandler).toHaveBeenCalledWith(expect.objectContaining({ kind: 'write' }));
  });

  it('reports unavailable browser storage and does not throw from state writes', () => {
    const issueHandler = vi.fn();
    const storage = createBrowserStorage(logger, 'test', issueHandler);
    vi.stubGlobal('localStorage', null);

    expect(() => storage.setItem('key', 'resume')).not.toThrow();

    expect(issueHandler).toHaveBeenCalledWith(expect.objectContaining({ kind: 'unavailable' }));
  });

  it('keeps the original value when writing a recovery copy fails with quota error', () => {
    const issueHandler = vi.fn();
    const storage = createBrowserStorage(logger, 'test', issueHandler);
    localStorage.setItem('key', 'original data');
    storage.preserveExistingBeforeNextWrite();
    const originalSetItem = localStorage.setItem.bind(localStorage);
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === 'key/recovery') {
        throw new DOMException('quota exceeded', 'QuotaExceededError');
      }
      return originalSetItem(key, value);
    });

    storage.setItem('key', 'new data');

    expect(localStorage.getItem('key')).toBe('original data');
    expect(localStorage.getItem('key/recovery')).toBeNull();
    expect(issueHandler).toHaveBeenCalledWith(expect.objectContaining({ kind: 'quota' }));
  });

  it('rejects values over the centralized storage cap without calling localStorage', () => {
    const issueHandler = vi.fn();
    const storage = createBrowserStorage(logger, 'test', issueHandler);
    const setItem = vi.spyOn(localStorage, 'setItem');
    const oversized = 'x'.repeat(Math.floor(MAX_PERSISTED_ITEM_SIZE_BYTES / 2) + 1);

    storage.setItem('key', oversized);

    expect(getPersistedValueSizeBytes(oversized)).toBeGreaterThan(MAX_PERSISTED_ITEM_SIZE_BYTES);
    expect(setItem).not.toHaveBeenCalled();
    expect(issueHandler).toHaveBeenCalledWith(expect.objectContaining({ kind: 'too-large' }));
  });

  it('exposes persistence recovery APIs to inspect, export, clear recovery backups, and reset/unblock storage', async () => {
    const listener = vi.fn();
    const unsubscribe = subscribePersistenceHealth(listener);

    localStorage.setItem(RESUME_STORE_PERSIST_KEY, '{corrupt');
    localStorage.setItem(`${RESUME_STORE_PERSIST_KEY}/recovery`, '{"backup":true}');
    await useResumeStore.persist?.rehydrate();

    expect(getPersistenceHealth().writesBlocked).toBe(true);
    expect(getPersistenceHealth().hasRecoveryBackup).toBe(true);
    expect(readRecoveryBackup(RESUME_STORE_PERSIST_KEY)).toBe('{"backup":true}');
    expect(listener).toHaveBeenCalled();

    const backup = exportRawPersistenceBackup();
    expect(backup.resumeRaw).toBe('{corrupt');
    expect(backup.resumeRecovery).toBe('{"backup":true}');

    expect(clearRecoveryBackup(RESUME_STORE_PERSIST_KEY)).toBe(true);
    expect(readRecoveryBackup(RESUME_STORE_PERSIST_KEY)).toBeNull();

    expect(resetWorkspacePersistence()).toBe(true);
    clearLegacyMigrationBlock();
    expect(getPersistenceHealth().writesBlocked).toBe(false);
    expect(getPersistenceHealth().status).toBe('ok');

    // Subsequent edits persist again after recovery!
    useResumeStore.getState().updateResume((draft) => {
      draft.personal.fullName = 'Recovered Candidate';
    });
    expect(localStorage.getItem(RESUME_STORE_PERSIST_KEY)).toContain('Recovered Candidate');

    unsubscribe();
  });

  it('detects cross-tab storage updates without clobbering active edits and supports reload or dismiss', async () => {
    useResumeStore.getState().updateResume((draft) => {
      draft.personal.fullName = 'Tab A Draft';
    });

    const tabBResume = createEmptyResume();
    tabBResume.personal.fullName = 'Tab B Saved Version';
    const nextRaw = JSON.stringify({
      state: { resume: tabBResume, activeSections: ['experience'] },
      version: 1,
    });
    localStorage.setItem(RESUME_STORE_PERSIST_KEY, nextRaw);

    globalThis.dispatchEvent(
      new StorageEvent('storage', {
        key: RESUME_STORE_PERSIST_KEY,
        newValue: nextRaw,
      }),
    );

    expect(getExternalStorageUpdateState().hasExternalStorageUpdate).toBe(true);
    expect(getExternalStorageUpdateState().updatedKeys).toContain(RESUME_STORE_PERSIST_KEY);
    // Active edits in Tab A are NOT silently clobbered!
    expect(useResumeStore.getState().resume.personal.fullName).toBe('Tab A Draft');

    // Dismissing keeps Tab A edits and clears the banner flag
    dismissExternalUpdate();
    expect(getExternalStorageUpdateState().hasExternalStorageUpdate).toBe(false);
    expect(useResumeStore.getState().resume.personal.fullName).toBe('Tab A Draft');

    // Reloading explicitly applies Tab B's persisted state
    globalThis.dispatchEvent(
      new StorageEvent('storage', {
        key: RESUME_STORE_PERSIST_KEY,
        newValue: nextRaw,
      }),
    );
    expect(await reloadFromStorage()).toBe(true);
    expect(useResumeStore.getState().resume.personal.fullName).toBe('Tab B Saved Version');
    expect(getExternalStorageUpdateState().hasExternalStorageUpdate).toBe(false);
  });

  it('does not falsely mark unavailable localStorage as corrupt/write-blocked during legacy migration', () => {
    const onIssue = vi.fn();
    vi.stubGlobal('localStorage', null);

    expect(ensureLegacyStorageMigration(onIssue)).toBe(false);
    expect(onIssue).toHaveBeenCalledWith(expect.objectContaining({ kind: 'unavailable' }));
    expect(getPersistenceHealth().writesBlocked).toBe(false);
  });
});
