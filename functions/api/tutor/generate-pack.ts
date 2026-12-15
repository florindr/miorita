// functions/api/tutor/generate-pack.ts — Cloudflare Pages Function: Authenticated & Rate-Limited Batch Practice Pack Proxy
import { MioritaTutorProxy } from '../../../src/ai/mioritaTutorProxy';
import {
  Env,
  checkRateLimitDurable,
  corsPreflightResponse,
  jsonResponse,
  requireSession,
} from '../_db';

const MAX_BODY_BYTES = 16 * 1024;

export const onRequestPost = async (context: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = context;
  const auth = await requireSession(request, env);
  if (auth.error) return auth.error;

  const rl = await checkRateLimitDurable(env, `tutor_pack:${auth.session.familyId}`, 25, 60 * 60 * 1000);
  if (!rl.allowed) {
    return jsonResponse(
      { error: 'Rate limit exceeded for practice pack generation.', retryAfterSec: rl.retryAfterSec },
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

    const payload = JSON.parse(rawText || '{}') as Record<string, unknown>;
    const apiKey = env.GEMINI_API_KEY || env.GOOGLE_API_KEY || '';
    const result = await MioritaTutorProxy.generatePracticePack(
      {
        childName: String(payload['childName'] || 'Copil').trim().slice(0, 40) || 'Copil',
        tier: Number(payload['tier']) as 1 | 2 | 3 | 4,
        practiceNumber: Number(payload['practiceNumber']) || 1,
        recentMistakes: Array.isArray(payload['recentMistakes'])
          ? payload['recentMistakes'].slice(0, 5).map((s) => String(s).slice(0, 120))
          : [],
        avoidSentences: Array.isArray(payload['avoidSentences'])
          ? payload['avoidSentences'].slice(0, 20).map((s) => String(s).slice(0, 140))
          : [],
        themeHint: payload['themeHint'] ? String(payload['themeHint']).slice(0, 60) : undefined,
      },
      apiKey
    );

    return jsonResponse(result.body, result.status, request, env);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Practice pack generation failed';
    return jsonResponse({ error: message }, 400, request, env);
  }
};

export async function onRequestOptions(context: { request: Request; env: Env }): Promise<Response> {
  return corsPreflightResponse(context.request, context.env);
}
