import * as Sentry from '@sentry/react'
import { useEffect, useRef, useState } from 'react'
import { useMutation } from 'convex/react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { SampleCases } from './SampleCases'

const maxAudioBytes = 10 * 1024 * 1024
const maxRecordingSeconds = 60

type Props = {
  sessionId: string
  city: string
  cities: string[]
  onCityChange: (city: string) => void
  onCaseCreated: (caseId: Id<'cases'>) => void
}

type RecordingMode = 'hold' | 'toggle'
type InputMethod = 'voice' | 'upload' | 'text'

const languageSuggestions = [
  'Arabic',
  'Bengali',
  'English',
  'French',
  'Hindi',
  'Mandarin',
  'Spanish',
  'Tamil',
  'Urdu',
]

function formatElapsedTime(seconds: number) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, '0')
  const remainder = (seconds % 60).toString().padStart(2, '0')
  return `${minutes}:${remainder}`
}

function isAudioFile(file: Blob) {
  return (
    !file.type ||
    file.type.startsWith('audio/') ||
    file.type === 'application/octet-stream'
  )
}

export function Recorder({
  sessionId,
  city,
  cities,
  onCityChange,
  onCaseCreated,
}: Props) {
  const [recordingMode, setRecordingMode] = useState<RecordingMode>('hold')
  const [inputMethod, setInputMethod] = useState<InputMethod>('voice')
  const [isStarting, setIsStarting] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [typedLanguage, setTypedLanguage] = useState('English')
  const [typedDescription, setTypedDescription] = useState('')
  const [error, setError] = useState<string | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const holdRef = useRef(false)
  const operationRef = useRef(false)
  const recordingStartedAtRef = useRef<number | null>(null)
  const createTextCase = useMutation(api.cases.createTextCase)
  const generateUploadUrl = useMutation(api.cases.generateUploadUrl)
  const createCase = useMutation(api.cases.createCase)

  useEffect(() => {
    if (!isRecording) return

    const intervalId = window.setInterval(() => {
      const startedAt = recordingStartedAtRef.current
      if (startedAt === null) return
      const elapsed = Math.floor((Date.now() - startedAt) / 1000)
      setElapsedSeconds(Math.min(elapsed, maxRecordingSeconds))
      if (elapsed >= maxRecordingSeconds && recorderRef.current?.state === 'recording') {
        recorderRef.current.stop()
      }
    }, 250)

    return () => window.clearInterval(intervalId)
  }, [isRecording])

  async function uploadAudio(file: Blob) {
    if (file.size === 0) {
      setError('The audio file is empty. Choose another file or make a new recording.')
      return
    }
    if (file.size > maxAudioBytes) {
      setError('Audio files must be 10 MB or smaller.')
      return
    }
    if (!isAudioFile(file)) {
      setError('Choose an audio file in MP3, WAV, M4A, OGG, or WebM format.')
      return
    }

    setIsUploading(true)
    setError(null)

    try {
      const uploadUrl = await generateUploadUrl({ sessionId })
      const response = await fetch(uploadUrl, {
        method: 'POST',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
        signal: AbortSignal.timeout(120_000),
      })
      if (!response.ok) {
        throw new Error(`Audio upload failed (${response.status}). Please try again.`)
      }

      const result: unknown = await response.json()
      if (
        typeof result !== 'object' ||
        result === null ||
        !('storageId' in result) ||
        typeof result.storageId !== 'string'
      ) {
        throw new Error('The audio upload did not return a storage ID.')
      }

      const caseId = await createCase({
        audioId: result.storageId as Id<'_storage'>,
        sessionId,
        city,
      })
      onCaseCreated(caseId)
    } catch (uploadError) {
      Sentry.captureException(uploadError)
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : 'Unable to upload the recording. Please try again.',
      )
    } finally {
      setIsUploading(false)
    }
  }

  async function submitTypedDescription() {
    if (isUploading || isStarting || isRecording) return
    setError(null)
    setIsUploading(true)

    try {
      const caseId = await createTextCase({
        sessionId,
        city,
        language: typedLanguage.trim(),
        transcript: typedDescription.trim(),
      })
      onCaseCreated(caseId)
    } catch (submitError) {
      Sentry.captureException(submitError)
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Unable to submit the typed description.',
      )
    } finally {
      setIsUploading(false)
    }
  }

  async function startRecording() {
    if (operationRef.current || isRecording || isUploading) return

    operationRef.current = true
    setError(null)
    setIsStarting(true)
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        throw new Error('Audio recording is not supported by this browser. Upload an audio file instead.')
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!holdRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }

      const supportedMimeType =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((type) =>
              MediaRecorder.isTypeSupported(type),
            )
          : undefined
      const recorder = supportedMimeType
        ? new MediaRecorder(stream, { mimeType: supportedMimeType })
        : new MediaRecorder(stream)

      chunksRef.current = []
      recorder.addEventListener('dataavailable', (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data)
      })
      recorder.addEventListener('stop', () => {
        stream.getTracks().forEach((track) => track.stop())
        streamRef.current = null
        recorderRef.current = null
        setIsRecording(false)
        const startedAt = recordingStartedAtRef.current
        if (startedAt !== null) {
          setElapsedSeconds(
            Math.min(
              Math.floor((Date.now() - startedAt) / 1000),
              maxRecordingSeconds,
            ),
          )
        }
        recordingStartedAtRef.current = null
        const recording = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        })
        void uploadAudio(recording)
      })
      recorder.addEventListener('error', (event) => {
        stream.getTracks().forEach((track) => track.stop())
        streamRef.current = null
        recorderRef.current = null
        recordingStartedAtRef.current = null
        setIsRecording(false)
        Sentry.captureException(event)
        setError('The recording could not be completed. Please try again.')
      })

      streamRef.current = stream
      recorderRef.current = recorder
      recordingStartedAtRef.current = Date.now()
      setElapsedSeconds(0)
      recorder.start()
      setIsRecording(true)
    } catch (recordingError) {
      holdRef.current = false
      Sentry.captureException(recordingError)
      setError(
        recordingError instanceof Error && recordingError.name === 'NotAllowedError'
          ? 'Microphone access was denied. Allow microphone access or upload an audio file instead.'
          : recordingError instanceof Error && recordingError.name === 'NotFoundError'
            ? 'No microphone was found. Connect a microphone or upload an audio file instead.'
            : recordingError instanceof Error
              ? recordingError.message
              : 'Unable to start recording. Please try again.',
      )
    } finally {
      operationRef.current = false
      setIsStarting(false)
    }
  }

  function stopRecording() {
    holdRef.current = false
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.stop()
    }
  }

  function toggleRecording() {
    if (recordingMode !== 'toggle' || isStarting || isUploading) return
    if (isRecording) {
      stopRecording()
      return
    }
    holdRef.current = true
    void startRecording()
  }

  function beginHold() {
    if (recordingMode !== 'hold' || isStarting || isRecording || isUploading) return
    holdRef.current = true
    void startRecording()
  }

  function endHold() {
    if (recordingMode === 'hold') stopRecording()
  }

  const disabled = isStarting || isRecording || isUploading

  return (
    <section className="recorder-card" aria-labelledby="recording-title">
      <div className="form-heading">
        <span className="step-number">01</span>
        <div>
          <h2 id="recording-title">Tell us what’s going on</h2>
          <p>Choose your destination and describe the concern in your own words.</p>
        </div>
      </div>

      <label className="city-field">
        <span>Destination city</span>
        <select
          value={city}
          onChange={(event) => onCityChange(event.target.value)}
          disabled={disabled}
        >
          {cities.map((destination) => (
            <option key={destination} value={destination}>
              {destination}
            </option>
          ))}
        </select>
      </label>

      <p className="supported-language-helper">
        Voice automatically detects supported languages, including English, Hindi,
        and Spanish. If your language is not recognized, you can type instead.
      </p>

      <div className="input-method-toggle" role="group" aria-label="How would you like to describe the concern?">
        {([
          ['voice', 'Record'],
          ['upload', 'Upload audio'],
          ['text', 'Type instead'],
        ] as const).map(([method, label]) => (
          <button
            key={method}
            type="button"
            className={inputMethod === method ? 'is-selected' : ''}
            aria-pressed={inputMethod === method}
            disabled={disabled}
            onClick={() => {
              setInputMethod(method)
              setError(null)
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {inputMethod === 'voice' && (
        <div className="voice-input-panel">
          <div className="recording-mode-toggle" role="group" aria-label="Recording control">
            <button
              type="button"
              aria-pressed={recordingMode === 'hold'}
              disabled={disabled}
              onClick={() => setRecordingMode('hold')}
            >
              Hold to record
            </button>
            <button
              type="button"
              aria-pressed={recordingMode === 'toggle'}
              disabled={disabled}
              onClick={() => setRecordingMode('toggle')}
            >
              Click to toggle
            </button>
          </div>

          <button
            className={`record-button${isRecording ? ' is-recording' : ''}`}
            type="button"
            aria-label={
              isRecording
                ? recordingMode === 'hold'
                  ? 'Recording. Release to finish.'
                  : 'Stop recording'
                : recordingMode === 'hold'
                  ? 'Hold to record'
                  : 'Start recording'
            }
            aria-pressed={isRecording}
            disabled={isStarting || isUploading}
            onPointerDown={(event) => {
              if (recordingMode !== 'hold' || event.button !== 0) return
              beginHold()
            }}
            onPointerUp={endHold}
            onPointerCancel={endHold}
            onPointerLeave={endHold}
            onLostPointerCapture={endHold}
            onClick={() => {
              if (recordingMode === 'toggle') toggleRecording()
            }}
            onKeyDown={(event) => {
              if (
                recordingMode === 'hold' &&
                (event.key === ' ' || event.key === 'Enter')
              ) {
                event.preventDefault()
                if (!event.repeat) beginHold()
              }
            }}
            onKeyUp={(event) => {
              if (
                recordingMode === 'hold' &&
                (event.key === ' ' || event.key === 'Enter')
              ) {
                endHold()
              }
            }}
            onBlur={endHold}
          >
            <span className="record-icon" aria-hidden="true">
              {isRecording ? '■' : '●'}
            </span>
            <span>
              {isUploading
                ? 'Uploading recording…'
                : isStarting
                  ? 'Requesting microphone…'
                  : isRecording
                    ? recordingMode === 'hold'
                      ? 'Release when finished'
                      : 'Click to stop'
                    : recordingMode === 'hold'
                      ? 'Hold to record'
                      : 'Click to start'}
            </span>
          </button>

          {isRecording && (
            <div className="recording-readout" role="status" aria-live="polite">
              <span className="waveform" aria-hidden="true">
                {Array.from({ length: 7 }, (_, index) => (
                  <span className={`wave-bar wave-bar-${index + 1}`} key={index} />
                ))}
              </span>
              <span className="recording-timer">{formatElapsedTime(elapsedSeconds)}</span>
              <span className="recording-live-label">
                Recording · up to {formatElapsedTime(maxRecordingSeconds)}
              </span>
            </div>
          )}

          <p className="record-hint">
            {recordingMode === 'hold'
              ? 'Keep holding while you speak. Press and hold with Space or Enter when using a keyboard.'
              : 'Click to start and click again to finish. With a keyboard, focus this button and press Space or Enter.'}
            {' '}Recordings stop automatically after 60 seconds.
          </p>
          <SampleCases disabled={disabled} onAudioFile={uploadAudio} />
        </div>
      )}

      {inputMethod === 'upload' && (
        <div className="audio-upload-panel">
          <label className="typed-language-field">
            <span>Choose an audio file</span>
            <input
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm"
              disabled={disabled}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                if (file) void uploadAudio(file)
                event.currentTarget.value = ''
              }}
            />
          </label>
          <p className="record-hint">MP3, WAV, M4A, OGG, or WebM · 10 MB maximum.</p>
          <SampleCases disabled={disabled} onAudioFile={uploadAudio} />
        </div>
      )}

      {inputMethod === 'text' && (
        <form
          className="typed-input-panel"
          onSubmit={(event) => {
            event.preventDefault()
            void submitTypedDescription()
          }}
        >
          <label className="typed-language-field">
            <span>Language of your description</span>
            <input
              type="text"
              list="carecompass-languages"
              value={typedLanguage}
              onChange={(event) => setTypedLanguage(event.target.value)}
              placeholder="For example, Hindi"
              required
              disabled={isUploading}
            />
            <datalist id="carecompass-languages">
              {languageSuggestions.map((language) => (
                <option key={language} value={language} />
              ))}
            </datalist>
          </label>
          <label className="typed-description-field">
            <span>Describe the concern</span>
            <textarea
              value={typedDescription}
              onChange={(event) => setTypedDescription(event.target.value)}
              maxLength={10_000}
              rows={5}
              required
              disabled={isUploading}
              placeholder="Include what you are experiencing and when it started."
            />
          </label>
          <button className="submit-text-button" type="submit" disabled={isUploading}>
            {isUploading ? 'Preparing your summary…' : 'Continue with text'}
          </button>
        </form>
      )}

      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
