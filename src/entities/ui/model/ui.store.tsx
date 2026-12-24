import type { ResumeTemplate } from '@entities/template';
import {
  createDefaultWorkspace,
  ensureLegacyStorageMigration,
  isLegacyMigrationBlocked,
  type PersistedUIStoreState,
  registerStorageRehydrator,
  reportPersistenceIssue,
  resolveSafeTemplateId,
  sanitizePersistedUIStoreState,
  UI_STORE_PERSIST_VERSION,
} from '@entities/workspace';
import { createStoreLogger } from '@shared/lib/logger';
import { isBrowser, StorageIssueError, UI_STORE_PERSIST_KEY } from '@shared/lib/storage';
import {
  createBrowserStorage,
  createShallowSkipPersistStorage,
  resolveSetStateAction,
  StateSetter,
  withStoreErrorBoundary,
} from '@shared/lib/store';
import type { ReactNode } from 'react';
import { devtools, persist } from 'zustand/middleware';
import { shallow } from 'zustand/shallow';
import { createWithEqualityFn } from 'zustand/traditional';

import type { MobileView, ThemeMode } from './types';

export type ReplaceUIStateInput = {
  theme: ThemeMode;
  templateId: string;
  customTemplates: ResumeTemplate[];
  resetPanels?: boolean;
  mobileView?: MobileView;
};

type UIStoreState = {
  theme: ThemeMode;
  templateId: string;
  customTemplates: ResumeTemplate[];
  templatePanelOpen: boolean;
  modulePanelOpen: boolean;
  mobileView: MobileView;
  /** Monotonic in-memory revision for persisted UI changes; excluded from persistence. */
  uiRevision: number;
};

type UIStoreActions = {
  setTheme: StateSetter<ThemeMode>;
  setTemplateId: StateSetter<string>;
  setCustomTemplates: StateSetter<ResumeTemplate[]>;
  setTemplatePanelOpen: StateSetter<boolean>;
  setModulePanelOpen: StateSetter<boolean>;
  setMobileView: StateSetter<MobileView>;
  resetPanels: () => void;
  replaceUIState: (next: ReplaceUIStateInput) => void;
};

type UIStore = UIStoreState & UIStoreActions;

const logger = createStoreLogger('ui');
const reportUIStorageIssue = (error: StorageIssueError) => reportPersistenceIssue(error, 'ui');
ensureLegacyStorageMigration(reportUIStorageIssue);
const uiStorage = createBrowserStorage(
  logger,
  'ui',
  reportUIStorageIssue,
  () => !isLegacyMigrationBlocked(),
  {
    persistKey: UI_STORE_PERSIST_KEY,
    maxVersion: UI_STORE_PERSIST_VERSION,
  },
);

const syncDocumentTheme = (theme: ThemeMode) => {
  if (!isBrowser) return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.documentElement.dataset.theme = theme;
};

const createInitialState = (): UIStoreState => {
  const defaults = createDefaultWorkspace();

  syncDocumentTheme(defaults.theme);

  return {
    theme: defaults.theme,
    templateId: defaults.templateId,
    customTemplates: defaults.customTemplates,
    templatePanelOpen: false,
    modulePanelOpen: false,
    mobileView: 'editor',
    uiRevision: 0,
  };
};

const initialUIState = createInitialState();
const uiPersistStorage = createShallowSkipPersistStorage<PersistedUIStoreState>(
  uiStorage,
  {
    theme: initialUIState.theme,
    templateId: initialUIState.templateId,
    customTemplates: initialUIState.customTemplates,
  },
  UI_STORE_PERSIST_VERSION,
);

