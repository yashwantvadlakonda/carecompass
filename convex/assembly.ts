'use node'

import type { Transcript } from 'assemblyai'
import { v } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { env, internalAction, type ActionCtx } from './_generated/server'

const apiUrl = 'https://api.assemblyai.com/v2/transcript'
const requestTimeoutMs = 30_000
const pollIntervalMs = 45_000
const maxPollAttempts = 20
const webhookHeaderName = 'X-CareCompass-Webhook-Secret'

type TranscriptStatus = Transcript['status']
type TranscriptResult = Pick<
  Transcript,
  'id' | 'status' | 'text' | 'language_code' | 'error'
>

function getApiKey() {
  const apiKey = env.ASSEMBLYAI_API_KEY
  if (!apiKey) {
    throw new Error('Missing required Convex environment variable ASSEMBLYAI_API_KEY.')
  }
  return apiKey
}

function errorMessage(error: unknown) {
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return 'AssemblyAI did not respond before the request timed out.'
  }
  return error instanceof Error ? error.message : 'An unexpected AssemblyAI error occurred.'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isTranscriptStatus(status: unknown): status is TranscriptStatus {
  return (
    status === 'queued' ||
    status === 'processing' ||
    status === 'completed' ||
    status === 'error'
  )
}

function parseTranscript(value: unknown): TranscriptResult {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    !isTranscriptStatus(value.status)
  ) {
    throw new Error('AssemblyAI returned an invalid transcript response.')
  }

  return {
    id: value.id,
    status: value.status,
    text: typeof value.text === 'string' ? value.text : undefined,
    language_code:
      typeof value.language_code === 'string' ? value.language_code : undefined,
    error: typeof value.error === 'string' ? value.error : undefined,
  }
}

async function submitTranscript(
  audioUrl: string,
  webhookUrl: string,
  apiKey: string,
) {
  // The installed SDK transcript methods do not accept AbortSignal; timed fetch
  // requests keep submission and polling bounded without leaving SDK requests running.
  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      Authorization: apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      audio_url: audioUrl,
      language_detection: true,
      webhook_url: webhookUrl,
      webhook_auth_header_name: webhookHeaderName,
      webhook_auth_header_value: apiKey,
    }),
    signal: AbortSignal.timeout(requestTimeoutMs),
  })

  if (!response.ok) {
    throw new Error(`AssemblyAI could not accept this recording (HTTP ${response.status}).`)
  }
  const payload: unknown = await response.json()
  if (!isRecord(payload) || typeof payload.id !== 'string') {
    throw new Error('AssemblyAI did not return a transcript ID.')
  }
  return payload.id
}

async function retrieveTranscript(transcriptId: string, apiKey: string) {
  const response = await fetch(`${apiUrl}/${encodeURIComponent(transcriptId)}`, {
    headers: { Authorization: apiKey },
    signal: AbortSignal.timeout(requestTimeoutMs),
  })
  if (!response.ok) {
    throw new Error(`AssemblyAI transcript lookup failed (HTTP ${response.status}).`)
  }
  return parseTranscript(await response.json())
}

async function finalizeTranscript(
  ctx: ActionCtx,
  transcriptId: string,
) {
  const linkedCase = await ctx.runQuery(internal.assemblyState.getCaseForTranscript, {
    transcriptId,
  })
  if (!linkedCase || linkedCase.status !== 'transcribing') return

  const transcript = await retrieveTranscript(transcriptId, getApiKey())
  if (transcript.status === 'error') {
    await ctx.runMutation(internal.assemblyState.saveErrorForTranscript, {
      transcriptId,
      error: transcript.error || 'AssemblyAI could not transcribe this recording.',
    })
    return
  }
  if (transcript.status !== 'completed' || typeof transcript.text !== 'string') return

  await ctx.runMutation(internal.assemblyState.save, {
    transcriptId,
    language: transcript.language_code ?? undefined,
    transcript: transcript.text,
  })
}

async function scheduleNextPoll(
  ctx: ActionCtx,
  caseId: Id<'cases'>,
  transcriptId: string,
  attempt: number,
) {
  await ctx.scheduler.runAfter(pollIntervalMs, internal.assembly.checkTranscript, {
    caseId,
    transcriptId,
    attempt,
  })
}

export const submit = internalAction({
  args: { caseId: v.id('cases') },
  handler: async (ctx, args) => {
    try {
      const apiKey = getApiKey()
      const audioId = await ctx.runQuery(internal.assemblyState.getAudioId, {
        caseId: args.caseId,
      })
      if (!audioId) return

      const audioUrl = await ctx.storage.getUrl(audioId)
      if (!audioUrl) throw new Error('The uploaded recording could not be found.')
      const siteUrl = env.CONVEX_SITE_URL.replace(/\/+$/, '')
      const transcriptId = await submitTranscript(
        audioUrl,
        `${siteUrl}/assemblyai-webhook`,
        apiKey,
      )

      await ctx.runMutation(internal.assemblyState.markTranscribing, {
        caseId: args.caseId,
        transcriptId,
      })
    } catch (error) {
      await ctx.runMutation(internal.assemblyState.saveErrorForCase, {
        caseId: args.caseId,
        error: errorMessage(error),
      })
      throw error
    }
  },
})

export const finalize = internalAction({
  args: { transcriptId: v.string() },
  handler: async (ctx, args) => {
    try {
      await finalizeTranscript(ctx, args.transcriptId)
    } catch (error) {
      await ctx.runMutation(internal.assemblyState.saveRetryErrorForTranscript, {
        transcriptId: args.transcriptId,
        error: errorMessage(error),
      })
      throw error
    }
  },
})

export const checkTranscript = internalAction({
  args: {
    caseId: v.id('cases'),
    transcriptId: v.string(),
    attempt: v.number(),
  },
  handler: async (ctx, args) => {
    const linkedCase = await ctx.runQuery(internal.assemblyState.getCaseForTranscript, {
      transcriptId: args.transcriptId,
    })
    if (
      !linkedCase ||
      linkedCase.caseId !== args.caseId ||
      linkedCase.status !== 'transcribing'
    ) {
      return
    }

    try {
      const transcript = await retrieveTranscript(args.transcriptId, getApiKey())
      if (transcript.status === 'completed') {
        await ctx.runMutation(internal.assemblyState.save, {
          transcriptId: args.transcriptId,
          language: transcript.language_code ?? undefined,
          transcript: transcript.text ?? '',
        })
        return
      }
      if (transcript.status === 'error') {
        await ctx.runMutation(internal.assemblyState.saveErrorForTranscript, {
          transcriptId: args.transcriptId,
          error: transcript.error || 'AssemblyAI could not transcribe this recording.',
        })
        return
      }
    } catch (error) {
      await ctx.runMutation(internal.assemblyState.saveRetryErrorForTranscript, {
        transcriptId: args.transcriptId,
        error: errorMessage(error),
      })
      if (args.attempt >= maxPollAttempts) {
        await ctx.runMutation(internal.assemblyState.saveErrorForTranscript, {
          transcriptId: args.transcriptId,
          error: 'Transcription could not be checked after several attempts. Please try again.',
        })
        return
      }
      await scheduleNextPoll(
        ctx,
        args.caseId,
        args.transcriptId,
        args.attempt + 1,
      )
      return
    }

    if (args.attempt >= maxPollAttempts) {
      await ctx.runMutation(internal.assemblyState.saveErrorForTranscript, {
        transcriptId: args.transcriptId,
        error: 'Transcription timed out. Please try again.',
      })
      return
    }
    await scheduleNextPoll(ctx, args.caseId, args.transcriptId, args.attempt + 1)
  },
})
