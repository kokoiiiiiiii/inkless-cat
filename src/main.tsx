import './index.css';

import { LazyChunkBoundary } from '@shared/ui/LazyChunkBoundary';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App';

const isPhase4BEnabled =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_PHASE4B_DEMO === 'true';

const Phase4BStudioPage = isPhase4BEnabled ? lazy(() => import('@pages/phase4b-studio')) : null;

const container = document.querySelector('#root');

if (!container) {
  throw new Error('Root element #root not found');
}

const path = globalThis.location.pathname.replace(/\/+$/, '') || '/';
const application =
  path === '/design/phase4b' && Phase4BStudioPage ? (
    <LazyChunkBoundary
      renderError={(reload) => (
        <div role="alert" className="p-6 text-sm text-rose-700">
          <p>Failed to load the design preview.</p>
          <button
            type="button"
            onClick={reload}
            className="mt-3 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white"
          >
            Reload page
          </button>
        </div>
      )}
    >
      <Suspense fallback={<div aria-busy="true">Loading preview…</div>}>
        <Phase4BStudioPage />
      </Suspense>
    </LazyChunkBoundary>
  ) : (
    <App />
  );

createRoot(container).render(<StrictMode>{application}</StrictMode>);
