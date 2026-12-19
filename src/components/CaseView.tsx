import { useState } from 'react'
import { useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import type { Doc, Id } from '../../convex/_generated/dataModel'
import { emergencyNumbersFor } from '../lib/destinations'

type Props = {
  caseId: Id<'cases'>
  sessionId: string
  caseRecord: Doc<'cases'> | null | undefined
  onRetry: () => void
}

function formatLanguage(language: string) {
  try {
    const locale = Intl.getCanonicalLocales(language.replaceAll('_', '-'))[0]
    return locale
      ? new Intl.DisplayNames(['en'], { type: 'language' }).of(locale) ?? language
      : language
  } catch {
    return language
  }
}

export function CaseView({ caseId, sessionId, caseRecord, onRetry }: Props) {
  const matches = useQuery(api.cases.listMatches, { caseId, sessionId })
  const [copyMessage, setCopyMessage] = useState('')

  async function copySummary(summary: string) {
    try {
      await navigator.clipboard.writeText(summary)
      setCopyMessage('Summary copied.')
    } catch {
      setCopyMessage('Could not copy the summary. Select and copy the text instead.')
    }
  }

  const doctorSummary = caseRecord?.doctorSummary

  return (
    <section
      className="case-view"
      aria-labelledby="case-view-title"
      data-status={caseRecord?.status ?? 'loading'}
    >
      <div className="case-view-heading">
        <div>
          <p className="eyebrow">YOUR CARE REQUEST</p>
          <h2 id="case-view-title">Live case update</h2>
        </div>
        {caseRecord?.language && (
          <span className="language-badge">
            {caseRecord.inputMethod === 'text' ? 'Language provided' : 'Detected language'}:
            {' '}{formatLanguage(caseRecord.language)}
          </span>
        )}
      </div>

      {!caseRecord && (
        <div className="case-loading" role="status" aria-label="Loading case status">
          <span className="skeleton-line skeleton-line-short" />
          <span className="skeleton-line" />
          <span className="skeleton-line skeleton-line-medium" />
        </div>
      )}

      {caseRecord && caseRecord.status !== 'done' && caseRecord.status !== 'error' && (
        <p className="case-stage" role="status">
          {caseRecord.status === 'uploaded' && 'Recording received'}
          {caseRecord.status === 'transcribing' && 'Transcribing your recording'}
          {caseRecord.status === 'triaging' && 'Translating and preparing your summary'}
          {caseRecord.status === 'matching' && 'Finding clinics that match'}
        </p>
      )}

      {caseRecord?.status === 'error' && (
        <div className="case-error" role="alert">
          <strong>This request could not be completed.</strong>
          <p>{caseRecord.error ?? 'Please try recording again.'}</p>
          <button type="button" className="retry-button" onClick={onRetry}>
            Try again
          </button>
        </div>
      )}

      {caseRecord?.transcript && (
        <section className="case-section">
          <h3>What we heard</h3>
          <p className="case-transcript">{caseRecord.transcript}</p>
        </section>
      )}

      {caseRecord?.specialty && caseRecord.urgency && (
        <section className="case-section triage-result">
          <div className="triage-heading">
            <div>
              <h3>Care routing</h3>
              <p>Suggested specialty for a clinician to review</p>
            </div>
            <span className={`urgency-chip urgency-${caseRecord.urgency}`}>
              {caseRecord.urgency}
            </span>
          </div>
          <p className="specialty-name">{caseRecord.specialty}</p>
          {doctorSummary && (
            <div className="doctor-summary">
              <div className="summary-heading">
                <h3>Summary for a doctor</h3>
                <button
                  type="button"
                  className="copy-button"
                  onClick={() => void copySummary(doctorSummary)}
                >
                  Copy
                </button>
              </div>
              <p>{doctorSummary}</p>
              {copyMessage && <span className="copy-message" role="status">{copyMessage}</span>}
            </div>
          )}
        </section>
      )}

      {caseRecord?.urgency === 'emergency' && (
        <aside className="emergency-banner" role="alert">
          <strong>This may need emergency attention.</strong>
          <span>
            Call {emergencyNumbersFor(caseRecord.city)} now. Do not wait for a clinic match.
          </span>
        </aside>
      )}

      {(caseRecord?.status === 'matching' || caseRecord?.status === 'done') && (
        <section className="case-section clinic-results">
          <h3>Clinics in {caseRecord.city}</h3>
          {matches === undefined ? (
            <div className="clinic-skeletons" role="status" aria-label="Loading clinic matches">
              <span className="skeleton-clinic-card" />
              <span className="skeleton-clinic-card" />
            </div>
          ) : matches.length === 0 ? (
            caseRecord.status === 'done' ? (
              <p>No clinics matching this specialty were found in this city.</p>
            ) : (
              <div className="clinic-skeletons" role="status" aria-label="Searching clinics">
                <p>Checking clinic specialties and language support…</p>
                <span className="skeleton-clinic-card" />
                <span className="skeleton-clinic-card" />
              </div>
            )
          ) : (
            <ol className="clinic-list">
              {matches.map((match, index) => (
                <li className="clinic-card" key={match._id}>
                  <span className="clinic-rank" aria-label={`Rank ${index + 1}`}>
                    {index + 1}
                  </span>
                  <div className="clinic-card-content">
                    <h4>{match.clinic?.name}</h4>
                    <p className="clinic-reason">{match.reason}</p>
                    {match.clinic?.specialties && (
                      <p className="clinic-meta">
                        Specialties: {match.clinic.specialties.join(', ')}
                      </p>
                    )}
                    {match.clinic?.languages && (
                      <p className="clinic-meta">
                        Languages: {match.clinic.languages.join(', ')}
                      </p>
                    )}
                    {match.clinic?.contact && (
                      <p className="clinic-meta">Contact: {match.clinic.contact}</p>
                    )}
                    {match.clinic?.sourceUrl && (
                      <a
                        href={match.clinic.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        View source
                      </a>
                    )}
                  </div>
                  <span className="clinic-score">Match {match.score}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </section>
  )
}
