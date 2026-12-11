// functions/api/_db.ts — Cloudflare Pages Functions D1 Helper delegated to @atelier/kids-learning-core/edge
import {
  corsHeaders,
  corsPreflightResponse,
  jsonResponse,
  timingSafeEqualStr,
  hashSecret,
  verifySecret,
  generateToken,
  hashToken,
  verifyGoogleIdToken,
  extractBearerToken,
  requireEdgeSession,
  assertProfileOwnership,
  checkRateLimit,
  checkRateLimitDurable,
  resetRateLimitsForTests,
  type D1ResultLike,
  type D1PreparedStatementLike,
  type D1DatabaseLike,
  type SharedEdgeEnv,
  type AuthenticatedSession,
  type VerifiedGoogleClaims,
} from '@atelier/kids-learning-core/edge';

export type D1Result<T = Record<string, unknown>> = D1ResultLike<T>;
export type D1PreparedStatement = D1PreparedStatementLike;
export type D1Database = D1DatabaseLike;
export type Env = SharedEdgeEnv;
export type { AuthenticatedSession, VerifiedGoogleClaims };

export function getCorsHeaders(request?: Request, env?: Env): Record<string, string> {
  return corsHeaders(request, env);
}

export {
  jsonResponse,
  corsPreflightResponse,
  timingSafeEqualStr,
  hashSecret,
  verifySecret,
  generateToken,
  hashToken,
  verifyGoogleIdToken,
  extractBearerToken,
  assertProfileOwnership,
  checkRateLimit,
  checkRateLimitDurable,
  resetRateLimitsForTests,
};

export const requireSession = requireEdgeSession;
