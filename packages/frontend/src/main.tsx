import React, { lazy, Suspense } from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App.tsx'
import LiveSpectatorPage from './components/layouts/LiveSpectatorPage';
import '@fontsource/noto-emoji';
import './index.css'

const ArtworkLab = lazy(() => import('./components/layouts/ArtworkLab'));

// Create QueryClient with default options
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 3,
      staleTime: 5 * 60 * 1000, // 5 minutes
      gcTime: 10 * 60 * 1000, // 10 minutes
    },
    mutations: {
      retry: 1,
    },
  },
});

// Development-only: capture unhandled promise rejections with extra context
// determine dev mode safely (works in Vite and non-Vite environments)
const _isDev = import.meta.env.DEV

if (_isDev) {
  window.addEventListener('unhandledrejection', (ev: PromiseRejectionEvent) => {
    try {
      // Print a compact, consistent grouping so we can copy/paste the stack
      // and quickly identify origin (extension vs app code).
      // Avoid throwing from the handler.
      console.groupCollapsed('[DEV] Unhandled rejection captured')
      console.log('reason:', ev.reason)
      console.log('stack:', ev.reason && ev.reason.stack)
      console.log('promise:', ev.promise)
      console.log('event:', ev)
      console.groupEnd()
    } catch (e) {
      // swallow any error from logging
    }
  })
}

import { ErrorBoundary } from './components/ErrorBoundary';

const basePath = import.meta.env.BASE_URL.replace(/\/+$/, '');
const routePath = (
  basePath && window.location.pathname.startsWith(basePath)
    ? window.location.pathname.slice(basePath.length)
    : window.location.pathname
).replace(/\/+$/, '') || '/';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
        {routePath === '/overlay' ? <LiveSpectatorPage overlay /> : routePath === '/artwork' ? <Suspense fallback={<p role="status">Loading artwork lab…</p>}><ArtworkLab /></Suspense> : <App />}
      </ErrorBoundary>
    </QueryClientProvider>
  </React.StrictMode>,
)
