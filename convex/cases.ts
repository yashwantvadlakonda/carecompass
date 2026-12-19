import { v } from 'convex/values'
import { internal } from './_generated/api'
import { mutation, query, type MutationCtx } from './_generated/server'
import { clinicSources } from './clinicSources'

const maxAudioBytes = 10 * 1024 * 1024
const maxCasesPerHour = 5
const hourMs = 60 * 60 * 1000
const sessionIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function assertSessionId(sessionId: string) {
  if (!sessionIdPattern.test(sessionId)) {
    throw new Error('This browser session is invalid. Reload the page and try again.')
  }
}

function assertCity(city: string) {
  if (!Object.prototype.hasOwnProperty.call(clinicSources, city)) {
    throw new Error('Choose a supported destination city.')
  }
}

async function assertWithinCaseLimit(ctx: MutationCtx, sessionId: string) {
  const recentCases = await ctx.db
    .query('cases')
    .withIndex('by_session', (q) => q.eq('sessionId', sessionId))
    .order('desc')
    .take(maxCasesPerHour)
  const cutoff = Date.now() - hourMs
  const count = recentCases.filter(
    (caseRecord) => (caseRecord.createdAt ?? caseRecord._creationTime) >= cutoff,
  ).length

  if (count >= maxCasesPerHour) {
    throw new Error('You have reached the limit of 5 requests per hour. Please try again later.')
  }
}

export const generateUploadUrl = mutation({
  args: { sessionId: v.string() },
  handler: async (ctx, args) => {
    assertSessionId(args.sessionId)
    await assertWithinCaseLimit(ctx, args.sessionId)
    return ctx.storage.generateUploadUrl()
  },
})

export const createCase = mutation({
  args: {
    audioId: v.id('_storage'),
    sessionId: v.string(),
    city: v.string(),
  },
  handler: async (ctx, args) => {
    assertSessionId(args.sessionId)
    assertCity(args.city)
    await assertWithinCaseLimit(ctx, args.sessionId)

    const metadata = await ctx.storage.getMetadata(args.audioId)
    if (!metadata) throw new Error('The uploaded recording could not be found.')
    if (metadata.size > maxAudioBytes) {
      throw new Error('Audio files must be 10 MB or smaller.')
    }
    if (
      metadata.contentType &&
      !metadata.contentType.startsWith('audio/') &&
      metadata.contentType !== 'application/octet-stream'
    ) {
      throw new Error('Choose a valid audio file to continue.')
    }

    const caseId = await ctx.db.insert('cases', {
      audioId: args.audioId,
      sessionId: args.sessionId,
      city: args.city,
      inputMethod: 'voice',
      status: 'uploaded',
      createdAt: Date.now(),
    })
    await ctx.scheduler.runAfter(0, internal.assembly.submit, { caseId })
    return caseId
  },
})

export const createTextCase = mutation({
  args: {
    sessionId: v.string(),
    city: v.string(),
    language: v.string(),
    transcript: v.string(),
  },
  handler: async (ctx, args) => {
    assertSessionId(args.sessionId)
    assertCity(args.city)
    await assertWithinCaseLimit(ctx, args.sessionId)

    const language = args.language.trim()
    const transcript = args.transcript.trim()
    if (!language) throw new Error('Enter the language used in your description.')
    if (!transcript) throw new Error('Describe the concern before continuing.')
    if (transcript.length > 10_000) {
      throw new Error('Please keep the typed description under 10,000 characters.')
    }

    const caseId = await ctx.db.insert('cases', {
      sessionId: args.sessionId,
      city: args.city,
      inputMethod: 'text',
      language,
      transcript,
      status: 'triaging',
      createdAt: Date.now(),
    })
    await ctx.scheduler.runAfter(0, internal.triage.run, { caseId })
    return caseId
  },
})

export const getCase = query({
  args: { caseId: v.id('cases'), sessionId: v.string() },
  handler: async (ctx, args) => {
    assertSessionId(args.sessionId)
    const caseRecord = await ctx.db.get('cases', args.caseId)
    return caseRecord?.sessionId === args.sessionId ? caseRecord : null
  },
})

export const listMatches = query({
  args: { caseId: v.id('cases'), sessionId: v.string() },
  handler: async (ctx, args) => {
    assertSessionId(args.sessionId)
    const caseRecord = await ctx.db.get('cases', args.caseId)
    if (caseRecord?.sessionId !== args.sessionId) return []

    const matches = await ctx.db
      .query('matches')
      .withIndex('by_case', (q) => q.eq('caseId', args.caseId))
      .collect()
    const clinics = await Promise.all(
      matches.map(async (match) => ({
        ...match,
        clinic: await ctx.db.get('clinics', match.clinicId),
      })),
    )
    return clinics
      .filter((match) => match.clinic !== null)
      .sort((left, right) => right.score - left.score)
  },
})

export const listCities = query({
  args: {},
  handler: () => Object.keys(clinicSources),
})
