// src/edge.ts — Shared Cloudflare Pages / Worker Edge Security, Auth & Multi-Tenant D1 Sync

export interface D1ResultLike<T = Record<string, unknown>> {
  results?: T[];
  success?: boolean;
  meta?: Record<string, unknown>;
}

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1ResultLike<T>>;
  run(): Promise<D1ResultLike>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  exec?(query: string): Promise<unknown>;
}

export interface SharedEdgeEnv {
  CLAWEY_DB?: D1DatabaseLike;
  MIORITA_DB?: D1DatabaseLike;
  GOOGLE_CLIENT_ID?: string;
  JWT_SECRET?: string;
  GEMINI_API_KEY?: string;
  GOOGLE_API_KEY?: string;
  ALLOWED_ORIGINS?: string;
  ALLOW_DEMO_AUTH?: string;
}

export function resolveEdgeDb(env?: SharedEdgeEnv): D1DatabaseLike | undefined {
  return env?.MIORITA_DB || env?.CLAWEY_DB;
}

export function isAllowedOrigin(
  origin: string,
  env?: SharedEdgeEnv,
  defaultAllowedSuffixes: readonly string[] = ['.clawey.pages.dev', '.miorita.pages.dev'],
  defaultAllowedExact: readonly string[] = ['https://clawey.pages.dev', 'https://miorita.pages.dev']
): boolean {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    if (parsed.protocol === 'https:') {
      for (const suffix of defaultAllowedSuffixes) {
        if (parsed.hostname.endsWith(suffix)) return true;
      }
    }
  } catch {
    return false;
  }
  const configured = (env?.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set([...defaultAllowedExact, ...configured]).has(origin);
}

export function corsHeaders(
  request?: Request,
  env?: SharedEdgeEnv,
  defaultAllowedExact?: readonly string[]
): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    Vary: 'Origin',
  };
  const origin = request?.headers.get('Origin') || '';
  if (origin && isAllowedOrigin(origin, env, undefined, defaultAllowedExact)) {
    headers['Access-Control-Allow-Origin'] = origin;
  } else if (!origin && env?.ALLOWED_ORIGINS) {
    const first = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)[0];
    if (first) headers['Access-Control-Allow-Origin'] = first;
  }
  return headers;
}

export function jsonResponse(
  data: unknown,
  status: number = 200,
  request?: Request,
  env?: SharedEdgeEnv
): Response {
  if (status === 204 || status === 304) {
    return new Response(null, { status, headers: corsHeaders(request, env) });
  }
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders(request, env),
    },
  });
}

export function corsPreflightResponse(request?: Request, env?: SharedEdgeEnv): Response {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(request, env),
  });
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function hexToBytes(hex: string): Uint8Array {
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

async function derivePbkdf2BytesHex(
  secret: string,
  saltBytes: Uint8Array,
  iterations: number = 100000
): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}

export async function hashSecret(secret: string, explicitSaltHex?: string): Promise<string> {
  const saltBytes = explicitSaltHex
    ? hexToBytes(explicitSaltHex)
    : crypto.getRandomValues(new Uint8Array(16));
  const saltHex = bytesToHex(saltBytes);
  const hashHex = await derivePbkdf2BytesHex(secret, saltBytes, 100000);
  return `pbkdf2$${saltHex}$${hashHex}`;
}

