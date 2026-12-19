import { v } from 'convex/values'
import { internal } from './_generated/api'
import { mutation, query } from './_generated/server'

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => ctx.storage.generateUploadUrl(),
})

export const createCase = mutation({
  args: {
    audioId: v.id('_storage'),
    city: v.string(),
  },
  handler: async (ctx, args) => {
    const caseId = await ctx.db.insert('cases', {
      audioId: args.audioId,
      city: args.city,
      inputMethod: 'voice',
      status: 'uploaded',
    })
    await ctx.scheduler.runAfter(0, internal.assembly.submit, { caseId })
    return caseId
  },
})

export const createTextCase = mutation({
  args: {
    city: v.string(),
    language: v.string(),
    transcript: v.string(),
  },
  handler: async (ctx, args) => {
    const language = args.language.trim()
    const transcript = args.transcript.trim()
    if (!language) throw new Error('Enter the language used in your description.')
    if (!transcript) throw new Error('Describe the concern before continuing.')
    if (transcript.length > 10000) {
      throw new Error('Please keep the typed description under 10,000 characters.')
    }

    const caseId = await ctx.db.insert('cases', {
      city: args.city,
      inputMethod: 'text',
      language,
      transcript,
      status: 'triaging',
    })
    await ctx.scheduler.runAfter(0, internal.triage.run, { caseId })
    return caseId
  },
})

export const getCase = query({
  args: { caseId: v.id('cases') },
  handler: async (ctx, args) => ctx.db.get(args.caseId),
})

export const listMatches = query({
  args: { caseId: v.id('cases') },
  handler: async (ctx, args) => {
    const matches = await ctx.db
      .query('matches')
      .withIndex('by_case', (q) => q.eq('caseId', args.caseId))
      .collect()
    const clinics = await Promise.all(
      matches.map(async (match) => ({
        ...match,
        clinic: await ctx.db.get(match.clinicId),
      })),
    )
    return clinics
      .filter((match) => match.clinic !== null)
      .sort((left, right) => right.score - left.score)
  },
})
