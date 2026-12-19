import * as Sentry from '@sentry/react'
import { useState } from 'react'
import { useQuery } from 'convex/react'
import { api } from '../convex/_generated/api'
import type { Id } from '../convex/_generated/dataModel'
import { CaseView } from './components/CaseView'
import { Recorder } from './components/Recorder'
import { emergencyNumbersFor } from './lib/destinations'
import { getOrCreateSessionId } from './lib/session'
import './App.css'

const progressSteps = [
  { number: '01', label: 'Record' },
  { number: '02', label: 'Translate & Summarize' },
  { number: '03', label: 'Clinic Match' },
] as const

const knownCities = ['Dubai', 'Singapore', 'London']

function App() {
  const [caseId, setCaseId] = useState<Id<'cases'> | null>(null)
  const [city, setCity] = useState('Dubai')
  const [session] = useState(() => {
    try {
      return { sessionId: getOrCreateSessionId(), error: null }
    } catch (error) {
      return {
        sessionId: null,
        error: error instanceof Error ? error.message : 'Browser storage is required.',
      }
    }
  })
  const sessionId = session.sessionId
  const cities = useQuery(api.cases.listCities, {}) ?? knownCities
  const currentCase = useQuery(
    api.cases.getCase,
    caseId && sessionId ? { caseId, sessionId } : 'skip',
  )
  const activeStep = !caseId
    ? 0
    : currentCase?.status === 'matching' ||
        currentCase?.status === 'done' ||
        currentCase?.specialty
      ? 2
      : 1

  if (!sessionId) {
    return (
      <main className="configuration-error" role="alert">
        <h1>CareCompass needs browser storage.</h1>
        <p>{session.error}</p>
      </main>
    )
  }

  return (
    <main className="app-shell">
      <header className="site-header">
        <a className="brand" href="/" aria-label="CareCompass home">
          <span className="brand-mark" aria-hidden="true">+</span>
          <span>CareCompass</span>
        </a>
        <span className="header-note">Care, understood anywhere</span>
      </header>

      <section className="intro">
        <p className="eyebrow">HEALTHCARE WITHOUT LANGUAGE BARRIERS</p>
        <h1>Tell us what’s going on.</h1>
        <p className="intro-copy">
          Speak or write in your own language. We’ll prepare a clear summary
          for a clinician and look for a clinic in your destination city.
        </p>
      </section>

      <ol
        className="workflow-progress"
        aria-label="CareCompass process"
        aria-live="polite"
      >
        {progressSteps.map((step, index) => {
          const complete = currentCase?.status === 'done' || index < activeStep
          const current = index === activeStep && currentCase?.status !== 'done'
          return (
            <li
              className={[
                'workflow-step',
                complete ? 'is-complete' : '',
                current ? 'is-current' : '',
              ].filter(Boolean).join(' ')}
              key={step.number}
              aria-current={current ? 'step' : undefined}
            >
              <span className="workflow-step-number">{step.number}</span>
              <span>{step.label}</span>
            </li>
          )
        })}
      </ol>

      <Recorder
        sessionId={sessionId}
        city={city}
        onCityChange={setCity}
        cities={cities}
        onCaseCreated={setCaseId}
      />

      {caseId && (
        <CaseView
          caseId={caseId}
          sessionId={sessionId}
          caseRecord={currentCase}
          onRetry={() => setCaseId(null)}
        />
      )}

      <aside className="safety-notice" aria-label="Medical disclaimer">
        <strong>Not medical advice. In an emergency call your local emergency number.</strong>
        <span>
          {currentCase?.city ?? city}: {emergencyNumbersFor(currentCase?.city ?? city)}
        </span>
      </aside>

      <section className="how-it-works" aria-labelledby="how-it-works-title">
        <p className="eyebrow" id="how-it-works-title">HOW IT WORKS</p>
        <div className="partner-strip">
          <span><strong>AssemblyAI</strong> transcribes</span>
          <span><strong>Mastra</strong> routes care</span>
          <span><strong>Firecrawl</strong> sources clinics</span>
          <span><strong>Sentry</strong> monitors errors</span>
        </div>
      </section>

      <footer className="site-footer">
        <span>CareCompass</span>
        <span>Clearer care, wherever you are.</span>
        {import.meta.env.DEV && (
          <button
            type="button"
            className="sentry-test-button"
            onClick={() => Sentry.captureException(new Error('CareCompass Sentry test event'))}
          >
            Trigger test error
          </button>
        )}
      </footer>
    </main>
  )
}

export default App
