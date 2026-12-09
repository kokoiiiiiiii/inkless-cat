import {
  createDefaultWorkspace,
  ensureLegacyStorageMigration,
  isLegacyMigrationBlocked,
  type PersistedResumeStoreState,
  registerStorageRehydrator,
  reportPersistenceIssue,
  RESUME_STORE_PERSIST_VERSION,
  sanitizePersistedResumeStoreState,
} from '@entities/workspace';
import { createStoreLogger } from '@shared/lib/logger';
import { RESUME_STORE_PERSIST_KEY, StorageIssueError } from '@shared/lib/storage';
import {
  createBrowserStorage,
  createShallowSkipPersistStorage,
  withStoreErrorBoundary,
} from '@shared/lib/store';
import { produce } from 'immer';
import type { ReactNode } from 'react';
import { devtools, persist } from 'zustand/middleware';
import { shallow } from 'zustand/shallow';
import { createWithEqualityFn } from 'zustand/traditional';

import { normalizeResumeDraft, normalizeResumeSchema } from '../lib/normalizers';
import type { ActiveSectionKey } from '../selectors';
import { deriveSectionsFromResume, sanitizeSections } from '../selectors';
import type { ResumeData } from '../types';

export const MAX_RESUME_HISTORY = 50;
export const RESUME_HISTORY_COALESCE_MS = 400;

export type ResumeHistorySnapshot = {
  resume: ResumeData;
  activeSections: ActiveSectionKey[];
};

type ResumeUpdater = (draft: ResumeData) => void;

type UpdateResumeInput = ResumeData | ResumeUpdater;

type UpdateResumeOptions = {
  markDirty?: boolean;
  syncSections?: boolean;
  recordHistory?: boolean;
  historyKey?: string;
};

type ReplaceStateOptions = {
  history?: 'push' | 'clear';
};

type ResumeStoreState = {
  resume: ResumeData;
  activeSections: ActiveSectionKey[];
  hasResumeChanges: boolean;
  /** In-memory epoch for whole-workspace replacements; intentionally excluded from persistence. */
  workspaceGeneration: number;
  /** In-memory revision for resume and section edits; intentionally excluded from persistence. */
  workspaceRevision: number;
  /** Monotonic in-memory identity for personal.summary edits; excluded from persistence. */
  personalSummaryRevision: number;
  /** Bounded in-memory undo stack; intentionally excluded from persistence. */
  past: ResumeHistorySnapshot[];
  /** Bounded in-memory redo stack; intentionally excluded from persistence. */
  future: ResumeHistorySnapshot[];
  /** Derived convenience flags kept in sync with `past`/`future`; excluded from persistence. */
  canUndo: boolean;
  canRedo: boolean;
};

type ActiveSectionsInput = ActiveSectionKey[] | ((prev: ActiveSectionKey[]) => ActiveSectionKey[]);

type UpdateActiveSectionsOptions = {
  allowEmpty?: boolean;
  recordHistory?: boolean;
};

type ResumeStore = ResumeStoreState & {
  updateResume: (updater: UpdateResumeInput, options?: UpdateResumeOptions) => void;
  updateActiveSections: (input: ActiveSectionsInput, options?: UpdateActiveSectionsOptions) => void;
  setHasResumeChanges: (value: boolean) => void;
  replaceState: (
    nextResume: ResumeData,
    nextSections?: ActiveSectionKey[],
    options?: ReplaceStateOptions,
  ) => void;
  resetState: (nextResume?: ResumeData) => void;
  undoResume: () => boolean;
  redoResume: () => boolean;
  clearHistory: () => void;
};

const logger = createStoreLogger('resume');
const reportResumeStorageIssue = (error: StorageIssueError) =>
  reportPersistenceIssue(error, 'resume');
ensureLegacyStorageMigration(reportResumeStorageIssue);
const resumeStorage = createBrowserStorage(
  logger,
  'resume',
  reportResumeStorageIssue,
  () => !isLegacyMigrationBlocked(),
  {
    persistKey: RESUME_STORE_PERSIST_KEY,
    maxVersion: RESUME_STORE_PERSIST_VERSION,
  },
);

let lastHistoryCommit: { timestamp: number; key: string } | null = null;

