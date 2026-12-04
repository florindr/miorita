// functions/api/tutor/chat.ts — Cloudflare Pages Function: Authenticated & Rate-Limited Gemini Tutor Proxy
import { MioritaTutorProxy } from '../../../src/ai/mioritaTutorProxy';
import {
  Env,
  checkRateLimitDurable,
  corsPreflightResponse,
  jsonResponse,
  requireSession,
} from '../_db';

const MAX_BODY_BYTES = 32 * 1024;
const MAX_HISTORY_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 500;
const MAX_INPUT_CHARS = 400;

export const onRequestPost = async (context: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = context;
  const auth = await requireSession(request, env);
  if (auth.error) return auth.error;

  const rl = await checkRateLimitDurable(env, `tutor:${auth.session.familyId}`, 30, 60 * 60 * 1000);
  if (!rl.allowed) {
    return jsonResponse(
      { error: 'Rate limit exceeded for tutor requests.', retryAfterSec: rl.retryAfterSec },
      429,
      request,
      env
    );
  }

  try {
    const rawText = await request.text();
    if (rawText.length > MAX_BODY_BYTES) {
      return jsonResponse({ error: 'Payload too large' }, 413, request, env);
    }

    const payload = JSON.parse(rawText || '{}') as Record<string, any>;
    const sanitizedMessages = Array.isArray(payload.messages)
      ? payload.messages.slice(-MAX_HISTORY_MESSAGES).map((m: any) => ({
          role: m?.role === 'tudor' ? 'tudor' : 'miorita',
          text: String(m?.text || '').slice(0, MAX_MESSAGE_CHARS),
          phase: typeof m?.phase === 'number' ? m.phase : undefined,
        }))
      : [];

    const sanitizedPayload = {
      ...payload,
      messages: sanitizedMessages,
      tudorInput: String(payload.tudorInput || '').slice(0, MAX_INPUT_CHARS),
      childName: String(payload.childName || 'Copil').trim().slice(0, 40) || 'Copil',
    };

    const apiKey = env.GEMINI_API_KEY || env.GOOGLE_API_KEY || '';
    const result = await MioritaTutorProxy.handleChatTurn(sanitizedPayload as any, apiKey);
    return jsonResponse(result.body, result.status, request, env);
  } catch (err: any) {
    return jsonResponse({ error: err?.message || 'Tutor chat failed' }, 400, request, env);
  }
};

export async function onRequestOptions(context: { request: Request; env: Env }): Promise<Response> {
  return corsPreflightResponse(context.request, context.env);
}
