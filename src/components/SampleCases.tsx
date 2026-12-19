import * as Sentry from '@sentry/react'
import { useState } from 'react'

const samples = [
  { language: 'Hindi', filename: 'sample-hindi.mp3' },
  { language: 'Spanish', filename: 'sample-spanish.mp3' },
] as const

type Props = {
  disabled: boolean
  onAudioFile: (audio: Blob) => Promise<void>
}

export function SampleCases({ disabled, onAudioFile }: Props) {
  const [loadingLanguage, setLoadingLanguage] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function loadSample(language: string, filename: string) {
    setLoadingLanguage(language)
    setError('')
    try {
      const response = await fetch(`/samples/${filename}`, {
        signal: AbortSignal.timeout(15_000),
      })
      if (!response.ok) {
        throw new Error(
          `The ${language} sample file is not available. Add public/samples/${filename} and try again.`,
        )
      }

      const audio = await response.blob()
      if (audio.size === 0 || audio.size > 10 * 1024 * 1024) {
        throw new Error(`The ${language} sample must be between 1 byte and 10 MB.`)
      }
      await onAudioFile(new File([audio], filename, { type: audio.type || 'audio/mpeg' }))
    } catch (sampleError) {
      Sentry.captureException(sampleError)
      setError(
        sampleError instanceof Error
          ? sampleError.message
          : `Unable to load the ${language} sample.`,
      )
    } finally {
      setLoadingLanguage(null)
    }
  }

  return (
    <div className="sample-cases">
      <span className="sample-cases-label">Try a sample</span>
      <div className="sample-cases-buttons">
        {samples.map((sample) => (
          <button
            type="button"
            className="sample-case-button"
            key={sample.filename}
            disabled={disabled || loadingLanguage !== null}
            onClick={() => void loadSample(sample.language, sample.filename)}
          >
            {loadingLanguage === sample.language
              ? `Loading ${sample.language}…`
              : `Try ${sample.language}`}
          </button>
        ))}
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
    </div>
  )
}