const pushHistorySnapshot = (
  stack: readonly ResumeHistorySnapshot[],
  snapshot: ResumeHistorySnapshot,
): ResumeHistorySnapshot[] => {
  const next = [...stack, snapshot];
  return next.length > MAX_RESUME_HISTORY ? next.slice(next.length - MAX_RESUME_HISTORY) : next;
};

const createNormalizedResume = (value?: ResumeData): ResumeData =>
  normalizeResumeSchema(value ?? createDefaultWorkspace().resume, { clone: true });

const createInitialState = (): ResumeStoreState => {
  const defaults = createDefaultWorkspace();
  const normalized = createNormalizedResume(defaults.resume);

  return {
    resume: normalized,
    activeSections: sanitizeSections(defaults.activeSections, normalized, {
      fallbackToDefaults: true,
    }),
    hasResumeChanges: false,
    workspaceGeneration: 0,
    workspaceRevision: 0,
    personalSummaryRevision: 0,
    past: [],
    future: [],
    canUndo: false,
    canRedo: false,
  };
};

const initialResumeState = createInitialState();
const resumePersistStorage = createShallowSkipPersistStorage<PersistedResumeStoreState>(
  resumeStorage,
  {
    resume: initialResumeState.resume,
    activeSections: initialResumeState.activeSections,
  },
  RESUME_STORE_PERSIST_VERSION,
);