export async function verifySecret(
  secret: string,
  storedHash: string,
  legacySalts: readonly string[] = ['miorita-family-salt', 'clawey-11plus-salt']
): Promise<boolean> {
  if (!storedHash) return false;
  if (storedHash.startsWith('pbkdf2$')) {
    const parts = storedHash.split('$');
    if (parts.length === 3) {
      const saltHex = parts[1];
      const expectedHex = parts[2];
      if (!saltHex || !expectedHex) return false;
      const actualHex = await derivePbkdf2BytesHex(secret, hexToBytes(saltHex), 100000);
      return timingSafeEqualStr(actualHex, expectedHex);
    }
    if (parts.length === 4) {
      const iterations = Number(parts[1]) || 100000;
      const saltHex = parts[2];
      const expectedHex = parts[3];
      if (!saltHex || !expectedHex) return false;
      const byHexBytes = await derivePbkdf2BytesHex(secret, hexToBytes(saltHex), iterations);
      if (timingSafeEqualStr(byHexBytes, expectedHex)) return true;
      const byUtf8 = await derivePbkdf2BytesHex(secret, new TextEncoder().encode(saltHex), iterations);
      return timingSafeEqualStr(byUtf8, expectedHex);
    }
    return false;
  }
  const enc = new TextEncoder();
  for (const legacySalt of legacySalts) {
    const legacyHex = await derivePbkdf2BytesHex(secret, enc.encode(legacySalt), 100000);
    if (timingSafeEqualStr(legacyHex, storedHash)) return true;
  }
  return false;
}

export function generateToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return bytesToHex(new Uint8Array(digest));
}

interface GoogleJwk extends JsonWebKey {
  kid?: string;
}

let cachedJwks: { keys: GoogleJwk[]; expiresAt: number } | null = null;
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

