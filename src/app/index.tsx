import { AIProviderProvider, useAIProviderClient } from '@features/ai-provider-settings';
import { AIResumeEnhancementProvider } from '@features/ai-resume-enhancement';
import { I18nProvider, useI18n } from '@shared/i18n';
import { FeedbackProvider, FeedbackViewport } from '@shared/ui/feedback';
import { LazyChunkBoundary } from '@shared/ui/LazyChunkBoundary';
import { lazy, Suspense } from 'react';

import { StoreProvider } from './providers/store';

const PCStudioPage =
  import.meta.env.VITE_ENABLE_PC_STUDIO === 'false'
    ? null
    : lazy(() => import('@pages/editor/pc-studio'));

const EditorPage = lazy(() =>
  import('@pages/editor').then((module) => ({ default: module.EditorPage })),
);

const ActiveEditorPage = () => {
  const { t } = useI18n();
  const normalizedPath = globalThis.location.pathname.replace(/\/+$/, '') || '/';
  const isClassicRoute = normalizedPath === '/classic';
  const useStudio = Boolean(PCStudioPage && !isClassicRoute);

  return (
    <LazyChunkBoundary
      renderError={(reload) => (
        <div
          role="alert"
          className="mx-auto my-12 flex max-w-md flex-col items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900 shadow-sm dark:border-rose-500/40 dark:bg-rose-950/60 dark:text-rose-100"
        >
          <p className="font-medium">{t('common.workspaceFailedLoad')}</p>
          <button
            type="button"
            onClick={reload}
            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-500"
          >
            {t('common.reloadPage')}
          </button>
        </div>
      )}
    >
      <Suspense
        fallback={
          <div className="p-6 text-sm text-slate-500" aria-busy="true">
            {useStudio ? t('common.loadingWorkspace') : t('common.loadingClassicEditor')}
          </div>
        }
      >
        {useStudio && PCStudioPage ? <PCStudioPage /> : <EditorPage />}
      </Suspense>
    </LazyChunkBoundary>
  );
};

const AppContent = () => {
  const provider = useAIProviderClient();

  return (
    <I18nProvider>
      <FeedbackProvider>
        <AIResumeEnhancementProvider provider={provider}>
          <StoreProvider>
            <ActiveEditorPage />
            <FeedbackViewport />
          </StoreProvider>
        </AIResumeEnhancementProvider>
      </FeedbackProvider>
    </I18nProvider>
  );
};

export const App = () => (
  <AIProviderProvider>
    <AppContent />
  </AIProviderProvider>
);

export default App;
