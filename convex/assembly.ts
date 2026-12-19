'use node'

import { AssemblyAI } from 'assemblyai'
import { v } from 'convex/values'
import { internal } from './_generated/api'
import { env, internalAction } from './_generated/server'

function createAssemblyClient() {
  const apiKey = env.ASSEMBLYAI_API_KEY
  if (!apiKey) {
    throw new Error('Missing required Convex environment variable ASSEMBLYAI_API_KEY.')
  }
  return new AssemblyAI({ apiKey })
}

function messageFromError(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'An unexpected AssemblyAI error occurred.'
}

export const submit = internalAction({
  args: { caseId: v.id('cases') },
  handler: async (ctx, args) => {
    try {
      const assembly = createAssemblyClient()
      const siteUrl = env.CONVEX_SITE_URL
      if (!siteUrl) {
        throw new Error('Convex did not provide its HTTP Actions URL.')
      }

      const audioId = await ctx.runQuery(internal.assemblyState.getAudioId, {
        caseId: args.caseId,
      })
      const audioUrl = await ctx.storage.getUrl(audioId)
      if (!audioUrl) throw new Error('The uploaded recording could not be found.')

      await ctx.runMutation(internal.assemblyState.markTranscribing, {
        caseId: args.caseId,
      })

      const submitted = await assembly.transcripts.submit({
        audio: audioUrl,
        language_detection: true,
        webhook_url: `${siteUrl}/assemblyai-webhook`,
      })

      await ctx.runMutation(internal.assemblyState.markTranscribing, {
        caseId: args.caseId,
        transcriptId: submitted.id,
      })
    } catch (error) {
      await ctx.runMutation(internal.assemblyState.saveErrorForCase, {
        caseId: args.caseId,
        error: messageFromError(error),
      })
      throw error
    }
  },
})

export const finalize = internalAction({
  args: {
    transcriptId: v.string(),
    status: v.union(v.literal('completed'), v.literal('error')),
  },
  handler: async (ctx, args) => {
    let transcript
    try {
      transcript = await createAssemblyClient().transcripts.get(args.transcriptId)
    } catch (error) {
      await ctx.runMutation(internal.assemblyState.saveErrorForTranscript, {
        transcriptId: args.transcriptId,
        error: messageFromError(error),
      })
      throw error
    }

    if (args.status === 'error' || transcript.status === 'error') {
      await ctx.runMutation(internal.assemblyState.saveErrorForTranscript, {
        transcriptId: args.transcriptId,
        error: transcript.error || 'AssemblyAI could not transcribe this recording.',
      })
      return
    }

    if (transcript.status !== 'completed' || typeof transcript.text !== 'string') {
      throw new Error('AssemblyAI reported completion before the transcript was ready.')
    }

    await ctx.runMutation(internal.assemblyState.save, {
      transcriptId: args.transcriptId,
      language: transcript.language_code ?? undefined,
      transcript: transcript.text,
    })
  },
})
