export const RESUME_STORE_PERSIST_KEY = 'inkless-cat/resume-store';
export const UI_STORE_PERSIST_KEY = 'inkless-cat/ui-store';

export const MAX_PERSISTED_ITEM_SIZE_BYTES = 8 * 1024 * 1024;

export type StorageIssueKind =
  | 'unavailable'
  | 'read'
  | 'write'
  | 'quota'
  | 'remove'
  | 'too-large'
  | 'corrupt';

export class StorageIssueError extends Error {
  readonly kind: StorageIssueKind;

  constructor(kind: StorageIssueKind, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'StorageIssueError';
    this.kind = kind;
  }
}

export const isBrowser = globalThis.window !== undefined;

export const getLocalStorage = (): Storage | null => {
  if (!isBrowser) return null;
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
};

export const getPersistedValueSizeBytes = (value: string): number => value.length * 2;

export const getRecoveryKey = (key: string): string => `${key}/recovery`;

export const isQuotaExceededError = (error: unknown): boolean => {
  if (error instanceof StorageIssueError) {
    return error.kind === 'quota';
  }
  if (!error || typeof error !== 'object') {
    return false;
  }
  const candidate = error as { name?: unknown; code?: unknown };
  return (
    candidate.name === 'QuotaExceededError' ||
    candidate.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    candidate.code === 22 ||
    candidate.code === 1014
  );
};
