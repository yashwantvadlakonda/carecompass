import { v } from 'convex/values'
import { internal } from './_generated/api'
import { internalMutation, internalQuery } from './_generated/server'

export const getAudioId = internalQuery({
  args: { caseId: v.id('cases') },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db.get('cases', args.caseId)
    if (!caseRecord) throw new Error('The case could not be found.')
    if (caseRecord.status !== 'uploaded') return null
    if (!caseRecord.audioId) throw new Error('This case has no audio recording to transcribe.')
    return caseRecord.audioId
  },
})

export const markTranscribing = internalMutation({
  args: {
    caseId: v.id('cases'),
    transcriptId: v.string(),
  },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db.get('cases', args.caseId)
    if (!caseRecord || caseRecord.status !== 'uploaded') return false

    await ctx.db.patch('cases', args.caseId, {
      status: 'transcribing',
      transcriptId: args.transcriptId,
      error: undefined,
    })
    await ctx.scheduler.runAfter(45_000, internal.assembly.checkTranscript, {
      caseId: args.caseId,
      transcriptId: args.transcriptId,
      attempt: 1,
    })
    return true
  },
})

export const getCaseForTranscript = internalQuery({
  args: { transcriptId: v.string() },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db
      .query('cases')
      .withIndex('by_transcript', (q) => q.eq('transcriptId', args.transcriptId))
      .first()
    if (!caseRecord) return null
    return { caseId: caseRecord._id, status: caseRecord.status }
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
    if (
      !caseRecord ||
      caseRecord.status !== 'transcribing' ||
      caseRecord.transcript !== undefined
    ) {
      return false
    }

    await ctx.db.patch('cases', caseRecord._id, {
      language: args.language,
      transcript: args.transcript,
      status: 'triaging',
      error: undefined,
    })
    await ctx.scheduler.runAfter(0, internal.triage.run, {
      caseId: caseRecord._id,
    })
    return true
  },
})

export const saveErrorForCase = internalMutation({
  args: {
    caseId: v.id('cases'),
    error: v.string(),
  },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db.get('cases', args.caseId)
    if (!caseRecord || caseRecord.status === 'done' || caseRecord.status === 'error') {
      return false
    }
    await ctx.db.patch('cases', args.caseId, {
      status: 'error',
      error: args.error,
    })
    return true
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
    if (!caseRecord || caseRecord.status !== 'transcribing') return false
    await ctx.db.patch('cases', caseRecord._id, {
      status: 'error',
      error: args.error,
    })
    return true
  },
})

export const saveRetryErrorForTranscript = internalMutation({
  args: {
    transcriptId: v.string(),
    error: v.string(),
  },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db
      .query('cases')
      .withIndex('by_transcript', (q) => q.eq('transcriptId', args.transcriptId))
      .first()
    if (!caseRecord || caseRecord.status !== 'transcribing') return false
    await ctx.db.patch('cases', caseRecord._id, { error: args.error })
    return true
  },
})
