import { isBrowser, RESUME_STORE_PERSIST_KEY, UI_STORE_PERSIST_KEY } from '@shared/lib/storage';
import { getPersistenceHealth, refreshPersistenceHealth } from '@shared/lib/store';
import { useSyncExternalStore } from 'react';

export type ExternalStorageUpdateState = {
  hasExternalStorageUpdate: boolean;
  updatedKeys: readonly string[];
  lastDetectedAt: number | null;
};

type StoreRehydrator = () => Promise<void> | void;

const WATCHED_STORAGE_KEYS = new Set<string>([RESUME_STORE_PERSIST_KEY, UI_STORE_PERSIST_KEY]);

const rehydrators = new Map<string, StoreRehydrator>();
const listeners = new Set<() => void>();

let listenerAttached = false;
let state: ExternalStorageUpdateState = {
  hasExternalStorageUpdate: false,
  updatedKeys: [],
  lastDetectedAt: null,
};

const emit = () => {
  for (const listener of listeners) {
    listener();
  }
};

const handleStorageEvent = (event: StorageEvent) => {
  if (event.key === null) {
    state = {
      hasExternalStorageUpdate: true,
      updatedKeys: [RESUME_STORE_PERSIST_KEY, UI_STORE_PERSIST_KEY],
      lastDetectedAt: Date.now(),
    };
    emit();
    return;
  }

  if (!WATCHED_STORAGE_KEYS.has(event.key)) {
    return;
  }

  const nextKeys = state.updatedKeys.includes(event.key)
    ? state.updatedKeys
    : [...state.updatedKeys, event.key];

  state = {
    hasExternalStorageUpdate: true,
    updatedKeys: nextKeys,
    lastDetectedAt: Date.now(),
  };
  emit();
};

export const startCrossTabStorageSync = (): void => {
  if (!isBrowser || listenerAttached) return;
  globalThis.window.addEventListener('storage', handleStorageEvent);
  listenerAttached = true;
};

export const stopCrossTabStorageSync = (): void => {
  if (!isBrowser || !listenerAttached) return;
  globalThis.window.removeEventListener('storage', handleStorageEvent);
  listenerAttached = false;
};

export const registerStorageRehydrator = (
  key: string,
  rehydrate: StoreRehydrator,
): (() => void) => {
  rehydrators.set(key, rehydrate);
  startCrossTabStorageSync();
  return () => {
    rehydrators.delete(key);
  };
};

export const getExternalStorageUpdateState = (): ExternalStorageUpdateState => state;

export const subscribeExternalStorageUpdate = (listener: () => void): (() => void) => {
  listeners.add(listener);
  startCrossTabStorageSync();
  return () => {
    listeners.delete(listener);
  };
};

export const useExternalStorageUpdate = (): ExternalStorageUpdateState =>
  useSyncExternalStore(
    subscribeExternalStorageUpdate,
    getExternalStorageUpdateState,
    getExternalStorageUpdateState,
  );

export const dismissExternalUpdate = (): void => {
  if (!state.hasExternalStorageUpdate && state.updatedKeys.length === 0) return;
  state = {
    hasExternalStorageUpdate: false,
    updatedKeys: [],
    lastDetectedAt: null,
  };
  emit();
};

export const reloadFromStorage = async (): Promise<boolean> => {
  const keysToReload =
    state.updatedKeys.length > 0 ? [...state.updatedKeys] : [...rehydrators.keys()];

  for (const key of keysToReload) {
    const rehydrate = rehydrators.get(key);
    if (rehydrate) {
      await rehydrate();
    }
  }

  refreshPersistenceHealth();
  const health = getPersistenceHealth();
  if (!health.writesBlocked && health.hydration !== 'error') {
    dismissExternalUpdate();
    return true;
  }
  return false;
};

export const resetExternalStorageSyncForTests = (): void => {
  state = {
    hasExternalStorageUpdate: false,
    updatedKeys: [],
    lastDetectedAt: null,
  };
  emit();
};
