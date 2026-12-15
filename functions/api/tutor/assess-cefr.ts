// functions/api/tutor/assess-cefr.ts — Cloudflare Pages Function: Authenticated & Rate-Limited CEFR B1 Production Assessor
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

  const rl = await checkRateLimitDurable(env, `cefr_assess:${auth.session.familyId}`, 15, 60 * 60 * 1000);
  if (!rl.allowed) {
    return jsonResponse(
      { error: 'Rate limit exceeded for CEFR assessment grading.', retryAfterSec: rl.retryAfterSec },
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
    const rawSubs = Array.isArray(payload['submissions']) ? payload['submissions'] : [];
    const submissions = rawSubs.slice(0, 3).map((item: any, idx: number) => ({
      promptId: String(item?.promptId || `p-${idx}`).slice(0, 40),
      promptRo: String(item?.promptRo || '').slice(0, 240),
      responseRo: String(item?.responseRo || '').slice(0, 500),
      expectedMarkers: Array.isArray(item?.expectedMarkers) ? item.expectedMarkers : ['reason'],
    }));

    const result = await MioritaTutorProxy.assessCefrProduction(
      {
        childName: String(payload['childName'] || 'Copil').trim().slice(0, 40) || 'Copil',
        submissions,
      },
      apiKey
    );

    return jsonResponse(result.body, result.status, request, env);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'CEFR assessment grading failed';
    return jsonResponse({ error: message }, 400, request, env);
  }
};

export async function onRequestOptions(context: { request: Request; env: Env }): Promise<Response> {
  return corsPreflightResponse(context.request, context.env);
}
