import { Suspense, type ReactNode } from 'react'
import { ErrorBoundary } from './ErrorBoundary'

/** One independent failure/loading region: its own Error Boundary around its own Suspense boundary. */
export function Panel({ title, onRetry, children }: { title: string; onRetry: () => void; children: ReactNode }) {
  return (
    <section aria-label={title} style={{ border: '1px solid #cbd5e1', borderRadius: 8, padding: 12, minHeight: 90 }}>
      <h2 style={{ fontSize: 14, margin: '0 0 8px' }}>{title}</h2>
      <ErrorBoundary
        onRetry={onRetry}
        fallback={(error, retry) => (
          <div role="alert">
            <p style={{ color: '#b91c1c', margin: 0 }}>Could not load: {error.message}</p>
            <button type="button" onClick={retry}>
              Retry
            </button>
          </div>
        )}
      >
        <Suspense fallback={<p role="status">Loading {title}…</p>}>{children}</Suspense>
      </ErrorBoundary>
    </section>
  )
}
