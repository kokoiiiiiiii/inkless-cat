import type { SetStateAction } from 'react';
import type { PersistStorage, StateStorage, StorageValue } from 'zustand/middleware';

import type { StoreLogger } from './logger';
import {
  getLocalStorage,
  getPersistedValueSizeBytes,
  getRecoveryKey,
  isBrowser,
  isQuotaExceededError,
  MAX_PERSISTED_ITEM_SIZE_BYTES,
  StorageIssueError,
  type StorageIssueKind,
} from './storage';

export type StateSetter<T> = (value: SetStateAction<T>) => void;

export const resolveSetStateAction = <T>(input: SetStateAction<T>, current: T): T =>
  typeof input === 'function' ? (input as (prev: T) => T)(current) : input;

export type StorePersistenceStatus = 'ok' | 'blocked' | 'write_error' | 'unavailable';
export type StoreHydrationStatus = 'pending' | 'hydrated' | 'error';

export type StoreWriteOutcome = {
  ok: boolean;
  error: StorageIssueError | null;
  sequence: number;
};

export type StoreHealthEntry = {
  key: string;
  label: string;
  status: StorePersistenceStatus;
  hydration: StoreHydrationStatus;
  writesBlocked: boolean;
  lastErrorKind: StorageIssueKind | null;
  lastErrorMessage: string | null;
  lastSavedAt: number | null;
  writeSequence: number;
  hasRecoveryBackup: boolean;
  hasPersistedData: boolean;
};

export type PersistenceHealthSnapshot = {
  status: StorePersistenceStatus;
  hydration: StoreHydrationStatus;
  writesBlocked: boolean;
  lastErrorKind: StorageIssueKind | null;
  lastErrorMessage: string | null;
  lastSavedAt: number | null;
  writeSequence: number;
  hasRecoveryBackup: boolean;
  hasPersistedData: boolean;
  stores: Record<string, StoreHealthEntry>;
};

export type CreateBrowserStorageOptions = {
  persistKey?: string;
  maxVersion?: number;
};

export type BrowserStateStorage = StateStorage & {
  blockWrites: (reason?: StorageIssueError) => void;
  unblockWrites: () => void;
  isWritesBlocked: () => boolean;
  preserveExistingBeforeNextWrite: () => void;
  markHydration: (status: StoreHydrationStatus, error?: StorageIssueError) => void;
  getHealth: () => StoreHealthEntry;
  getLastWriteOutcome: () => StoreWriteOutcome;
  forceNextWrite: () => void;
  consumeForceNextWrite: () => boolean;
  refreshRecoveryFlag: () => void;
};

type ExternalBlockStatus = {
  blocked: boolean;
  errorKind: StorageIssueKind | null;
  errorMessage: string | null;
};

type ExternalBlockCheck = () => ExternalBlockStatus;

const registeredStorages = new Map<string, BrowserStateStorage>();
const healthListeners = new Set<() => void>();
const externalBlockChecks = new Set<ExternalBlockCheck>();

let cachedHealthSnapshot: PersistenceHealthSnapshot | null = null;

const isPlainRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value));

const safeReadStorageItem = (key: string): string | null => {
  const storage = getLocalStorage();
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
};

