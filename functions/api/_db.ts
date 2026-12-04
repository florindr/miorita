// functions/api/_db.ts — Cloudflare Pages Functions D1 Helper, Auth & Cryptographic Utilities

export interface D1Result<T = Record<string, unknown>> {
  results?: T[];
  success?: boolean;
  meta?: Record<string, unknown>;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  exec?(query: string): Promise<unknown>;
}

export interface Env {
  MIORITA_DB?: D1Database;
  CLAWEY_DB?: D1Database;
  GOOGLE_CLIENT_ID?: string;
  JWT_SECRET?: string;
  GEMINI_API_KEY?: string;
  GOOGLE_API_KEY?: string;
  ALLOWED_ORIGINS?: string;
  ALLOW_DEMO_AUTH?: string;
}

export interface AuthenticatedSession {
  sessionId: string;
  familyId: string;
  activeProfileId: string | null;
}

export interface VerifiedGoogleClaims {
  sub: string;
  email: string;
  name: string;
  email_verified?: boolean;
  aud?: string;
  iss?: string;
  exp?: number;
}

const DEFAULT_ALLOWED_ORIGINS = ['https://miorita.pages.dev'];

function isOriginAllowed(origin: string, env?: Env): boolean {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.miorita.pages.dev')) {
      return true;
    }
  } catch {
    return false;
  }
  const configured = (env?.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set([...DEFAULT_ALLOWED_ORIGINS, ...configured]).has(origin);
}

export function getCorsHeaders(request?: Request, env?: Env): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Vary': 'Origin',
  };
  const origin = request?.headers.get('Origin') || '';
  if (origin && isOriginAllowed(origin, env)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

export function jsonResponse(
  data: unknown,
  status: number = 200,
  request?: Request,
  env?: Env
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...getCorsHeaders(request, env),
    },
  });
}

