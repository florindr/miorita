// src/companion.ts — Shared Agentic Socratic Companion Core
// Guardrails, sentence bounds, non-punitive text cleaning, timeout/retry/fallback client, and visual widget registry.

export const DEFAULT_FORBIDDEN_NEGATIVE_WORDS = [
  'wrong',
  'incorrect',
  'false',
  'failed',
  'bad',
  'mistake',
  'error',
] as const;

export function countSentences(text: string): number {
  if (!text || !text.trim()) return 0;
  const matches = text.match(/[^.!?]+[.!?]+(\s|$)/g);
  if (!matches) {
    return text.trim().length > 0 ? 1 : 0;
  }
  return matches.length;
}

export interface SocraticValidationOptions {
  maxSentences?: number;
  forbiddenWords?: readonly string[];
  requireQuestionMark?: boolean;
}

export function validateSocraticTurn(
  hint: string,
  interactivePrompt?: string,
  options?: SocraticValidationOptions
): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  const forbidden = options?.forbiddenWords ?? DEFAULT_FORBIDDEN_NEGATIVE_WORDS;
  const maxSentences = options?.maxSentences ?? 3;
  const requireQuestionMark = options?.requireQuestionMark ?? true;

  const fullText = `${hint} ${interactivePrompt || ''}`.toLowerCase();

  for (const word of forbidden) {
    const regex = new RegExp(`\\b${word}\\b`, 'i');
    if (regex.test(fullText)) {
      issues.push(`Contains forbidden negative word: "${word}"`);
    }
  }

  const totalSentences =
    countSentences(hint) + (interactivePrompt ? countSentences(interactivePrompt) : 0);
  if (totalSentences > maxSentences) {
    issues.push(
      `Exceeds ${maxSentences} sentences constraint (found ${totalSentences} sentences)`
    );
  }

  if (requireQuestionMark && interactivePrompt && !interactivePrompt.trim().endsWith('?')) {
    issues.push('Interactive prompt does not end with a question mark');
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

export interface CleanCompanionTextOptions {
  openQuote?: string;
  closeQuote?: string;
  stripLeadingPraiseRegex?: RegExp;
}

export const ROMANIAN_LEADING_PRAISE_REGEX =
  /^(bravo[^.!?:]*[.!?:]\s*|excelent[^.!?:]*[.!?:]\s*|super[^.!?:]*[.!?:]\s*|corect[^.!?:]*[.!?:]\s*|minunat[^.!?:]*[.!?:]\s*|exact[^.!?:]*[.!?:]\s*|foarte bine[^.!?:]*[.!?:]\s*)+/i;

export function cleanCompanionText(
  rawText: unknown,
  options?: CleanCompanionTextOptions
): string {
  const openQ = options?.openQuote ?? '„';
  const closeQ = options?.closeQuote ?? '”';
  let cleaned = String(rawText ?? '')
    .replace(/\*\*([^*]+)\*\*/g, `${openQ}$1${closeQ}`)
    .replace(/\*([^*]+)\*/g, `${openQ}$1${closeQ}`)
    .trim();

  if (options?.stripLeadingPraiseRegex) {
    cleaned = cleaned.replace(options.stripLeadingPraiseRegex, '').trim();
  }
  return cleaned;
}

export interface CompanionClientOptions<TRequest, TResponse> {
  endpoint: string;
  timeoutMs?: number;
  maxRetries?: number;
  headers?: () => Record<string, string>;
  validateResponse?: (response: TResponse) => { valid: boolean; issues: string[] };
  onConstraintViolation?: (issues: string[], request: TRequest) => void;
  onFailure?: (request: TRequest, errorMessage: string) => void;
  getFallback: (request: TRequest) => TResponse;
  decorateLiveResponse?: (response: TResponse) => TResponse;
  fetcher?: typeof fetch;
}

export class CompanionSessionClient<TRequest, TResponse> {
  private readonly opts: CompanionClientOptions<TRequest, TResponse>;

  constructor(options: CompanionClientOptions<TRequest, TResponse>) {
    this.opts = options;
  }

  async sendTurn(request: TRequest): Promise<TResponse> {
    const totalAttempts = 1 + (this.opts.maxRetries ?? 1);
    const timeoutMs = this.opts.timeoutMs ?? 5000;
    const fetcher = this.opts.fetcher ?? fetch;
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= totalAttempts; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const extraHeaders = this.opts.headers ? this.opts.headers() : {};
        const response = await fetcher(this.opts.endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            ...extraHeaders,
          },
          body: JSON.stringify(request),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`Proxy responded with status ${response.status}`);
        }

        const data = (await response.json()) as TResponse;
        if (this.opts.validateResponse) {
          const validation = this.opts.validateResponse(data);
          if (!validation.valid) {
            this.opts.onConstraintViolation?.(validation.issues, request);
            return this.opts.getFallback(request);
          }
        }

        return this.opts.decorateLiveResponse ? this.opts.decorateLiveResponse(data) : data;
      } catch (err: unknown) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (attempt < totalAttempts) {
          continue;
        }
      } finally {
        clearTimeout(timeoutId);
      }
    }

    const errorMsg = lastError?.message || 'Network timeout or unreachable proxy';
    this.opts.onFailure?.(request, errorMsg);
    return this.opts.getFallback(request);
  }
}

export type WidgetValidator<TWidget, TContext> = (
  raw: Record<string, unknown>,
  context: TContext
) => TWidget | null;

export class CompanionWidgetRegistry<TWidget, TContext = Record<string, unknown>> {
  private readonly validators = new Map<string, WidgetValidator<TWidget, TContext>>();
  private readonly fallbackFactory: (context: TContext) => TWidget;

  constructor(fallbackFactory: (context: TContext) => TWidget) {
    this.fallbackFactory = fallbackFactory;
  }

  register(type: string, validator: WidgetValidator<TWidget, TContext>): this {
    this.validators.set(type, validator);
    return this;
  }

  normalize(raw: unknown, context: TContext): TWidget {
    if (raw && typeof raw === 'object') {
      const rec = raw as Record<string, unknown>;
      const type = typeof rec['type'] === 'string' ? rec['type'] : '';
      const validator = this.validators.get(type);
      if (validator) {
        const normalized = validator(rec, context);
        if (normalized !== null) return normalized;
      }
    }
    return this.fallbackFactory(context);
  }
}