const computePersistenceHealth = (): PersistenceHealthSnapshot => {
  const stores: Record<string, StoreHealthEntry> = {};
  let hasBlockedStore = false;
  let hasUnavailableStore = false;
  let hasWriteErrorStore = false;
  let hasPendingHydration = false;
  let hasErrorHydration = false;
  let hasRecoveryBackup = false;
  let hasPersistedData = false;
  let writeSequence = 0;
  let lastSavedAt: number | null = null;
  let lastErrorKind: StorageIssueKind | null = null;
  let lastErrorMessage: string | null = null;

  for (const [key, storage] of registeredStorages) {
    const entry = storage.getHealth();
    stores[key] = entry;
    writeSequence += entry.writeSequence;
    if (entry.lastSavedAt !== null && (lastSavedAt === null || entry.lastSavedAt > lastSavedAt)) {
      lastSavedAt = entry.lastSavedAt;
    }
    if (entry.hasRecoveryBackup) hasRecoveryBackup = true;
    if (entry.hasPersistedData) hasPersistedData = true;
    if (entry.hydration === 'error') hasErrorHydration = true;
    else if (entry.hydration === 'pending') hasPendingHydration = true;

    if (entry.writesBlocked || entry.status === 'blocked') {
      hasBlockedStore = true;
    } else if (entry.status === 'unavailable') {
      hasUnavailableStore = true;
    } else if (entry.status === 'write_error') {
      hasWriteErrorStore = true;
    }

    if (entry.lastErrorKind && !lastErrorKind) {
      lastErrorKind = entry.lastErrorKind;
      lastErrorMessage = entry.lastErrorMessage;
    }
  }

  for (const check of externalBlockChecks) {
    const result = check();
    if (result.blocked) {
      hasBlockedStore = true;
      if (!lastErrorKind && result.errorKind) {
        lastErrorKind = result.errorKind;
        lastErrorMessage = result.errorMessage;
      }
    }
  }

  const hydration: StoreHydrationStatus = hasErrorHydration
    ? 'error'
    : hasPendingHydration
      ? 'pending'
      : 'hydrated';

  const status: StorePersistenceStatus = hasBlockedStore
    ? 'blocked'
    : hasUnavailableStore
      ? 'unavailable'
      : hasWriteErrorStore
        ? 'write_error'
        : 'ok';

  return {
    status,
    hydration,
    writesBlocked: hasBlockedStore,
    lastErrorKind,
    lastErrorMessage,
    lastSavedAt,
    writeSequence,
    hasRecoveryBackup,
    hasPersistedData,
    stores,
  };
};

const notifyHealthListeners = () => {
  cachedHealthSnapshot = null;
  for (const listener of healthListeners) {
    listener();
  }
};

export const registerExternalBlockCheck = (check: ExternalBlockCheck): (() => void) => {
  externalBlockChecks.add(check);
  notifyHealthListeners();
  return () => {
    externalBlockChecks.delete(check);
    notifyHealthListeners();
  };
};

export const refreshPersistenceHealth = (): void => {
  for (const storage of registeredStorages.values()) {
    storage.refreshRecoveryFlag();
  }
  notifyHealthListeners();
};

export const getPersistenceHealth = (): PersistenceHealthSnapshot => {
  if (!cachedHealthSnapshot) {
    cachedHealthSnapshot = computePersistenceHealth();
  }
  return cachedHealthSnapshot;
};

export const subscribePersistenceHealth = (listener: () => void): (() => void) => {
  healthListeners.add(listener);
  return () => {
    healthListeners.delete(listener);
  };
};

export const readRecoveryBackup = (key: string): string | null =>
  safeReadStorageItem(getRecoveryKey(key));

export const readRawPersistedData = (key: string): string | null => safeReadStorageItem(key);

export const clearRecoveryBackup = (key: string): boolean => {
  const storage = getLocalStorage();
  if (!storage) return false;
  try {
    storage.removeItem(getRecoveryKey(key));
    refreshPersistenceHealth();
    return true;
  } catch {
    return false;
  }
};

export const getRegisteredStorage = (key: string): BrowserStateStorage | undefined =>
  registeredStorages.get(key);

export const isPersistenceBlocked = (key?: string): boolean => {
  if (key) {
    const target = registeredStorages.get(key);
    if (target?.isWritesBlocked()) return true;
  }
  return getPersistenceHealth().writesBlocked;
};

export const unblockPersistenceWrites = (key?: string): void => {
  if (key) {
    registeredStorages.get(key)?.unblockWrites();
    return;
  }
  for (const storage of registeredStorages.values()) {
    storage.unblockWrites();
  }
  notifyHealthListeners();
};

export const blockPersistenceWrites = (key: string, reason?: StorageIssueError): void => {
  registeredStorages.get(key)?.blockWrites(reason);
};

