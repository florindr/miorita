// src/ai.ts — Shared Gemini Edge Proxy with Model Fallback Chain, Multimodal Support & Header Auth

export const DEFAULT_GEMINI_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
] as const;

export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export function resolveGeminiApiKey(env?: {
  GEMINI_API_KEY?: string;
  GOOGLE_API_KEY?: string;
}): string {
  if (env?.GEMINI_API_KEY) return env.GEMINI_API_KEY;
  if (env?.GOOGLE_API_KEY) return env.GOOGLE_API_KEY;
  const g = globalThis as { process?: { env?: Record<string, string | undefined> } };
  if (typeof g.process !== 'undefined' && g.process?.env) {
    return g.process.env['GEMINI_API_KEY'] || g.process.env['GOOGLE_API_KEY'] || '';
  }
  return '';
}

export function dataUriToInlinePart(
  dataUri: string
): { inline_data: { mime_type: string; data: string } } | null {
  const match = String(dataUri || '').match(/^data:([^;]+);base64,(.+)$/);
  const mime = match?.[1];
  const b64 = match?.[2];
  if (!mime || !b64) return null;
  return {
    inline_data: {
      mime_type: mime,
      data: b64,
    },
  };
}

export interface GeminiJsonCallOptions {
  apiKey: string;
  systemInstruction: string;
  contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }>;
  models?: readonly string[];
  temperature?: number;
  topP?: number;
  timeoutMs?: number;
  maxInputChars?: number;
  maxPayloadBytes?: number;
  fetcher?: typeof fetch;
}

export type GeminiJsonCallResult<T> =
  | { ok: true; status: 200; model: string; data: T }
  | { ok: false; status: number; error: string };

function measureTextChars(
  contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }>
): number {
  let total = 0;
  for (const c of contents) {
    for (const part of c.parts) {
      if (typeof part['text'] === 'string') {
        total += part['text'].length;
      }
    }
  }
  return total;
}

export async function callGeminiJson<T = Record<string, unknown>>(
  options: GeminiJsonCallOptions
): Promise<GeminiJsonCallResult<T>> {
  if (!options.apiKey) {
    return { ok: false, status: 503, error: 'Serverless GEMINI_API_KEY is not configured.' };
  }

  const maxChars = options.maxInputChars ?? 64_000;
  const textChars = measureTextChars(options.contents);
  if (textChars > maxChars) {
    return { ok: false, status: 413, error: `Prompt exceeds ${maxChars} character limit.` };
  }

  const body = JSON.stringify({
    system_instruction: { parts: [{ text: options.systemInstruction }] },
    contents: options.contents,
    generationConfig: {
      temperature: options.temperature ?? 0.35,
      topP: options.topP ?? 0.85,
      response_mime_type: 'application/json',
    },
  });

  const maxBytes = options.maxPayloadBytes ?? 6_000_000;
  if (body.length > maxBytes) {
    return { ok: false, status: 413, error: `Request payload exceeds ${maxBytes} byte limit.` };
  }

  const models = options.models ?? DEFAULT_GEMINI_MODELS;
  const fetcher = options.fetcher ?? fetch;
  const timeoutMs = options.timeoutMs ?? 12_000;
  let lastError = 'No models attempted';

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetcher(`${GEMINI_API_BASE}/${model}:generateContent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': options.apiKey,
        },
        body,
        signal: controller.signal,
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        lastError = `Model ${model} returned (${res.status})${errBody ? `: ${errBody.slice(0, 180)}` : ''}`;
        continue;
      }

      const payload = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        lastError = `Model ${model} returned empty candidate`;
        continue;
      }

      const cleaned = rawText
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '');
      const parsed = JSON.parse(cleaned) as T;
      return { ok: true, status: 200, model, data: parsed };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      lastError = `Model ${model} failed: ${msg}`;
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false, status: 502, error: `All Gemini models failed: ${lastError}` };
}
