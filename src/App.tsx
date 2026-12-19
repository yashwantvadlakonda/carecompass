import * as Sentry from '@sentry/react'
import { useState } from 'react'
import { useQuery } from 'convex/react'
import { api } from '../convex/_generated/api'
import type { Id } from '../convex/_generated/dataModel'
import { CaseView } from './components/CaseView'
import { Recorder } from './components/Recorder'
import { emergencyNumbersFor, type DestinationCity } from './lib/destinations'
import './App.css'

const progressSteps = [
  { number: '01', label: 'Record' },
  { number: '02', label: 'Translate & Summarize' },
  { number: '03', label: 'Clinic Match' },
] as const

function App() {
  const [caseId, setCaseId] = useState<Id<'cases'> | null>(null)
  const [city, setCity] = useState<DestinationCity>('Dubai')
  const currentCase = useQuery(
    api.cases.getCase,
    caseId ? { caseId } : 'skip',
  )
  const activeStep = !caseId
    ? 0
    : currentCase?.status === 'matching' ||
        currentCase?.status === 'done' ||
        currentCase?.specialty
      ? 2
      : 1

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

      <ol className="workflow-progress" aria-label="CareCompass process">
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
        city={city}
        onCityChange={setCity}
        onCaseCreated={setCaseId}
      />

      {caseId && <CaseView caseId={caseId} caseRecord={currentCase} />}

      <aside className="safety-notice" aria-label="Medical disclaimer">
        <strong>Not medical advice.</strong> In an emergency, call{' '}
        {emergencyNumbersFor(currentCase?.city ?? city)}.
      </aside>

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
