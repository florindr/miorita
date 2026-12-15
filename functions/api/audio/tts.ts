// functions/api/audio/tts.ts — Cloudflare Pages Function: Durable Rate-Limited & Cached Romanian Audio Snippet Proxy
import {
  Env,
  checkRateLimitDurable,
  corsPreflightResponse,
  getCorsHeaders,
  jsonResponse,
} from '../_db';

export const onRequestGet = async (context: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = context;
  const clientIp =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'anon';

  const rl = await checkRateLimitDurable(env, `tts:${clientIp}`, 300, 60 * 60 * 1000);
  if (!rl.allowed) {
    return jsonResponse(
      { error: 'Rate limit exceeded for audio TTS snippets.', retryAfterSec: rl.retryAfterSec },
      429,
      request,
      env
    );
  }

  const url = new URL(request.url);
  const rawText = (url.searchParams.get('text') || '').trim().slice(0, 220);
  if (!rawText) {
    return jsonResponse({ error: 'Missing text parameter' }, 400, request, env);
  }

  try {
    const upstreamUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=ro&client=tw-ob&q=${encodeURIComponent(
      rawText
    )}`;
    const upRes = await fetch(upstreamUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
    });

    if (!upRes.ok || !upRes.body) {
      return jsonResponse({ error: 'Upstream TTS unavailable' }, 502, request, env);
    }

    const audioBytes = await upRes.arrayBuffer();
    return new Response(audioBytes, {
      status: 200,
      headers: {
        ...getCorsHeaders(request, env),
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'public, max-age=604800, immutable',
      },
    });
  } catch {
    return jsonResponse({ error: 'TTS fetch failed' }, 502, request, env);
  }
};

export async function onRequestOptions(context: { request: Request; env: Env }): Promise<Response> {
  return corsPreflightResponse(context.request, context.env);
}
