import './lib/sentry'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import * as Sentry from '@sentry/react'
import { ConvexProvider, ConvexReactClient } from 'convex/react'
import App from './App'
import './index.css'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Could not find the app root element.')

const convexUrl = import.meta.env.VITE_CONVEX_URL
if (!convexUrl) {
  createRoot(rootElement).render(
    <main className="configuration-error" role="alert">
      <h1>CareCompass needs a Convex deployment URL.</h1>
      <p>Set VITE_CONVEX_URL in your local environment and reload.</p>
    </main>,
  )
} else {
  const convex = new ConvexReactClient(convexUrl)
  const root = createRoot(rootElement, {
    onUncaughtError: Sentry.reactErrorHandler(),
    onCaughtError: Sentry.reactErrorHandler(),
    onRecoverableError: Sentry.reactErrorHandler(),
  })
  root.render(
    <StrictMode>
      <Sentry.ErrorBoundary
        fallback={
          <main className="configuration-error" role="alert">
            <h1>Something went wrong.</h1>
            <p>Please reload CareCompass and try again.</p>
          </main>
        }
      >
        <ConvexProvider client={convex}>
          <App />
        </ConvexProvider>
      </Sentry.ErrorBoundary>
    </StrictMode>,
  )
}