export const useUIStore = createWithEqualityFn<UIStore>()(
  devtools(
    persist(
      (set) => ({
        ...initialUIState,
        setTheme: (value) =>
          withStoreErrorBoundary(logger, 'setTheme', () =>
            set(
              (state) => {
                const next = resolveSetStateAction(value, state.theme);
                syncDocumentTheme(next);
                return {
                  theme: next,
                  uiRevision: state.uiRevision + Number(next !== state.theme),
                };
              },
              false,
              'ui/setTheme',
            ),
          ),
        setTemplateId: (value) =>
          withStoreErrorBoundary(logger, 'setTemplateId', () =>
            set(
              (state) => {
                const next = resolveSetStateAction(value, state.templateId);
                return {
                  templateId: next,
                  uiRevision: state.uiRevision + Number(next !== state.templateId),
                };
              },
              false,
              'ui/setTemplateId',
            ),
          ),
        setCustomTemplates: (value) =>
          withStoreErrorBoundary(logger, 'setCustomTemplates', () =>
            set(
              (state) => {
                const next = resolveSetStateAction(value, state.customTemplates);
                return {
                  customTemplates: next,
                  uiRevision: state.uiRevision + Number(next !== state.customTemplates),
                };
              },
              false,
              'ui/setCustomTemplates',
            ),
          ),
        setTemplatePanelOpen: (value) =>
          withStoreErrorBoundary(logger, 'setTemplatePanelOpen', () =>
            set(
              (state) => ({
                templatePanelOpen: resolveSetStateAction(value, state.templatePanelOpen),
              }),
              false,
              'ui/setTemplatePanelOpen',
            ),
          ),
        setModulePanelOpen: (value) =>
          withStoreErrorBoundary(logger, 'setModulePanelOpen', () =>
            set(
              (state) => ({ modulePanelOpen: resolveSetStateAction(value, state.modulePanelOpen) }),
              false,
              'ui/setModulePanelOpen',
            ),
          ),
        setMobileView: (value) =>
          withStoreErrorBoundary(logger, 'setMobileView', () =>
            set(
              (state) => ({ mobileView: resolveSetStateAction(value, state.mobileView) }),
              false,
              'ui/setMobileView',
            ),
          ),
        resetPanels: () =>
          withStoreErrorBoundary(logger, 'resetPanels', () =>
            set(
              () => ({
                templatePanelOpen: false,
                modulePanelOpen: false,
              }),
              false,
              'ui/resetPanels',
            ),
          ),
        replaceUIState: (next) =>
          withStoreErrorBoundary(logger, 'replaceUIState', () =>
            set(
              (state) => {
                const nextTemplates = [...next.customTemplates];
                const safeTemplateId = resolveSafeTemplateId(next.templateId, nextTemplates);
                syncDocumentTheme(next.theme);
                return {
                  theme: next.theme,
                  templateId: safeTemplateId,
                  customTemplates: nextTemplates,
                  templatePanelOpen: next.resetPanels ? false : state.templatePanelOpen,
                  modulePanelOpen: next.resetPanels ? false : state.modulePanelOpen,
                  mobileView: next.mobileView ?? state.mobileView,
                  uiRevision: state.uiRevision + 1,
                };
              },
              false,
              'ui/replaceUIState',
            ),
          ),
      }),
      {
        name: UI_STORE_PERSIST_KEY,
        version: UI_STORE_PERSIST_VERSION,
        storage: uiPersistStorage,
        migrate: (persistedState, version) => {
          if (version > UI_STORE_PERSIST_VERSION) {
            throw new StorageIssueError(
              'corrupt',
              `UI store version ${version} is newer than supported version ${UI_STORE_PERSIST_VERSION}.`,
            );
          }
          return sanitizePersistedUIStoreState(persistedState, (error) => {
            uiStorage.preserveExistingBeforeNextWrite();
            reportUIStorageIssue(error);
          });
        },
        merge: (persistedState, currentState) => {
          if (persistedState === undefined) return currentState;
          try {
            return {
              ...currentState,
              ...sanitizePersistedUIStoreState(persistedState, (error) => {
                uiStorage.preserveExistingBeforeNextWrite();
                reportUIStorageIssue(error);
              }),
            };
          } catch (error) {
            const issue =
              error instanceof StorageIssueError
                ? error
                : new StorageIssueError('corrupt', 'UI store merge failed.', { cause: error });
            uiStorage.blockWrites(issue);
            throw issue;
          }
        },
        partialize: ({ theme, templateId, customTemplates }) => ({
          theme,
          templateId,
          customTemplates,
        }),
        onRehydrateStorage: () => (state, error) => {
          if (error) {
            logger.error('UI store rehydration failed', error);
            const issue =
              error instanceof StorageIssueError
                ? error
                : new StorageIssueError('corrupt', 'UI store rehydration failed.', {
                    cause: error,
                  });
            if (issue.kind !== 'unavailable') {
              uiStorage.blockWrites(issue);
            }
            uiStorage.markHydration('error', issue);
            reportUIStorageIssue(issue);
            return;
          }
          if (state) {
            syncDocumentTheme(state.theme);
          }
          uiStorage.markHydration('hydrated');
          logger.info('UI store rehydrated');
        },
      },
    ),
    {
      name: 'ui-store',
      enabled: Boolean(import.meta.env?.DEV) && import.meta.env?.MODE !== 'test',
    },
  ),
);

registerStorageRehydrator(UI_STORE_PERSIST_KEY, async () => {
  await useUIStore.persist?.rehydrate();
});

export const useUIState = () =>
  useUIStore(
    (state) => ({
      theme: state.theme,
      templateId: state.templateId,
      customTemplates: state.customTemplates,
      templatePanelOpen: state.templatePanelOpen,
      modulePanelOpen: state.modulePanelOpen,
      mobileView: state.mobileView,
    }),
    shallow,
  );

export const useUIActions = () =>
  useUIStore(
    (state) => ({
      setTheme: state.setTheme,
      setTemplateId: state.setTemplateId,
      setCustomTemplates: state.setCustomTemplates,
      setTemplatePanelOpen: state.setTemplatePanelOpen,
      setModulePanelOpen: state.setModulePanelOpen,
      setMobileView: state.setMobileView,
      resetPanels: state.resetPanels,
      replaceUIState: state.replaceUIState,
    }),
    shallow,
  );

export const useUISelector = <T,>(selector: (state: UIStoreState) => T) => useUIStore(selector);

type UIStoreProviderProps = {
  children: ReactNode;
};

export const UIStoreProvider = ({ children }: UIStoreProviderProps) => children;