export const resetAndUnblockStorage = (keys?: readonly string[]): boolean => {
  const storage = getLocalStorage();
  const targetKeys = keys ?? [...registeredStorages.keys()];
  let ok = true;

  if (storage) {
    for (const key of targetKeys) {
      try {
        storage.removeItem(key);
        storage.removeItem(getRecoveryKey(key));
      } catch {
        ok = false;
      }
    }
  } else {
    ok = false;
  }

  for (const key of targetKeys) {
    const registered = registeredStorages.get(key);
    if (registered) {
      registered.unblockWrites();
      registered.markHydration('hydrated');
      registered.forceNextWrite();
    }
  }
  refreshPersistenceHealth();
  return ok;
};

const validatePersistedEnvelopeString = (raw: string, label: string, maxVersion: number): void => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch (error) {
    throw new StorageIssueError('corrupt', `${label} persisted data is not valid JSON.`, {
      cause: error,
    });
  }

  if (!isPlainRecord(parsed) || !('state' in parsed)) {
    throw new StorageIssueError('corrupt', `${label} persisted envelope is missing its state.`);
  }

  if ('version' in parsed && parsed.version !== undefined) {
    const version = parsed.version;
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) {
      throw new StorageIssueError('corrupt', `${label} persisted version is invalid.`);
    }
    if (version > maxVersion) {
      throw new StorageIssueError(
        'corrupt',
        `${label} persisted version ${version} is newer than supported version ${maxVersion}.`,
      );
    }
  }
};

