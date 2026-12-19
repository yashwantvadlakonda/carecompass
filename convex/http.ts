import { httpRouter } from 'convex/server'
import { internal } from './_generated/api'
import { httpAction } from './_generated/server'

const webhookPayload = httpAction(async (ctx, request) => {
  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return new Response('Expected a JSON webhook payload.', { status: 400 })
  }

  if (
    typeof payload !== 'object' ||
    payload === null ||
    !('transcript_id' in payload) ||
    typeof payload.transcript_id !== 'string' ||
    !('status' in payload) ||
    (payload.status !== 'completed' && payload.status !== 'error')
  ) {
    return new Response('Invalid AssemblyAI webhook payload.', { status: 400 })
  }

  await ctx.runAction(internal.assembly.finalize, {
    transcriptId: payload.transcript_id,
    status: payload.status,
  })

  return new Response(null, { status: 204 })
})

const http = httpRouter()

http.route({
  path: '/assemblyai-webhook',
  method: 'POST',
  handler: webhookPayload,
})

export default http
