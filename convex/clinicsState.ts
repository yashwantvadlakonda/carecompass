import { v } from 'convex/values'
import { internalQuery, internalMutation } from './_generated/server'

export const hasSource = internalQuery({
  args: {
    city: v.string(),
    sourceUrl: v.string(),
  },
  handler: async (ctx, args) => {
    const cityClinics = await ctx.db
      .query('clinics')
      .withIndex('by_city', (q) => q.eq('city', args.city))
      .collect()
    return cityClinics.some((clinic) => clinic.sourceUrl === args.sourceUrl)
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
    const cityClinics = await ctx.db
      .query('clinics')
      .withIndex('by_city', (q) => q.eq('city', args.city))
      .collect()
    if (cityClinics.some((clinic) => clinic.sourceUrl === args.sourceUrl)) {
      return false
    }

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
    if (!caseRecord.specialty || !caseRecord.language) {
      throw new Error('The case is missing its specialty or detected language.')
    }

    const [clinics, matches] = await Promise.all([
      ctx.db
        .query('clinics')
        .withIndex('by_city', (q) => q.eq('city', caseRecord.city))
        .collect(),
      ctx.db
        .query('matches')
        .withIndex('by_case', (q) => q.eq('caseId', args.caseId))
        .collect(),
    ])

    return {
      city: caseRecord.city,
      specialty: caseRecord.specialty,
      language: caseRecord.language,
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
    const matches = await ctx.db
      .query('matches')
      .withIndex('by_case', (q) => q.eq('caseId', args.caseId))
      .collect()
    if (matches.some((match) => match.clinicId === args.clinicId)) return false

    await ctx.db.insert('matches', args)
    return true
  },
})

export const setMatchingDone = internalMutation({
  args: { caseId: v.id('cases') },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db.get('cases', args.caseId)
    if (!caseRecord) throw new Error('The case could not be found.')
    await ctx.db.patch('cases', args.caseId, {
      status: 'done',
      error: undefined,
    })
  },
})

export const saveMatchingError = internalMutation({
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
