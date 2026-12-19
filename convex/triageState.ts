import { v } from 'convex/values'
import { internal } from './_generated/api'
import {
  internalMutation,
  internalQuery,
} from './_generated/server'

export const getPatientReport = internalQuery({
  args: { caseId: v.id('cases') },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db.get('cases', args.caseId)
    if (!caseRecord || caseRecord.status !== 'triaging') return null
    return {
      language: caseRecord.language,
      transcript: caseRecord.transcript ?? '',
    }
  },
})

export const saveTriage = internalMutation({
  args: {
    caseId: v.id('cases'),
    specialty: v.string(),
    urgency: v.union(
      v.literal('routine'),
      v.literal('soon'),
      v.literal('emergency'),
    ),
    doctorSummary: v.string(),
  },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db.get('cases', args.caseId)
    if (!caseRecord || caseRecord.status !== 'triaging') return false
    await ctx.db.patch('cases', args.caseId, {
      specialty: args.specialty,
      urgency: args.urgency,
      doctorSummary: args.doctorSummary,
      status: 'matching',
      error: undefined,
    })
    await ctx.scheduler.runAfter(0, internal.clinics.match, {
      caseId: args.caseId,
    })
    return true
  },
})

export const saveError = internalMutation({
  args: {
    caseId: v.id('cases'),
    error: v.string(),
  },
  handler: async (ctx, args) => {
    const caseRecord = await ctx.db.get('cases', args.caseId)
    if (!caseRecord || caseRecord.status !== 'triaging') return false
    await ctx.db.patch('cases', args.caseId, {
      status: 'error',
      error: args.error,
    })
    return true
  },
})