export const createBrowserStorage = (
  logger: StoreLogger,
  label: string,
  onIssue: (error: StorageIssueError) => void,
  canWrite: () => boolean = () => true,
  options: CreateBrowserStorageOptions = {},
): BrowserStateStorage => {
  const persistKey = options.persistKey;
  let writesBlocked = false;
  let preserveExisting = false;
  let forceWritePending = false;
  let hydration: StoreHydrationStatus = isBrowser ? 'pending' : 'hydrated';
  let status: StorePersistenceStatus = 'ok';
  let lastErrorKind: StorageIssueKind | null = null;
  let lastErrorMessage: string | null = null;
  let lastSavedAt: number | null = null;
  let writeSequence = 0;
  let hasPersistedData = false;
  let hasRecoveryBackup = persistKey
    ? safeReadStorageItem(getRecoveryKey(persistKey)) !== null
    : false;
  let lastWriteOutcome: StoreWriteOutcome = { ok: true, error: null, sequence: 0 };

  const notifyIfRegistered = () => {
    if (persistKey) {
      notifyHealthListeners();
    }
  };

  const syncRecoveryFlag = () => {
    if (!persistKey) return;
    hasRecoveryBackup = safeReadStorageItem(getRecoveryKey(persistKey)) !== null;
  };

  const report = (kind: StorageIssueKind, error: unknown): StorageIssueError => {
    const resolvedKind = kind === 'write' && isQuotaExceededError(error) ? 'quota' : kind;
    const issue =
      error instanceof StorageIssueError
        ? error
        : new StorageIssueError(resolvedKind, `${label} storage ${resolvedKind} failed.`, {
            cause: error,
          });
    logger.error(`${label} storage ${issue.kind} failed`, issue);
    onIssue(issue);
    return issue;
  };

  const browserStorage: BrowserStateStorage = {
    getItem: (key) => {
      if (!isBrowser) return null;
      const storage = getLocalStorage();
      if (!storage) {
        const issue = new StorageIssueError(
          'unavailable',
          `${label} browser storage is unavailable.`,
        );
        status = 'unavailable';
        lastErrorKind = issue.kind;
        lastErrorMessage = issue.message;
        notifyIfRegistered();
        throw issue;
      }
      try {
        const value = storage.getItem(key);
        if (value && getPersistedValueSizeBytes(value) > MAX_PERSISTED_ITEM_SIZE_BYTES) {
          throw new StorageIssueError(
            'too-large',
            `${label} persisted data exceeds its size limit.`,
          );
        }
        if (value !== null && options.maxVersion !== undefined) {
          validatePersistedEnvelopeString(value, label, options.maxVersion);
        }
        hasPersistedData = value !== null;
        syncRecoveryFlag();
        return value;
      } catch (error) {
        const issue =
          error instanceof StorageIssueError
            ? error
            : new StorageIssueError('read', `${label} storage read failed.`, { cause: error });
        lastErrorKind = issue.kind;
        lastErrorMessage = issue.message;
        notifyIfRegistered();
        throw issue;
      }
    },
    setItem: (key, value) => {
      if (!isBrowser) return;
      if (writesBlocked || !canWrite()) {
        status = 'blocked';
        const blockedError = new StorageIssueError(
          lastErrorKind ?? 'corrupt',
          lastErrorMessage ?? `${label} storage writes are blocked until recovered.`,
        );
        lastWriteOutcome = { ok: false, error: blockedError, sequence: writeSequence };
        notifyIfRegistered();
        return;
      }
      if (getPersistedValueSizeBytes(value) > MAX_PERSISTED_ITEM_SIZE_BYTES) {
        const issue = report(
          'too-large',
          new StorageIssueError('too-large', `${label} data exceeds its size limit.`),
        );
        status = 'write_error';
        lastErrorKind = issue.kind;
        lastErrorMessage = issue.message;
        lastWriteOutcome = { ok: false, error: issue, sequence: writeSequence };
        notifyIfRegistered();
        return;
      }
      const storage = getLocalStorage();
      if (!storage) {
        const issue = report(
          'unavailable',
          new StorageIssueError('unavailable', `${label} browser storage is unavailable.`),
        );
        status = 'unavailable';
        lastErrorKind = issue.kind;
        lastErrorMessage = issue.message;
        lastWriteOutcome = { ok: false, error: issue, sequence: writeSequence };
        notifyIfRegistered();
        return;
      }
      try {
        if (preserveExisting) {
          const current = storage.getItem(key);
          const recoveryKey = getRecoveryKey(key);
          if (current !== null && storage.getItem(recoveryKey) === null) {
            storage.setItem(recoveryKey, current);
            hasRecoveryBackup = true;
          }
          preserveExisting = false;
        }
        storage.setItem(key, value);
        writeSequence += 1;
        lastSavedAt = Date.now();
        hasPersistedData = true;
        status = 'ok';
        lastErrorKind = null;
        lastErrorMessage = null;
        lastWriteOutcome = { ok: true, error: null, sequence: writeSequence };
        syncRecoveryFlag();
        notifyIfRegistered();
      } catch (error) {
        const issue = report('write', error);
        status = 'write_error';
        lastErrorKind = issue.kind;
        lastErrorMessage = issue.message;
        lastWriteOutcome = { ok: false, error: issue, sequence: writeSequence };
        notifyIfRegistered();
      }
    },
    removeItem: (key) => {
      if (!isBrowser) return;
      const storage = getLocalStorage();
      if (!storage) {
        const issue = report(
          'unavailable',
          new StorageIssueError('unavailable', `${label} browser storage is unavailable.`),
        );
        status = 'unavailable';
        lastErrorKind = issue.kind;
        lastErrorMessage = issue.message;
        notifyIfRegistered();
        return;
      }
      try {
        storage.removeItem(key);
        hasPersistedData = false;
        writeSequence = 0;
        lastSavedAt = null;
        if (!writesBlocked && status === 'write_error') {
          status = 'ok';
          lastErrorKind = null;
          lastErrorMessage = null;
        }
        syncRecoveryFlag();
        notifyIfRegistered();
      } catch (error) {
        const issue = report('remove', error);
        lastErrorKind = issue.kind;
        lastErrorMessage = issue.message;
        notifyIfRegistered();
      }
    },
    blockWrites: (reason) => {
      writesBlocked = true;
      status = 'blocked';
      if (reason) {
        lastErrorKind = reason.kind;
        lastErrorMessage = reason.message;
      } else if (!lastErrorKind) {
        lastErrorKind = 'corrupt';
        lastErrorMessage = `${label} storage writes are blocked.`;
      }
      syncRecoveryFlag();
      notifyIfRegistered();
    },
    unblockWrites: () => {
      writesBlocked = false;
      preserveExisting = false;
      if (status === 'blocked' || status === 'write_error' || status === 'unavailable') {
        status = 'ok';
      }
      lastErrorKind = null;
      lastErrorMessage = null;
      syncRecoveryFlag();
      notifyIfRegistered();
    },
    isWritesBlocked: () => writesBlocked || !canWrite(),
    preserveExistingBeforeNextWrite: () => {
      preserveExisting = true;
    },
    markHydration: (nextStatus, error) => {
      hydration = nextStatus;
      if (nextStatus === 'error') {
        if (error) {
          lastErrorKind = error.kind;
          lastErrorMessage = error.message;
          status = error.kind === 'unavailable' ? 'unavailable' : 'blocked';
        } else if (status === 'ok') {
          status = 'blocked';
        }
      } else if (
        nextStatus === 'hydrated' &&
        !writesBlocked &&
        canWrite() &&
        (status === 'unavailable' || status === 'blocked')
      ) {
        status = 'ok';
        lastErrorKind = null;
        lastErrorMessage = null;
      }
      syncRecoveryFlag();
      notifyIfRegistered();
    },
    getHealth: () => ({
      key: persistKey ?? label,
      label,
      status: writesBlocked || !canWrite() ? 'blocked' : status,
      hydration,
      writesBlocked: writesBlocked || !canWrite(),
      lastErrorKind,
      lastErrorMessage,
      lastSavedAt,
      writeSequence,
      hasRecoveryBackup,
      hasPersistedData,
    }),
    getLastWriteOutcome: () => lastWriteOutcome,
    forceNextWrite: () => {
      forceWritePending = true;
    },
    consumeForceNextWrite: () => {
      const pending = forceWritePending;
      forceWritePending = false;
      return pending;
    },
    refreshRecoveryFlag: () => {
      syncRecoveryFlag();
    },
  };

  if (persistKey) {
    registeredStorages.set(persistKey, browserStorage);
    notifyHealthListeners();
  }

  return browserStorage;
};