export function corsPreflightResponse(request?: Request, env?: Env): Response {
  return new Response(null, {
    status: 204,
    headers: getCorsHeaders(request, env),
  });
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : '0' + hex;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePbkdf2Hex(secret: string, saltBytes: Uint8Array): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

export async function hashSecret(secret: string, explicitSaltHex?: string): Promise<string> {
  const saltBytes = explicitSaltHex
    ? hexToBytes(explicitSaltHex)
    : crypto.getRandomValues(new Uint8Array(16));
  const saltHex = bytesToHex(saltBytes);
  const hashHex = await derivePbkdf2Hex(secret, saltBytes);
  return `pbkdf2$${saltHex}$${hashHex}`;
}

export async function verifySecret(secret: string, storedHash: string): Promise<boolean> {
  if (!storedHash) return false;
  if (storedHash.startsWith('pbkdf2$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const [, saltHex, expectedHex] = parts;
    const actualHex = await derivePbkdf2Hex(secret, hexToBytes(saltHex));
    return timingSafeEqualStr(actualHex, expectedHex);
  }
  const legacyHex = await derivePbkdf2Hex(secret, new TextEncoder().encode('miorita-family-salt'));
  return timingSafeEqualStr(legacyHex, storedHash);
}

export function generateToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export async function hashToken(token: string): Promise<string> {
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(token));
  return bytesToHex(new Uint8Array(digest));
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const base64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
  const binary = atob(base64 + pad);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function decodeJwtPart<T = Record<string, unknown>>(part: string): T | null {
  try {
    const bytes = base64UrlToBytes(part);
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch {
    return null;
  }
}

let cachedJwks: { keys: JsonWebKey[]; fetchedAt: number } | null = null;
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const JWKS_TTL_MS = 60 * 60 * 1000;

async function getGoogleJwks(override?: { keys: JsonWebKey[] }): Promise<JsonWebKey[]> {
  if (override) return override.keys;
  if (cachedJwks && Date.now() - cachedJwks.fetchedAt < JWKS_TTL_MS) {
    return cachedJwks.keys;
  }
  const res = await fetch(GOOGLE_JWKS_URL);
  if (!res.ok) throw new Error(`Failed to fetch Google JWKS (${res.status})`);
  const data = (await res.json()) as { keys?: JsonWebKey[] };
  const keys = Array.isArray(data.keys) ? data.keys : [];
  cachedJwks = { keys, fetchedAt: Date.now() };
  return keys;
}

export async function verifyGoogleIdToken(
  idToken: string,
  expectedAudience?: string,
  jwksOverride?: { keys: JsonWebKey[] }
): Promise<VerifiedGoogleClaims | null> {
  try {
    const parts = String(idToken || '').split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const header = decodeJwtPart<{ alg?: string; kid?: string }>(headerB64);
    const payload = decodeJwtPart<VerifiedGoogleClaims>(payloadB64);
    if (!header || !payload || header.alg !== 'RS256') return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.sub || !payload.email) return null;
    if (payload.email_verified === false) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com') {
      return null;
    }
    if (expectedAudience && payload.aud !== expectedAudience) return null;

    const keys = await getGoogleJwks(jwksOverride);
    const jwk = header.kid
      ? keys.find((k) => (k as JsonWebKey & { kid?: string }).kid === header.kid)
      : keys[0];
    if (!jwk) return null;

    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const signatureBytes = base64UrlToBytes(sigB64);
    const isValid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      cryptoKey,
      signatureBytes as BufferSource,
      signingInput
    );
    if (!isValid) return null;

    return {
      sub: String(payload.sub),
      email: String(payload.email).toLowerCase(),
      name: String(payload.name || 'Parent'),
      email_verified: payload.email_verified,
      aud: payload.aud,
      iss: payload.iss,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

export function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(\S+)$/i);
  return match ? match[1].trim() : null;
}

export async function requireSession(
  request: Request,
  env: Env
): Promise<{ session: AuthenticatedSession; error?: undefined } | { session?: undefined; error: Response }> {
  const rawToken = extractBearerToken(request);
  if (!rawToken) {
    return {
      error: jsonResponse({ success: false, error: 'Authentication required' }, 401, request, env),
    };
  }
  const db = env.MIORITA_DB || env.CLAWEY_DB;
  if (!db) {
    return {
      error: jsonResponse({ success: false, error: 'Session store unavailable' }, 503, request, env),
    };
  }
  const tokenHash = await hashToken(rawToken);
  const row = await db
    .prepare('SELECT id, family_id, active_profile_id, expires_at FROM device_sessions WHERE token_hash = ? LIMIT 1')
    .bind(tokenHash)
    .first<{ id: string; family_id: string; active_profile_id: string | null; expires_at: number }>();

  if (!row || (typeof row.expires_at === 'number' && row.expires_at < Date.now())) {
    return {
      error: jsonResponse({ success: false, error: 'Invalid or expired session' }, 401, request, env),
    };
  }
  return {
    session: {
      sessionId: row.id,
      familyId: row.family_id,
      activeProfileId: row.active_profile_id,
    },
  };
}

export async function assertProfileOwnership(
  db: D1Database,
  familyId: string,
  profileId: string
): Promise<boolean> {
  const row = await db
    .prepare('SELECT id FROM child_profiles WHERE id = ? AND family_id = ? LIMIT 1')
    .bind(profileId, familyId)
    .first<{ id: string }>();
  return Boolean(row?.id);
}

const rateLimitBuckets = new Map<string, number[]>();

export function checkRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const existing = (rateLimitBuckets.get(bucketKey) || []).filter((ts) => ts > cutoff);
  if (existing.length >= maxRequests) {
    const oldest = existing[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateLimitBuckets.set(bucketKey, existing);
    return { allowed: false, retryAfterSec };
  }
  existing.push(now);
  rateLimitBuckets.set(bucketKey, existing);
  return { allowed: true, retryAfterSec: 0 };
}

export async function checkRateLimitDurable(
  env: Env,
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const db = env.MIORITA_DB || env.CLAWEY_DB;
  if (!db) {
    return checkRateLimit(bucketKey, maxRequests, windowMs);
  }

  const now = Date.now();
  try {
    const row = await db
      .prepare('SELECT count, window_start FROM rate_limits WHERE bucket_key = ? LIMIT 1')
      .bind(bucketKey)
      .first<{ count: number; window_start: number }>();

    if (!row || now - row.window_start >= windowMs) {
      await db
        .prepare(
          'INSERT INTO rate_limits (bucket_key, count, window_start, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(bucket_key) DO UPDATE SET count = excluded.count, window_start = excluded.window_start, updated_at = excluded.updated_at'
        )
        .bind(bucketKey, 1, now, now)
        .run();
      return { allowed: true, retryAfterSec: 0 };
    }

    if (row.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((row.window_start + windowMs - now) / 1000));
      return { allowed: false, retryAfterSec };
    }

    await db
      .prepare('UPDATE rate_limits SET count = count + 1, updated_at = ? WHERE bucket_key = ?')
      .bind(now, bucketKey)
      .run();
    return { allowed: true, retryAfterSec: 0 };
  } catch {
    return checkRateLimit(bucketKey, maxRequests, windowMs);
  }
}

export function resetRateLimitsForTests(): void {
  rateLimitBuckets.clear();
}
