'use node'

import { Firecrawl } from 'firecrawl'
import { z } from 'zod'
import { v } from 'convex/values'
import { internal } from './_generated/api'
import { action, env, internalAction } from './_generated/server'
import { clinicSources, type ClinicCity } from './clinicSources'

const clinicSchema = z.object({
  name: z.string().trim().min(1).max(200),
  specialties: z.array(z.string().trim().min(1).max(100)).min(1),
  languages: z.array(z.string().trim().min(1).max(80)).min(1),
  contact: z.string().trim().max(500).optional(),
})

const languageNames: Record<string, string> = {
  ar: 'arabic',
  bn: 'bengali',
  de: 'german',
  en: 'english',
  es: 'spanish',
  fa: 'persian',
  fr: 'french',
  hi: 'hindi',
  id: 'indonesian',
  it: 'italian',
  ja: 'japanese',
  ko: 'korean',
  ms: 'malay',
  pt: 'portuguese',
  ru: 'russian',
  ta: 'tamil',
  tl: 'filipino',
  tr: 'turkish',
  ur: 'urdu',
  zh: 'chinese',
}

function normalize(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function specialtyScore(requested: string, offered: string[]) {
  const specialty = normalize(requested)
  return offered.reduce((best, value) => {
    const offeredSpecialty = normalize(value)
    if (offeredSpecialty === specialty) return Math.max(best, 3)
    if (
      offeredSpecialty.includes(specialty) ||
      specialty.includes(offeredSpecialty)
    ) {
      return Math.max(best, 2)
    }
    return best
  }, 0)
}

function languageScore(requested: string, offered: string[]) {
  const requestedName = normalize(languageNames[requested.toLowerCase()] ?? requested)
  return offered.reduce((best, value) => {
    const offeredLanguage = normalize(value)
    if (offeredLanguage === requestedName) return Math.max(best, 2)
    if (offeredLanguage === normalize(requested)) return Math.max(best, 1)
    return best
  }, 0)
}

function messageFromError(error: unknown) {
  return error instanceof Error ? error.message : 'Clinic processing failed.'
}

function citySources(city: string | undefined) {
  if (city === undefined) {
    return Object.entries(clinicSources).flatMap(([sourceCity, urls]) =>
      urls.map((url) => ({ city: sourceCity, url })),
    )
  }
  if (!Object.prototype.hasOwnProperty.call(clinicSources, city)) {
    throw new Error(`Unsupported clinic seed city: ${city}`)
  }
  return clinicSources[city as ClinicCity].map((url) => ({ city, url }))
}

export const seed = action({
  args: {
    city: v.optional(v.string()),
    seedKey: v.string(),
  },
  handler: async (ctx, args) => {
    const expectedKey = env.CLINIC_SEED_KEY
    if (!expectedKey) {
      throw new Error('Missing required Convex environment variable CLINIC_SEED_KEY.')
    }
    if (args.seedKey !== expectedKey) {
      throw new Error('Clinic seeding is restricted to authorized maintainers.')
    }

    const apiKey = env.FIRECRAWL_API_KEY
    if (!apiKey) {
      throw new Error('Missing required Convex environment variable FIRECRAWL_API_KEY.')
    }

    const firecrawl = new Firecrawl({
      apiKey,
      timeoutMs: 40_000,
      maxRetries: 1,
    })
    const sources = citySources(args.city)
    const failures: string[] = []
    let inserted = 0
    let skipped = 0

    for (const source of sources) {
      try {
        const alreadySeeded = await ctx.runQuery(internal.clinicsState.hasSource, {
          sourceUrl: source.url,
        })
        if (alreadySeeded) {
          skipped += 1
          continue
        }

        const page = await firecrawl.scrape(source.url, {
          formats: [{
            type: 'json',
            schema: clinicSchema,
            prompt: 'Extract only clinic facts explicitly present on this page. Do not infer languages, specialties, clinic names, or contacts. Include only languages the clinic explicitly says its staff speak or interpreter services it explicitly offers.',
          }],
        })
        if (page.metadata?.statusCode && page.metadata.statusCode >= 400) {
          throw new Error(`Source page returned HTTP ${page.metadata.statusCode}.`)
        }

        const extracted = clinicSchema.parse(page.json)
        const saved = await ctx.runMutation(
          internal.clinicsState.saveExtractedClinic,
          {
            city: source.city,
            ...extracted,
            specialties: [...new Set(extracted.specialties)],
            languages: [...new Set(extracted.languages)],
            contact: extracted.contact?.trim() || undefined,
            sourceUrl: source.url,
          },
        )
        if (saved) inserted += 1
        else skipped += 1
      } catch (error) {
        const detail = `${source.url}: ${messageFromError(error)}`
        console.error(`Firecrawl clinic extraction failed for ${detail}`)
        failures.push(detail)
      }
    }

    console.info(
      `Firecrawl clinic seed complete: inserted ${inserted}, skipped ${skipped}, failed ${failures.length}.`,
    )
    if (failures.length > 0) {
      throw new Error(
        `Seeded ${inserted} clinic records and skipped ${skipped}; ${failures.length} source(s) failed: ${failures.join(' | ')}`,
      )
    }
    return { inserted, skipped }
  },
})

export const match = internalAction({
  args: { caseId: v.id('cases') },
  handler: async (ctx, args) => {
    try {
      const { city, specialty, language, clinics, existingClinicIds } =
        await ctx.runQuery(internal.clinicsState.getMatchData, {
          caseId: args.caseId,
        })
      if (!specialty || !language) {
        await ctx.runMutation(internal.clinicsState.saveMatchingError, {
          caseId: args.caseId,
          error: 'The case is missing its specialty or detected language. Please try again.',
        })
        return
      }

      const existingIds = new Set(existingClinicIds)
      const ranked = clinics
        .map((clinic) => {
          const specialtyMatch = specialtyScore(specialty, clinic.specialties)
          const languageMatch = languageScore(language, clinic.languages)
          return {
            clinic,
            specialtyMatch,
            languageMatch,
            score:
              specialtyMatch +
              languageMatch +
              (clinic.contact ? 0.25 : 0),
          }
        })
        .filter((candidate) => candidate.specialtyMatch > 0)
        .sort((left, right) => right.score - left.score)
      const hasLanguageMatch = ranked.some((candidate) => candidate.languageMatch > 0)
      const candidates = ranked.filter(
        (candidate) =>
          !existingIds.has(candidate.clinic._id) &&
          (!hasLanguageMatch || candidate.languageMatch > 0),
      )

      for (const [index, candidate] of candidates.entries()) {
        const listedSpecialty = candidate.clinic.specialties.find(
          (value) => specialtyScore(specialty, [value]) > 0,
        )
        const listedLanguage = candidate.clinic.languages.find(
          (value) => languageScore(language, [value]) > 0,
        )
        const reason = listedLanguage
          ? `${candidate.clinic.name} in ${city} lists ${listedSpecialty} and ${listedLanguage} support.`
          : `No clinic in ${city} lists ${language} support. ${candidate.clinic.name} matches the specialty; confirm language support directly.`
        await ctx.runMutation(internal.clinicsState.insertMatch, {
          caseId: args.caseId,
          clinicId: candidate.clinic._id,
          score: candidate.score,
          reason,
        })
        if (index < candidates.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 350))
        }
      }

      await ctx.runMutation(internal.clinicsState.setMatchingDone, {
        caseId: args.caseId,
      })
    } catch (error) {
      await ctx.runMutation(internal.clinicsState.saveMatchingError, {
        caseId: args.caseId,
        error: messageFromError(error),
      })
      throw error
    }
  },
})
