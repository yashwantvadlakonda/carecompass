import { v } from 'convex/values'
import { internalMutation, internalQuery } from './_generated/server'

export const hasSource = internalQuery({
  args: { sourceUrl: v.string() },
  handler: async (ctx, args) => {
    const clinic = await ctx.db
      .query('clinics')
      .withIndex('by_source', (q) => q.eq('sourceUrl', args.sourceUrl))
      .first()
    return clinic !== null
  },
})

export const saveExtractedClinic = internalMutation({
  args: {
    city: v.string(),
    name: v.string(),
    specialties: v.array(v.string()),
    languages: v.array(v.string()),
    contact: v.optional(v.string()),
    sourceUrl: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query('clinics')
      .withIndex('by_source', (q) => q.eq('sourceUrl', args.sourceUrl))
      .first()
    if (existing) return false

    await ctx.db.insert('clinics', {
      ...args,
      contact: args.contact || undefined,
    })
    return true
  },
})

export const getMatchData = internalQuery({
  args: { caseId: v.id('cases') },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db.get('cases', args.caseId)
    if (!caseRecord) throw new Error('The case could not be found.')
    if (caseRecord.status !== 'matching') {
      return {
        city: caseRecord.city,
        specialty: caseRecord.specialty ?? '',
        language: caseRecord.language ?? '',
        status: caseRecord.status,
        clinics: [],
        existingClinicIds: [],
      }
    }

    const [clinics, matches] = await Promise.all([
      ctx.db
        .query('clinics')
        .withIndex('by_city', (q) => q.eq('city', caseRecord.city))
        .take(100),
      ctx.db
        .query('matches')
        .withIndex('by_case', (q) => q.eq('caseId', args.caseId))
        .take(100),
    ])

    return {
      city: caseRecord.city,
      specialty: caseRecord.specialty ?? '',
      language: caseRecord.language ?? '',
      status: caseRecord.status,
      clinics,
      existingClinicIds: matches.map((match) => match.clinicId),
    }
  },
})

export const insertMatch = internalMutation({
  args: {
    caseId: v.id('cases'),
    clinicId: v.id('clinics'),
    score: v.number(),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db.get('cases', args.caseId)
    if (!caseRecord || caseRecord.status !== 'matching') return false

    const matches = await ctx.db
      .query('matches')
      .withIndex('by_case', (q) => q.eq('caseId', args.caseId))
      .take(100)
    if (matches.some((match) => match.clinicId === args.clinicId)) return false

    await ctx.db.insert('matches', args)
    return true
  },
})

export const setMatchingDone = internalMutation({
  args: { caseId: v.id('cases') },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db.get('cases', args.caseId)
    if (!caseRecord || caseRecord.status !== 'matching') return false
    await ctx.db.patch('cases', args.caseId, {
      status: 'done',
      error: undefined,
    })
    return true
  },
})

export const saveMatchingError = internalMutation({
  args: {
    caseId: v.id('cases'),
    error: v.string(),
  },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db.get('cases', args.caseId)
    if (!caseRecord || caseRecord.status !== 'matching') return false
    await ctx.db.patch('cases', args.caseId, {
      status: 'error',
      error: args.error,
    })
    return true
  },
})
