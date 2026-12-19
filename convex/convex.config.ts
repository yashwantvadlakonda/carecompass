import { defineApp } from 'convex/server'
import { v } from 'convex/values'

const app = defineApp({
  env: {
    ASSEMBLYAI_API_KEY: v.optional(v.string()),
    CLINIC_SEED_KEY: v.optional(v.string()),
    FIRECRAWL_API_KEY: v.optional(v.string()),
    OPENAI_API_KEY: v.optional(v.string()),
  },
})

export default app