export const useResumeStore = createWithEqualityFn<ResumeStore>()(
  devtools(
    persist(
      (set, get) => ({
        ...initialResumeState,
        updateResume: (updater, options: UpdateResumeOptions = {}) =>
          withStoreErrorBoundary(logger, 'updateResume', () => {
            const {
              markDirty = true,
              syncSections = true,
              recordHistory = true,
              historyKey = 'updateResume',
            } = options;
            set(
              (state) => {
                const nextResume =
                  typeof updater === 'function'
                    ? produce(state.resume, (draft: ResumeData) => {
                        updater(draft);
                        normalizeResumeDraft(draft);
                      })
                    : normalizeResumeSchema(updater, { clone: true });
                const nextSections = syncSections
                  ? sanitizeSections(state.activeSections, nextResume)
                  : state.activeSections;
                const sectionsChanged =
                  nextSections.length !== state.activeSections.length ||
                  nextSections.some((section, index) => section !== state.activeSections[index]);
                const changed = nextResume !== state.resume || sectionsChanged;

                let nextPast = state.past;
                let nextFuture = state.future;

                if (changed && recordHistory) {
                  const now = Date.now();
                  const shouldCoalesce =
                    state.past.length > 0 &&
                    lastHistoryCommit !== null &&
                    lastHistoryCommit.key === historyKey &&
                    now - lastHistoryCommit.timestamp <= RESUME_HISTORY_COALESCE_MS;

                  if (!shouldCoalesce) {
                    nextPast = pushHistorySnapshot(state.past, {
                      resume: state.resume,
                      activeSections: state.activeSections,
                    });
                  }
                  nextFuture = [];
                  lastHistoryCommit = { timestamp: now, key: historyKey };
                }

                return {
                  resume: nextResume,
                  activeSections: nextSections,
                  hasResumeChanges: markDirty ? true : state.hasResumeChanges,
                  workspaceRevision: state.workspaceRevision + Number(changed),
                  personalSummaryRevision:
                    state.personalSummaryRevision +
                    Number(nextResume.personal.summary !== state.resume.personal.summary),
                  past: nextPast,
                  future: nextFuture,
                  canUndo: nextPast.length > 0,
                  canRedo: nextFuture.length > 0,
                };
              },
              false,
              'resume/updateResume',
            );
          }),
        updateActiveSections: (input, options?: UpdateActiveSectionsOptions) =>
          withStoreErrorBoundary(logger, 'updateActiveSections', () =>
            set(
              (state) => {
                const next = typeof input === 'function' ? input(state.activeSections) : input;
                const activeSections = sanitizeSections(next, state.resume, {
                  fallbackToDefaults: !options?.allowEmpty,
                });
                const changed =
                  activeSections.length !== state.activeSections.length ||
                  activeSections.some((section, index) => section !== state.activeSections[index]);
                if (!changed) return state;

                const recordHistory = options?.recordHistory ?? true;
                const nextPast = recordHistory
                  ? pushHistorySnapshot(state.past, {
                      resume: state.resume,
                      activeSections: state.activeSections,
                    })
                  : state.past;
                const nextFuture = recordHistory ? [] : state.future;
                if (recordHistory) {
                  lastHistoryCommit = null;
                }

                return {
                  activeSections,
                  workspaceRevision: state.workspaceRevision + 1,
                  past: nextPast,
                  future: nextFuture,
                  canUndo: nextPast.length > 0,
                  canRedo: nextFuture.length > 0,
                };
              },
              false,
              'resume/updateActiveSections',
            ),
          ),
        setHasResumeChanges: (value) =>
          withStoreErrorBoundary(logger, 'setHasResumeChanges', () =>
            set({ hasResumeChanges: value }, false, 'resume/setHasResumeChanges'),
          ),
        replaceState: (nextResume, nextSections, options?: ReplaceStateOptions) =>
          withStoreErrorBoundary(logger, 'replaceState', () =>
            set(
              (state) => {
                const normalized = createNormalizedResume(nextResume);
                const historyMode = options?.history ?? 'push';
                const nextPast =
                  historyMode === 'clear'
                    ? []
                    : pushHistorySnapshot(state.past, {
                        resume: state.resume,
                        activeSections: state.activeSections,
                      });
                lastHistoryCommit = null;

                return {
                  resume: normalized,
                  activeSections: sanitizeSections(nextSections, normalized, {
                    fallbackToDefaults: nextSections === undefined || nextSections.length > 0,
                  }),
                  hasResumeChanges: false,
                  workspaceGeneration: state.workspaceGeneration + 1,
                  workspaceRevision: state.workspaceRevision + 1,
                  personalSummaryRevision: state.personalSummaryRevision + 1,
                  past: nextPast,
                  future: [],
                  canUndo: nextPast.length > 0,
                  canRedo: false,
                };
              },
              false,
              'resume/replaceState',
            ),
          ),
        resetState: (nextResume) =>
          withStoreErrorBoundary(logger, 'resetState', () =>
            set(
              (state) => {
                const normalized = createNormalizedResume(nextResume);
                const nextPast = pushHistorySnapshot(state.past, {
                  resume: state.resume,
                  activeSections: state.activeSections,
                });
                lastHistoryCommit = null;

                return {
                  resume: normalized,
                  activeSections: deriveSectionsFromResume(normalized),
                  hasResumeChanges: false,
                  workspaceGeneration: state.workspaceGeneration + 1,
                  workspaceRevision: state.workspaceRevision + 1,
                  personalSummaryRevision: state.personalSummaryRevision + 1,
                  past: nextPast,
                  future: [],
                  canUndo: nextPast.length > 0,
                  canRedo: false,
                };
              },
              false,
              'resume/resetState',
            ),
          ),
        undoResume: () =>
          withStoreErrorBoundary(logger, 'undoResume', () => {
            const current = get();
            if (current.past.length === 0) return false;
            const previous = current.past.at(-1);
            if (!previous) return false;

            const nextPast = current.past.slice(0, -1);
            const nextFuture = pushHistorySnapshot(current.future, {
              resume: current.resume,
              activeSections: current.activeSections,
            });
            lastHistoryCommit = null;

            set(
              {
                resume: previous.resume,
                activeSections: previous.activeSections,
                hasResumeChanges: true,
                workspaceRevision: current.workspaceRevision + 1,
                personalSummaryRevision:
                  current.personalSummaryRevision +
                  Number(previous.resume.personal.summary !== current.resume.personal.summary),
                past: nextPast,
                future: nextFuture,
                canUndo: nextPast.length > 0,
                canRedo: nextFuture.length > 0,
              },
              false,
              'resume/undoResume',
            );
            return true;
          }),
        redoResume: () =>
          withStoreErrorBoundary(logger, 'redoResume', () => {
            const current = get();
            if (current.future.length === 0) return false;
            const next = current.future.at(-1);
            if (!next) return false;

            const nextFuture = current.future.slice(0, -1);
            const nextPast = pushHistorySnapshot(current.past, {
              resume: current.resume,
              activeSections: current.activeSections,
            });
            lastHistoryCommit = null;

            set(
              {
                resume: next.resume,
                activeSections: next.activeSections,
                hasResumeChanges: true,
                workspaceRevision: current.workspaceRevision + 1,
                personalSummaryRevision:
                  current.personalSummaryRevision +
                  Number(next.resume.personal.summary !== current.resume.personal.summary),
                past: nextPast,
                future: nextFuture,
                canUndo: nextPast.length > 0,
                canRedo: nextFuture.length > 0,
              },
              false,
              'resume/redoResume',
            );
            return true;
          }),
        clearHistory: () =>
          withStoreErrorBoundary(logger, 'clearHistory', () => {
            lastHistoryCommit = null;
            const current = get();
            if (current.past.length === 0 && current.future.length === 0) return;
            set(
              {
                past: [],
                future: [],
                canUndo: false,
                canRedo: false,
              },
              false,
              'resume/clearHistory',
            );
          }),
      }),
      {
        name: RESUME_STORE_PERSIST_KEY,
        version: RESUME_STORE_PERSIST_VERSION,
        storage: resumePersistStorage,
        migrate: (persistedState, version) => {
          if (version > RESUME_STORE_PERSIST_VERSION) {
            throw new StorageIssueError(
              'corrupt',
              `Resume store version ${version} is newer than supported version ${RESUME_STORE_PERSIST_VERSION}.`,
            );
          }
          return sanitizePersistedResumeStoreState(persistedState);
        },
        merge: (persistedState, currentState) => {
          if (persistedState === undefined) return currentState;
          try {
            return { ...currentState, ...sanitizePersistedResumeStoreState(persistedState) };
          } catch (error) {
            const issue =
              error instanceof StorageIssueError
                ? error
                : new StorageIssueError('corrupt', 'Resume store merge failed.', { cause: error });
            resumeStorage.blockWrites(issue);
            throw issue;
          }
        },
        partialize: ({ resume, activeSections }) => ({
          resume,
          activeSections,
        }),
        onRehydrateStorage: () => (_state, error) => {
          if (error) {
            logger.error('Resume store rehydration failed', error);
            const issue =
              error instanceof StorageIssueError
                ? error
                : new StorageIssueError('corrupt', 'Resume store rehydration failed.', {
                    cause: error,
                  });
            if (issue.kind !== 'unavailable') {
              resumeStorage.blockWrites(issue);
            }
            resumeStorage.markHydration('error', issue);
            reportResumeStorageIssue(issue);
            return;
          }
          lastHistoryCommit = null;
          resumeStorage.markHydration('hydrated');
          logger.info('Resume store rehydrated');
        },
      },
    ),
    {
      name: 'resume-store',
      enabled: Boolean(import.meta.env?.DEV) && import.meta.env?.MODE !== 'test',
    },
  ),
);

