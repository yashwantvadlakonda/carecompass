import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export default defineSchema({
  cases: defineTable({
    audioId: v.optional(v.id('_storage')),
    sessionId: v.string(),
    city: v.string(),
    inputMethod: v.optional(v.union(v.literal('voice'), v.literal('text'))),
    status: v.union(
      v.literal('uploaded'),
      v.literal('transcribing'),
      v.literal('triaging'),
      v.literal('matching'),
      v.literal('done'),
      v.literal('error'),
    ),
    transcriptId: v.optional(v.string()),
    language: v.optional(v.string()),
    transcript: v.optional(v.string()),
    specialty: v.optional(v.string()),
    urgency: v.optional(
      v.union(v.literal('routine'), v.literal('soon'), v.literal('emergency')),
    ),
    doctorSummary: v.optional(v.string()),
    error: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index('by_transcript', ['transcriptId'])
    .index('by_session', ['sessionId']),
  clinics: defineTable({
    city: v.string(),
    name: v.string(),
    specialties: v.array(v.string()),
    languages: v.array(v.string()),
    contact: v.optional(v.string()),
    sourceUrl: v.string(),
  })
    .index('by_city', ['city'])
    .index('by_source', ['sourceUrl']),
  matches: defineTable({
    caseId: v.id('cases'),
    clinicId: v.id('clinics'),
    score: v.number(),
    reason: v.string(),
  }).index('by_case', ['caseId']),
})
