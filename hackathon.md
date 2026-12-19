# CareCompass hackathon progress

## Current product state

- React + Vite frontend and Convex Development deployment are connected.
- The frontend supports hold-to-record, click-to-toggle, keyboard use, audio upload, and typed descriptions.
- The flow includes live Convex status updates, language detection, structured non-diagnostic triage, clinic matching, and destination emergency guidance.
- AssemblyAI transcription uses the Convex `ASSEMBLYAI_API_KEY` environment variable, the `/assemblyai-webhook` HTTP action, and a bounded polling fallback.
- Firecrawl clinic seeding is idempotent by source URL and requires the private `CLINIC_SEED_KEY` for its admin-only CLI action.
- `OPENAI_API_KEY` is not configured in the linked Development deployment. Firecrawl seeding and the provider-backed end-to-end pipeline are not verified.
- No Vercel frontend deployment is configured. The expected Hindi and Spanish sample audio files are absent from this checkout.

## Local verification

- `npm run build` passes.
- `npm run lint` passes.
- `npx convex dev` has reported Convex functions ready after the latest code changes.
- Clinic pages configured in `convex/clinicSources.ts` were reachable when checked, but the cached clinic table has not been verified.
- The Build Break skill/check was not available in the tool catalog during this work.

## UX and reliability work

The frontend uses an editorial clinical palette, layered cards, reduced-motion-aware transitions, a live recording timer and waveform, keyboard-accessible recording controls, text and file-upload fallbacks, progress announcements, retry/error states, and a persistent emergency disclaimer. The emergency callout stays within the case card width. The Sentry test control is development-only.

## Remaining verification

1. Configure provider keys in the Convex Development deployment, including `OPENAI_API_KEY` and the private clinic seed key.
2. Run the protected clinic seed and verify extracted rows and language fields.
3. Provide the Hindi and Spanish sample recordings; verify transcription, language detection, and the fallback polling path.
4. Test six triage cases, including non-health and red-flag reports.
5. Configure and verify Sentry, deploy the frontend to Vercel, and run a cold-browser end-to-end test.
6. Run `/buildbreak check` when the Build Break skill is available.
