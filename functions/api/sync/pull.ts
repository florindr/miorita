// functions/api/sync/pull.ts — Authenticated Delta Pull via @atelier/kids-learning-core/edge
import { handleD1SyncPull } from '@atelier/kids-learning-core/edge';
import {
  Env,
  assertProfileOwnership,
  corsPreflightResponse,
  jsonResponse,
  requireSession,
} from '../_db';

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;
  const auth = await requireSession(request, env);
  if (auth.error) return auth.error;

  try {
    const body: {
      familyId?: string;
      profileId?: string;
      userId?: string;
      app?: string;
      domainVersions?: Record<string, number>;
    } = await request.json();

    if (body.familyId && body.familyId !== auth.session.familyId) {
      return jsonResponse({ success: false, error: 'Forbidden' }, 403, request, env);
    }

    const familyId = auth.session.familyId;
    const profileId = String(body.profileId || body.userId || auth.session.activeProfileId || '').trim();
    const app = String(body.app || 'miorita').slice(0, 32);
    const domainVersions = body.domainVersions || {};

    if (!profileId) {
      return jsonResponse({ success: false, error: 'profileId is required' }, 400, request, env);
    }

    const db = env.MIORITA_DB || env.CLAWEY_DB;
    if (!db) {
      return jsonResponse({ success: false, error: 'Database unavailable' }, 503, request, env);
    }

    const ownsProfile = await assertProfileOwnership(db, familyId, profileId);
    if (!ownsProfile) {
      return jsonResponse({ success: false, error: 'Forbidden profile access' }, 403, request, env);
    }

    const result = await handleD1SyncPull(db, { familyId, profileId, app, domainVersions });
    return jsonResponse(
      { success: true, deltas: result.deltas, serverTimestamp: result.serverTimestamp },
      200,
      request,
      env
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Sync pull failed';
    return jsonResponse({ success: false, error: message }, 500, request, env);
  }
}

export async function onRequestOptions(context: { request: Request; env: Env }): Promise<Response> {
  return corsPreflightResponse(context.request, context.env);
}
