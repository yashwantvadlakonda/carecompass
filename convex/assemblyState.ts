import { v } from 'convex/values'
import { internal } from './_generated/api'
import {
  internalMutation,
  internalQuery,
} from './_generated/server'

export const getAudioId = internalQuery({
  args: { caseId: v.id('cases') },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db.get('cases', args.caseId)
    if (!caseRecord) throw new Error('The case could not be found.')
    if (!caseRecord.audioId) {
      throw new Error('This case does not have a voice recording to transcribe.')
    }
    return caseRecord.audioId
  },
})

export const markTranscribing = internalMutation({
  args: {
    caseId: v.id('cases'),
    transcriptId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db.get('cases', args.caseId)
    if (!caseRecord) throw new Error('The case could not be found.')
    await ctx.db.patch('cases', args.caseId, {
      status: 'transcribing',
      transcriptId: args.transcriptId ?? caseRecord.transcriptId,
    })
  },
})

export const save = internalMutation({
  args: {
    transcriptId: v.string(),
    language: v.optional(v.string()),
    transcript: v.string(),
  },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db
      .query('cases')
      .withIndex('by_transcript', (q) => q.eq('transcriptId', args.transcriptId))
      .first()
    if (!caseRecord) throw new Error('No case is linked to this transcript.')
    if (caseRecord.transcript !== undefined) return

    await ctx.db.patch('cases', caseRecord._id, {
      language: args.language,
      transcript: args.transcript,
      status: 'triaging',
    })
    await ctx.scheduler.runAfter(0, internal.triage.run, {
      caseId: caseRecord._id,
    })
  },
})

export const saveErrorForCase = internalMutation({
  args: {
    caseId: v.id('cases'),
    error: v.string(),
  },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db.get('cases', args.caseId)
    if (!caseRecord) throw new Error('The case could not be found.')
    await ctx.db.patch('cases', args.caseId, {
      status: 'error',
      error: args.error,
    })
  },
})

export const saveErrorForTranscript = internalMutation({
  args: {
    transcriptId: v.string(),
    error: v.string(),
  },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db
      .query('cases')
      .withIndex('by_transcript', (q) => q.eq('transcriptId', args.transcriptId))
      .first()
    if (!caseRecord) throw new Error('No case is linked to this transcript.')
    await ctx.db.patch('cases', caseRecord._id, {
      status: 'error',
      error: args.error,
    })
  },
})