registerStorageRehydrator(RESUME_STORE_PERSIST_KEY, async () => {
  await useResumeStore.persist?.rehydrate();
  useResumeStore.setState((state) => ({
    workspaceGeneration: state.workspaceGeneration + 1,
    workspaceRevision: state.workspaceRevision + 1,
    personalSummaryRevision: state.personalSummaryRevision + 1,
  }));
  useResumeStore.getState().clearHistory();
});

export const selectCanUndo = (state: ResumeStoreState): boolean => state.canUndo;
export const selectCanRedo = (state: ResumeStoreState): boolean => state.canRedo;

export const useResumeState = () =>
  useResumeStore(
    (state) => ({
      resume: state.resume,
      activeSections: state.activeSections,
      hasResumeChanges: state.hasResumeChanges,
    }),
    shallow,
  );

export const useResumeActions = () =>
  useResumeStore(
    (state) => ({
      updateResume: state.updateResume,
      updateActiveSections: state.updateActiveSections,
      setHasResumeChanges: state.setHasResumeChanges,
      replaceState: state.replaceState,
      resetState: state.resetState,
      undoResume: state.undoResume,
      redoResume: state.redoResume,
      clearHistory: state.clearHistory,
    }),
    shallow,
  );

export const useResumeHistory = () =>
  useResumeStore(
    (state) => ({
      canUndo: state.canUndo,
      canRedo: state.canRedo,
      undoCount: state.past.length,
      redoCount: state.future.length,
      undoResume: state.undoResume,
      redoResume: state.redoResume,
      clearHistory: state.clearHistory,
    }),
    shallow,
  );

export const useResumeSelector = <T,>(selector: (state: ResumeStoreState) => T): T =>
  useResumeStore(selector);

type ResumeStoreProviderProps = {
  children: ReactNode;
};

export const ResumeStoreProvider = ({ children }: ResumeStoreProviderProps) => children;