const areShallowEqualObjects = (left: unknown, right: unknown): boolean => {
  if (Object.is(left, right)) return true;
  if (!isPlainRecord(left) || !isPlainRecord(right)) return false;
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) return false;
  for (const key of leftKeys) {
    if (!Object.prototype.hasOwnProperty.call(right, key)) return false;
    if (!Object.is(left[key], right[key])) return false;
  }
  return true;
};

const copyShallowObject = <T>(value: T): T => (isPlainRecord(value) ? { ...value } : value);

/**
 * PersistStorage wrapper that avoids JSON.stringify and localStorage.setItem
 * when none of the partialized state references changed (e.g., ephemeral UI toggles).
 */
export const createShallowSkipPersistStorage = <S>(
  browserStorage: BrowserStateStorage,
  initialPartializedState?: S,
  initialVersion?: number,
): PersistStorage<S> => {
  let lastObservedState: S | null =
    initialPartializedState === undefined ? null : copyShallowObject(initialPartializedState);
  let lastObservedVersion: number | undefined = initialVersion;

  return {
    getItem: (name) => {
      const raw = browserStorage.getItem(name);
      if (raw === null || typeof raw !== 'string') {
        return null;
      }
      const parsed = JSON.parse(raw) as StorageValue<S>;
      lastObservedState = copyShallowObject(parsed.state);
      lastObservedVersion = parsed.version;
      return parsed;
    },
    setItem: (name, value) => {
      const forced = browserStorage.consumeForceNextWrite();
      if (
        !forced &&
        lastObservedState !== null &&
        value.version === lastObservedVersion &&
        areShallowEqualObjects(value.state, lastObservedState)
      ) {
        return;
      }
      browserStorage.setItem(name, JSON.stringify(value));
      if (browserStorage.getLastWriteOutcome().ok) {
        lastObservedState = copyShallowObject(value.state);
        lastObservedVersion = value.version;
      }
    },
    removeItem: (name) => {
      browserStorage.removeItem(name);
    },
  };
};

export const withStoreErrorBoundary = <T>(
  logger: StoreLogger,
  actionName: string,
  action: () => T,
): T => {
  try {
    return action();
  } catch (error) {
    logger.error(`${actionName} failed`, error);
    throw error;
  }
};
