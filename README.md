# CareCompass

CareCompass helps travelers describe a health concern in their own language and prepare a concise, non-diagnostic summary for a clinician. It transcribes the recording, routes it to a medical specialty with an urgency level, and matches it to clinics with relevant specialties and explicitly listed language support. Case updates and clinic matches appear live through Convex.

> Not medical advice. In an emergency call your local emergency number.

## Live status

- Convex Development backend: https://giddy-dogfish-287.convex.cloud
- Frontend: not deployed to Vercel yet.

This is a hackathon prototype, not a medical service. Do not submit real patient health information.

## Partner integrations

| Partner | Integration file | SDK / purpose | Required environment |
| --- | --- | --- | --- |
| AssemblyAI | `convex/assembly.ts` | Official `assemblyai` SDK; language-detecting transcription and transcript retrieval | `ASSEMBLYAI_API_KEY` in Convex |
| Mastra | `convex/triage.ts` | `@mastra/core` agent with Zod-validated structured output | `OPENAI_API_KEY` in Convex |
| Firecrawl | `convex/clinics.ts` | Official `firecrawl` Node SDK; schema-based extraction from clinic pages | `FIRECRAWL_API_KEY` in Convex |
| Sentry | `src/lib/sentry.ts` | `@sentry/react` error monitoring | `VITE_SENTRY_DSN` in the frontend |

`@convex-dev/mastra` is an official Convex component, but its published alpha peer dependencies require Convex `<1.25` and Mastra `0.6.x`; this app uses Convex `1.52` and Mastra `1.91`, so the direct Mastra Node action is used instead. The Firecrawl component listed in the Convex directory is community-maintained, so the official Firecrawl SDK is used directly.

## Local setup

Requirements: Node.js and an authenticated Convex account.

1. Install packages:

   ```sh
   npm install
   ```

2. Connect the project to its Convex Development deployment and configure backend keys. Enter each value at the CLI prompt; do not put secrets in frontend variables or source control:

   ```sh
   npx convex dev
   npx convex env set ASSEMBLYAI_API_KEY
   npx convex env set OPENAI_API_KEY
   npx convex env set FIRECRAWL_API_KEY
   ```

   `npx convex dev` generates the local Convex URL configuration. The frontend reads `VITE_CONVEX_URL` and `VITE_SENTRY_DSN`; see `.env.example`.

3. Extract and cache the clinic pages in Convex. This internal action skips source URLs already stored:

   ```sh
   npx convex run clinics:seed
   ```

   To seed one city, pass JSON arguments, for example `npx convex run clinics:seed "{city:'Dubai'}"`.

4. Start the frontend:

   ```sh
   npm run dev
   ```

The clinic extractor only stores specialties, staff-language support, and contact details that Firecrawl can extract from the linked source page. If a page does not explicitly identify languages spoken or interpreter support, it is not treated as a language match.

## 60-second demo

1. Open the app and select **Dubai**.
2. Hold the recording button, or choose **Click to toggle**, and describe a concern in Hindi or Spanish for about 20 seconds. Choose **Type instead** if you cannot speak aloud.
3. Watch the three-step indicator and live case update. Show the detected-language badge, transcript, urgency, and English doctor summary.
4. As clinic matches appear, point out their specialty/language reason and source link. For an emergency scenario, use a recording that reports a red-flag symptom; the case should show the warm-amber emergency notice and Dubai emergency numbers.
5. In a development build only, click **Trigger test error** and confirm the event appears in the Sentry project. The control is intentionally hidden in production.

The interface supports hold-to-record with pointer cancel/leave handling, keyboard operation, an elapsed timer and animated waveform, reduced-motion preferences, and a text-entry fallback. Destination emergency numbers are shown in the persistent safety notice.

## Checks

```sh
npm run build
npm run lint
```
