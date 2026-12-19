import { httpRouter } from 'convex/server'
import { internal } from './_generated/api'
import { env, httpAction } from './_generated/server'

const webhookPayload = httpAction(async (ctx, request) => {
  const expectedSecret = env.ASSEMBLYAI_API_KEY
  const suppliedSecret = request.headers.get('X-CareCompass-Webhook-Secret')
  if (!expectedSecret || suppliedSecret !== expectedSecret) {
    console.error('AssemblyAI webhook authentication failed.')
    return new Response(null, { status: 200 })
  }

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    console.error('AssemblyAI webhook received invalid JSON.')
    return new Response(null, { status: 200 })
  }

  if (
    typeof payload !== 'object' ||
    payload === null ||
    !('transcript_id' in payload) ||
    typeof payload.transcript_id !== 'string' ||
    !('status' in payload) ||
    (payload.status !== 'completed' && payload.status !== 'error')
  ) {
    console.error('AssemblyAI webhook received an invalid payload.')
    return new Response(null, { status: 200 })
  }

  try {
    await ctx.scheduler.runAfter(0, internal.assembly.finalize, {
      transcriptId: payload.transcript_id,
    })
  } catch (error) {
    console.error('Unable to queue AssemblyAI webhook finalization.', error)
  }

  return new Response(null, { status: 200 })
})

const http = httpRouter()

http.route({
  path: '/assemblyai-webhook',
  method: 'POST',
  handler: webhookPayload,
})

export default http
