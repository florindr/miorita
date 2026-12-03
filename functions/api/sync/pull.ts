// functions/api/sync/pull.ts — Cloudflare Pages Function: Authenticated Delta Pull from D1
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
    const now = Date.now();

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

    const { results } = await db
      .prepare(`
        SELECT domain, version, payload_json, client_updated_at
        FROM profile_sync_deltas
        WHERE family_id = ? AND profile_id = ? AND app = ?
      `)
      .bind(familyId, profileId, app)
      .all<any>();

    const deltas: Array<{
      domain: string;
      version: number;
      payload: Record<string, any>;
      clientUpdatedAt: number;
    }> = [];

    for (const row of results || []) {
      const clientVer = Number(domainVersions[row.domain] || 0);
      if (row.version > clientVer) {
        deltas.push({
          domain: row.domain,
          version: row.version,
          payload: JSON.parse(row.payload_json || '{}'),
          clientUpdatedAt: row.client_updated_at,
        });
      }
    }

    return jsonResponse({ success: true, deltas, serverTimestamp: now }, 200, request, env);
  } catch (err: any) {
    return jsonResponse({ success: false, error: err?.message || 'Sync pull failed' }, 500, request, env);
  }
}

export async function onRequestOptions(context: { request: Request; env: Env }): Promise<Response> {
  return corsPreflightResponse(context.request, context.env);
}
