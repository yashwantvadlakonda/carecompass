# CareCompass

CareCompass helps travelers describe a health concern in their own language and prepare a concise, non-diagnostic summary for a clinician. It transcribes an audio recording, routes the report to a medical specialty with an urgency level, and matches it to cached clinics in the selected destination. Case progress and clinic results update live through Convex.

> Not medical advice. In an emergency call your local emergency number.

CareCompass is a hackathon prototype, not a medical service. Do not submit real patient health information.

## Deployment status

- Convex Development backend: https://giddy-dogfish-287.convex.cloud
- Frontend: not deployed to Vercel.
- `npm run build` and `npm run lint` pass locally.
- The Convex Development deployment has reported that `OPENAI_API_KEY` is not configured. End-to-end transcription and triage have not been verified.
- Clinic source pages were reachable when checked, but Firecrawl seeding has not been run or verified.
- The sample buttons expect `public/samples/sample-hindi.mp3` and `public/samples/sample-spanish.mp3`; those files are not present in this checkout.

## Architecture

```text
React + Vite browser
  ├─ audio upload ──> Convex Storage ──> AssemblyAI transcription
  │                                      └─ webhook or bounded polling fallback
  ├─ reactive Convex queries <── case state and live clinic matches
  └─ Sentry frontend monitoring
                                           │
                                           v
                               Mastra triage action
                              (structured, non-diagnostic)
                                           │
                                           v
                         Firecrawl-cached clinic records
                         └─ ranked matches inserted live
```

## Partner integrations

| Partner | Integration files | SDK / purpose | Required environment |
| --- | --- | --- | --- |
| AssemblyAI | `convex/assembly.ts`, `convex/http.ts` | Official `assemblyai` SDK types; language-detecting transcription, webhook, and polling fallback | `ASSEMBLYAI_API_KEY` in Convex |
| Mastra | `convex/triage.ts` | `@mastra/core` agent with Zod-validated structured output | `OPENAI_API_KEY` in Convex |
| Firecrawl | `convex/clinics.ts` | Official `firecrawl` Node SDK; schema-based extraction from clinic pages | `FIRECRAWL_API_KEY` in Convex |
| Sentry | `src/lib/sentry.ts`, `src/main.tsx` | `@sentry/react` initialization, React error boundary, and runtime reporting | `VITE_SENTRY_DSN` in the frontend |

`@convex-dev/mastra` is an official Convex component, but its published alpha peer dependencies require Convex `<1.25` and Mastra `0.6.x`; this app uses Convex `1.52` and Mastra `1.91`, so the direct Mastra Node action is used. The Firecrawl component listed in the Convex directory is community-maintained, so the official Firecrawl SDK is used directly.

## Local setup

Requirements: Node.js and a Convex account connected to this project.

1. Install dependencies:

   ```sh
   npm install
   ```

2. Start/connect the Convex Development deployment and configure its provider keys. Enter each value using the CLI; never commit these values:

   ```sh
   npx convex dev
   npx convex env set ASSEMBLYAI_API_KEY
   npx convex env set OPENAI_API_KEY
   npx convex env set FIRECRAWL_API_KEY
   npx convex env set CLINIC_SEED_KEY
   ```

   Convex's `run` command only invokes public functions, so the seed is an admin-key-protected public action that writes through internal mutations. `CLINIC_SEED_KEY` protects the CLI entry point; use a strong random value and keep it private. To seed all configured cities:

   ```sh
   npx convex run clinics:seed "{seedKey:'<CLINIC_SEED_KEY>'}"
   ```

   To seed one city, include `city:'Dubai'` in the arguments. Use a high-entropy hex key so it contains no quote characters. Seeding is idempotent by source URL. Each failed source is logged and reported; it does not prevent other sources from being processed.

3. Configure the frontend. Copy `.env.example` to `.env.local`, then set `VITE_CONVEX_URL` to the Development deployment URL and optionally set `VITE_SENTRY_DSN`.

4. Start Vite:

   ```sh
   npm run dev
   ```

The Firecrawl extractor stores only clinic facts found on the source page. It does not infer a clinic's staff languages from a translated website. A page that does not explicitly identify a specialty and language support is reported as a failed extraction rather than given fabricated data.

## 60-second demo

1. Open the local app and select **Dubai**.
2. Hold the recording button, choose **Click to toggle**, upload an audio clip, or select **Type instead**.
3. Watch the progress indicator, detected-language badge, transcript, urgency, and English summary update without refreshing.
4. Show the ranked clinics and source links as they appear. Red-flag reports should display the emergency banner and local emergency number.
5. In a development build, **Trigger test error** sends an event to the configured Sentry project. It is hidden from production builds.

For repeatable sample recordings, the Hindi clip can say: “मुझे पिछले कुछ दिनों से सिरदर्द हो रहा है। यह धीरे-धीरे शुरू हुआ। आज सुबह से यह थोड़ा तेज़ है। मुझे उल्टी नहीं हुई है और मुझे बोलने या चलने में कोई परेशानी नहीं है। मैं डॉक्टर से अपनी परेशानी साझा करना चाहता हूँ।” The Spanish clip can say: “Desde hace unos minutos tengo dolor en el pecho y me cuesta respirar. También me siento muy débil. Por favor, necesito que registren exactamente lo que estoy sintiendo para que un profesional lo revise.” These are fictional test scripts, not medical advice. Add the recordings at the sample paths above to enable the buttons.

## Known limitations

- No Vercel frontend deployment or production end-to-end verification is currently recorded.
- Provider credentials, Firecrawl extraction results, and Sentry dashboard delivery must be configured and verified in their respective accounts.
- Sample audio assets are not included in this checkout.
- Clinic records are cached and may become outdated. Verify clinic information and language availability directly with each provider.
- The browser-generated session ID supports case scoping and a five-cases-per-hour limit; it is not authentication.
- No booking, emergency dispatch, clinician review, or medical diagnosis is provided.

## Checks

```sh
npm run build
npm run lint
```
