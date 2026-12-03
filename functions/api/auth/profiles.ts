// functions/api/auth/profiles.ts — Cloudflare Pages Function: Authenticated Child Profiles CRUD
import { Env, corsPreflightResponse, jsonResponse, requireSession } from '../_db';

const ALLOWED_AVATARS = new Set(['lamb', 'rooster', 'wolf', 'bear', 'owl']);

export async function onRequestGet(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;
  const auth = await requireSession(request, env);
  if (auth.error) return auth.error;

  const url = new URL(request.url);
  const requestedFamilyId = url.searchParams.get('familyId');
  if (requestedFamilyId && requestedFamilyId !== auth.session.familyId) {
    return jsonResponse({ success: false, error: 'Forbidden' }, 403, request, env);
  }

  const db = env.MIORITA_DB || env.CLAWEY_DB;
  if (!db) {
    return jsonResponse({ success: false, error: 'Database unavailable' }, 503, request, env);
  }

  try {
    const result = await db
      .prepare('SELECT * FROM child_profiles WHERE family_id = ? ORDER BY created_at ASC')
      .bind(auth.session.familyId)
      .all<any>();

    return jsonResponse(
      {
        success: true,
        profiles: (result.results || []).map((p) => ({
          id: p.id,
          familyId: p.family_id,
          name: p.name,
          age: p.age,
          avatar: p.avatar,
          dominantLanguage: p.dominant_language,
        })),
      },
      200,
      request,
      env
    );
  } catch (err: any) {
    return jsonResponse({ success: false, error: err?.message || 'Failed to list profiles' }, 500, request, env);
  }
}

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;
  const auth = await requireSession(request, env);
  if (auth.error) return auth.error;

  try {
    const body: {
      familyId?: string;
      name?: string;
      age?: number;
      avatar?: string;
      dominantLanguage?: string;
    } = await request.json();

    if (body.familyId && body.familyId !== auth.session.familyId) {
      return jsonResponse({ success: false, error: 'Forbidden' }, 403, request, env);
    }

    const familyId = auth.session.familyId;
    const name = String(body.name || '').trim().slice(0, 40);
    const parsedAge = Number(body.age);
    const age = Number.isFinite(parsedAge) ? Math.min(17, Math.max(3, Math.round(parsedAge))) : 8;
    const avatar = ALLOWED_AVATARS.has(String(body.avatar || '')) ? String(body.avatar) : 'lamb';
    const dominantLanguage = String(body.dominantLanguage || 'en-GB').slice(0, 16);

    if (!name) {
      return jsonResponse({ success: false, error: 'name is required' }, 400, request, env);
    }

    const db = env.MIORITA_DB || env.CLAWEY_DB;
    if (!db) {
      return jsonResponse({ success: false, error: 'Database unavailable' }, 503, request, env);
    }

    const profileId = 'prof_' + crypto.randomUUID().slice(0, 8);
    const now = Date.now();

    await db
      .prepare(`
        INSERT INTO child_profiles (id, family_id, name, age, avatar, dominant_language, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .bind(profileId, familyId, name, age, avatar, dominantLanguage, now, now)
      .run();

    return jsonResponse(
      {
        success: true,
        profile: { id: profileId, familyId, name, age, avatar, dominantLanguage },
      },
      200,
      request,
      env
    );
  } catch (err: any) {
    return jsonResponse({ success: false, error: err?.message || 'Failed to create child profile' }, 500, request, env);
  }
}

export async function onRequestDelete(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;
  const auth = await requireSession(request, env);
  if (auth.error) return auth.error;

  const url = new URL(request.url);
  const profileId = url.searchParams.get('profileId');
  const requestedFamilyId = url.searchParams.get('familyId');

  if (requestedFamilyId && requestedFamilyId !== auth.session.familyId) {
    return jsonResponse({ success: false, error: 'Forbidden' }, 403, request, env);
  }
  if (!profileId) {
    return jsonResponse({ success: false, error: 'profileId required' }, 400, request, env);
  }

  const db = env.MIORITA_DB || env.CLAWEY_DB;
  if (!db) {
    return jsonResponse({ success: false, error: 'Database unavailable' }, 503, request, env);
  }

  try {
    await db
      .prepare('DELETE FROM child_profiles WHERE id = ? AND family_id = ?')
      .bind(profileId, auth.session.familyId)
      .run();

    return jsonResponse({ success: true, deleted: profileId }, 200, request, env);
  } catch (err: any) {
    return jsonResponse({ success: false, error: err?.message || 'Failed to delete profile' }, 500, request, env);
  }
}

export async function onRequestOptions(context: { request: Request; env: Env }): Promise<Response> {
  return corsPreflightResponse(context.request, context.env);
}
