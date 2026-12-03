// functions/api/sync/push.ts — Cloudflare Pages Function: Authenticated Delta Push with Optimistic Concurrency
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
      deltas?: Array<{
        domain: string;
        version: number;
        payload: Record<string, any>;
        clientUpdatedAt: number;
      }>;
    } = await request.json();

    if (body.familyId && body.familyId !== auth.session.familyId) {
      return jsonResponse({ success: false, error: 'Forbidden' }, 403, request, env);
    }

    const familyId = auth.session.familyId;
    const profileId = String(body.profileId || body.userId || auth.session.activeProfileId || '').trim();
    const app = String(body.app || 'miorita').slice(0, 32);
    const deltas = Array.isArray(body.deltas) ? body.deltas : [];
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

    const syncedDomains: string[] = [];
    const conflicts: Array<{
      domain: string;
      serverVersion: number;
      serverPayload: Record<string, any>;
      serverUpdatedAt: number;
    }> = [];

    for (const delta of deltas) {
      if (!delta?.domain || typeof delta.version !== 'number') continue;

      const existing = await db
        .prepare(`
          SELECT version, payload_json, client_updated_at
          FROM profile_sync_deltas
          WHERE family_id = ? AND profile_id = ? AND app = ? AND domain = ?
          LIMIT 1
        `)
        .bind(familyId, profileId, app, delta.domain)
        .first<{ version: number; payload_json: string; client_updated_at: number }>();

      // Optimistic concurrency guard: reject stale version overwrites
      if (existing && existing.version >= delta.version) {
        conflicts.push({
          domain: delta.domain,
          serverVersion: existing.version,
          serverPayload: JSON.parse(existing.payload_json || '{}'),
          serverUpdatedAt: existing.client_updated_at,
        });
        continue;
      }

      const payloadJson = JSON.stringify(delta.payload ?? {});
      if (existing) {
        await db
          .prepare(`
            UPDATE profile_sync_deltas
            SET version = ?, payload_json = ?, client_updated_at = ?, server_updated_at = ?
            WHERE family_id = ? AND profile_id = ? AND app = ? AND domain = ?
          `)
          .bind(delta.version, payloadJson, delta.clientUpdatedAt || now, now, familyId, profileId, app, delta.domain)
          .run();
      } else {
        await db
          .prepare(`
            INSERT INTO profile_sync_deltas (id, family_id, profile_id, app, domain, version, payload_json, client_updated_at, server_updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `)
          .bind(
            crypto.randomUUID(),
            familyId,
            profileId,
            app,
            delta.domain,
            delta.version,
            payloadJson,
            delta.clientUpdatedAt || now,
            now
          )
          .run();
      }

      syncedDomains.push(delta.domain);
    }

    const hasConflicts = conflicts.length > 0;
    return jsonResponse(
      {
        success: !hasConflicts,
        syncedDomains,
        conflicts,
        serverTimestamp: now,
      },
      hasConflicts ? 409 : 200,
      request,
      env
    );
  } catch (err: any) {
    return jsonResponse({ success: false, error: err?.message || 'Sync push failed' }, 500, request, env);
  }
}

export async function onRequestOptions(context: { request: Request; env: Env }): Promise<Response> {
  return corsPreflightResponse(context.request, context.env);
}