function base64UrlToBytes(b64url: string): Uint8Array {
  const base64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
  const bin = atob(base64 + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function decodeJwtPart<T = Record<string, unknown>>(part: string): T | null {
  try {
    return JSON.parse(new TextDecoder().decode(base64UrlToBytes(part))) as T;
  } catch {
    return null;
  }
}

export interface VerifiedGoogleClaims {
  sub: string;
  email: string;
  name: string;
  given_name?: string;
  email_verified?: boolean;
  aud?: string;
  iss?: string;
  exp?: number;
}

export async function verifyGoogleIdToken(
  idToken: string,
  expectedAudience?: string,
  jwksOverrideOrFetcher?: { keys: JsonWebKey[] } | typeof fetch
): Promise<VerifiedGoogleClaims | null> {
  try {
    const parts = String(idToken || '').split('.');
    if (parts.length !== 3) return null;
    const headerB64 = parts[0]!;
    const payloadB64 = parts[1]!;
    const sigB64 = parts[2]!;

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

    let keys: GoogleJwk[];
    if (jwksOverrideOrFetcher && typeof jwksOverrideOrFetcher === 'object' && 'keys' in jwksOverrideOrFetcher) {
      keys = jwksOverrideOrFetcher.keys as GoogleJwk[];
    } else {
      const fetcher = typeof jwksOverrideOrFetcher === 'function' ? jwksOverrideOrFetcher : fetch;
      if (!cachedJwks || cachedJwks.expiresAt <= Date.now()) {
        const res = await fetcher(GOOGLE_JWKS_URL);
        if (!res.ok) return null;
        const data = (await res.json()) as { keys?: GoogleJwk[] };
        cachedJwks = {
          keys: Array.isArray(data.keys) ? data.keys : [],
          expiresAt: Date.now() + 3600_000,
        };
      }
      keys = cachedJwks.keys;
    }

    const jwk = header.kid ? keys.find((k) => k.kid === header.kid) : keys[0];
    if (!jwk) return null;

    const pubKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const sigBytes = base64UrlToBytes(sigB64);
    const isValid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      pubKey,
      sigBytes as BufferSource,
      signingInput as BufferSource
    );
    if (!isValid) return null;

    return {
      sub: String(payload.sub),
      email: String(payload.email).toLowerCase(),
      name: String(payload.name || 'Parent'),
      given_name: payload.given_name,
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
  return match?.[1] ? match[1].trim() : null;
}

export interface AuthenticatedSession {
  sessionId: string;
  familyId: string;
  activeProfileId: string | null;
}

export async function authenticateBearerSession(
  request: Request,
  db: D1DatabaseLike
): Promise<AuthenticatedSession | null> {
  const rawToken = extractBearerToken(request);
  if (!rawToken) return null;

  const tokenHash = await hashToken(rawToken);
  const row = await db
    .prepare(
      'SELECT id, family_id, active_profile_id, expires_at FROM device_sessions WHERE token_hash = ? LIMIT 1'
    )
    .bind(tokenHash)
    .first<{ id: string; family_id: string; active_profile_id: string | null; expires_at: number }>();

  if (!row || (typeof row.expires_at === 'number' && row.expires_at < Date.now())) {
    return null;
  }
  return {
    sessionId: row.id,
    familyId: row.family_id,
    activeProfileId: row.active_profile_id,
  };
}

export async function requireEdgeSession(
  request: Request,
  env: SharedEdgeEnv
): Promise<
  | { session: AuthenticatedSession; error?: undefined }
  | { session?: undefined; error: Response }
> {
  const rawToken = extractBearerToken(request);
  if (!rawToken) {
    return {
      error: jsonResponse({ success: false, error: 'Authentication required' }, 401, request, env),
    };
  }
  const db = resolveEdgeDb(env);
  if (!db) {
    return {
      error: jsonResponse({ success: false, error: 'Session store unavailable' }, 503, request, env),
    };
  }
  const session = await authenticateBearerSession(request, db);
  if (!session) {
    return {
      error: jsonResponse({ success: false, error: 'Invalid or expired session' }, 401, request, env),
    };
  }
  return { session };
}

export async function assertProfileOwnership(
  db: D1DatabaseLike,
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

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number,
  now: number = Date.now()
): RateLimitResult {
  const cutoff = now - windowMs;
  const existing = (rateLimitBuckets.get(bucketKey) || []).filter((ts) => ts > cutoff);
  if (existing.length >= maxRequests) {
    const oldest = existing[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateLimitBuckets.set(bucketKey, existing);
    return { allowed: false, retryAfterSec, retryAfterSeconds: retryAfterSec };
  }
  existing.push(now);
  rateLimitBuckets.set(bucketKey, existing);
  return { allowed: true, retryAfterSec: 0, retryAfterSeconds: 0 };
}

export async function checkRateLimitDurable(
  envOrDb: SharedEdgeEnv | D1DatabaseLike | undefined,
  bucketKey: string,
  maxRequests: number,
  windowMs: number,
  now: number = Date.now()
): Promise<RateLimitResult> {
  const db =
    envOrDb && 'prepare' in envOrDb
      ? (envOrDb as D1DatabaseLike)
      : resolveEdgeDb(envOrDb as SharedEdgeEnv | undefined);
  if (!db) {
    return checkRateLimit(bucketKey, maxRequests, windowMs, now);
  }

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
      return { allowed: true, retryAfterSec: 0, retryAfterSeconds: 0 };
    }

    if (row.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((row.window_start + windowMs - now) / 1000));
      return { allowed: false, retryAfterSec, retryAfterSeconds: retryAfterSec };
    }

    await db
      .prepare('UPDATE rate_limits SET count = count + 1, updated_at = ? WHERE bucket_key = ?')
      .bind(now, bucketKey)
      .run();
    return { allowed: true, retryAfterSec: 0, retryAfterSeconds: 0 };
  } catch {
    return checkRateLimit(bucketKey, maxRequests, windowMs, now);
  }
}

export function resetRateLimitsForTests(): void {
  rateLimitBuckets.clear();
}

export interface SyncDeltaInput {
  domain: string;
  baseVersion?: number;
  version: number;
  payload: Record<string, unknown>;
  clientUpdatedAt?: number;
}

export interface SyncConflictRecord {
  domain: string;
  serverVersion: number;
  serverPayload: Record<string, unknown>;
  serverUpdatedAt: number;
}

export async function handleD1SyncPush(
  db: D1DatabaseLike,
  params: {
    familyId: string;
    profileId: string;
    app: 'clawey' | 'miorita' | string;
    deltas: SyncDeltaInput[];
    now?: number;
  }
): Promise<{
  syncedDomains: Array<{ domain: string; version: number }>;
  conflicts: SyncConflictRecord[];
  serverTimestamp: number;
}> {
  const now = params.now ?? Date.now();
  const syncedDomains: Array<{ domain: string; version: number }> = [];
  const conflicts: SyncConflictRecord[] = [];

  for (const delta of params.deltas) {
    if (!delta?.domain || typeof delta.version !== 'number') continue;

    const existing = await db
      .prepare(
        `SELECT version, payload_json, client_updated_at, server_updated_at
         FROM profile_sync_deltas
         WHERE family_id = ? AND profile_id = ? AND app = ? AND domain = ?
         LIMIT 1`
      )
      .bind(params.familyId, params.profileId, params.app, delta.domain)
      .first<{
        version: number;
        payload_json: string;
        client_updated_at?: number;
        server_updated_at?: number;
      }>();

    const baseVer = delta.baseVersion ?? delta.version - 1;
    if (existing && (existing.version >= delta.version || baseVer < existing.version)) {
      conflicts.push({
        domain: delta.domain,
        serverVersion: existing.version,
        serverPayload: JSON.parse(existing.payload_json || '{}') as Record<string, unknown>,
        serverUpdatedAt: existing.server_updated_at ?? existing.client_updated_at ?? now,
      });
      continue;
    }

    const nextVersion = existing ? Math.max(existing.version + 1, delta.version) : Math.max(1, delta.version || 1);
    const payloadJson = JSON.stringify(delta.payload ?? {});

    if (existing) {
      await db
        .prepare(
          `UPDATE profile_sync_deltas
           SET version = ?, payload_json = ?, client_updated_at = ?, server_updated_at = ?
           WHERE family_id = ? AND profile_id = ? AND app = ? AND domain = ?`
        )
        .bind(
          nextVersion,
          payloadJson,
          delta.clientUpdatedAt || now,
          now,
          params.familyId,
          params.profileId,
          params.app,
          delta.domain
        )
        .run();
    } else {
      await db
        .prepare(
          `INSERT INTO profile_sync_deltas
             (id, family_id, profile_id, app, domain, version, payload_json, client_updated_at, server_updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          crypto.randomUUID(),
          params.familyId,
          params.profileId,
          params.app,
          delta.domain,
          nextVersion,
          payloadJson,
          delta.clientUpdatedAt || now,
          now
        )
        .run();
    }

    syncedDomains.push({ domain: delta.domain, version: nextVersion });
  }

  return { syncedDomains, conflicts, serverTimestamp: now };
}

export async function handleD1SyncPull(
  db: D1DatabaseLike,
  params: {
    familyId: string;
    profileId: string;
    app: 'clawey' | 'miorita' | string;
    domainVersions: Record<string, number>;
    now?: number;
  }
): Promise<{
  deltas: Array<{
    domain: string;
    version: number;
    payload: Record<string, unknown>;
    clientUpdatedAt: number;
  }>;
  serverTimestamp: number;
}> {
  const now = params.now ?? Date.now();
  const { results } = await db
    .prepare(
      `SELECT domain, version, payload_json, client_updated_at
       FROM profile_sync_deltas
       WHERE family_id = ? AND profile_id = ? AND app = ?`
    )
    .bind(params.familyId, params.profileId, params.app)
    .all<{ domain: string; version: number; payload_json: string; client_updated_at: number }>();

  const deltas: Array<{
    domain: string;
    version: number;
    payload: Record<string, unknown>;
    clientUpdatedAt: number;
  }> = [];

  for (const row of results || []) {
    const known = Number(params.domainVersions[row.domain] || 0);
    if (row.version > known) {
      deltas.push({
        domain: row.domain,
        version: row.version,
        payload: JSON.parse(row.payload_json || '{}') as Record<string, unknown>,
        clientUpdatedAt: row.client_updated_at,
      });
    }
  }
  return { deltas, serverTimestamp: now };
}
