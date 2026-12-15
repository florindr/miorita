// functions/api/auth/google.ts — Cloudflare Pages Function: Google Parent Auth & Family Provisioning
import {
  Env,
  corsPreflightResponse,
  generateToken,
  hashToken,
  jsonResponse,
  verifyGoogleIdToken,
} from '../_db';

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;

  try {
    const body: {
      credential?: string;
      demoUser?: { email: string; name: string };
      deviceName?: string;
    } = await request.json();

    let email = '';
    let name = '';
    let googleSub = '';

    if (body.credential) {
      const verified = await verifyGoogleIdToken(body.credential, env.GOOGLE_CLIENT_ID);
      if (!verified) {
        return jsonResponse({ success: false, error: 'Invalid Google credential token' }, 401, request, env);
      }
      email = verified.email;
      name = verified.name || 'Parent';
      googleSub = verified.sub;
    } else if (body.demoUser) {
      if (env.ALLOW_DEMO_AUTH !== 'true') {
        return jsonResponse({ success: false, error: 'Demo authentication is disabled' }, 403, request, env);
      }
      const demoEmail = String(body.demoUser.email || '').trim().toLowerCase();
      if (!demoEmail || !demoEmail.includes('@')) {
        return jsonResponse({ success: false, error: 'Valid demo email required' }, 400, request, env);
      }
      email = demoEmail;
      name = String(body.demoUser.name || 'Demo Parent').trim().slice(0, 60);
      googleSub = 'demo-' + email;
    } else {
      return jsonResponse({ success: false, error: 'Missing credential' }, 400, request, env);
    }

    const deviceName = String(body.deviceName || 'Web Client').slice(0, 80);
    const db = env.MIORITA_DB || env.CLAWEY_DB;

    if (!db) {
      const syntheticToken = generateToken();
      const familyId = 'fam_' + googleSub.slice(0, 12);
      const defaultProfile = {
        id: 'prof_tudor',
        familyId,
        name: 'Tudor',
        age: 8,
        avatar: 'lamb',
        dominantLanguage: 'en-GB',
      };
      return jsonResponse(
        {
          success: true,
          token: syntheticToken,
          family: { id: familyId, email, name, hasPin: true },
          profiles: [defaultProfile],
          activeProfile: defaultProfile,
        },
        200,
        request,
        env
      );
    }

    const now = Date.now();

    // Strictly look up by verified google_sub ONLY (never OR parent_email)
    let family = await db
      .prepare('SELECT * FROM families WHERE google_sub = ? LIMIT 1')
      .bind(googleSub)
      .first<any>();

    let familyId: string = family?.id;

    let hasPin = Boolean(family && family.parent_pin_hash && !String(family.parent_pin_hash).startsWith('unset$'));
    if (!family) {
      familyId = 'fam_' + crypto.randomUUID().slice(0, 12);
      const unsetPinSentinel = 'unset$' + generateToken();
      await db
        .prepare(`
          INSERT INTO families (id, google_sub, parent_email, parent_name, parent_pin_hash, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `)
        .bind(familyId, googleSub, email, name, unsetPinSentinel, now, now)
        .run();
      hasPin = false;
    }

    const profilesResult = await db
      .prepare('SELECT * FROM child_profiles WHERE family_id = ? ORDER BY created_at ASC')
      .bind(familyId)
      .all<any>();

    let profiles = profilesResult.results || [];
    if (profiles.length === 0) {
      const childId = 'prof_' + crypto.randomUUID().slice(0, 8);
      await db
        .prepare(`
          INSERT INTO child_profiles (id, family_id, name, age, avatar, dominant_language, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .bind(childId, familyId, 'Tudor', 8, 'lamb', 'en-GB', now, now)
        .run();

      profiles = [{
        id: childId,
        family_id: familyId,
        name: 'Tudor',
        age: 8,
        avatar: 'lamb',
        dominant_language: 'en-GB',
        created_at: now,
        updated_at: now,
      }];
    }

    const activeProfile = profiles[0];
    const rawToken = generateToken();
    const tokenHash = await hashToken(rawToken);
    const expiresAt = now + 90 * 24 * 60 * 60 * 1000;

    await db
      .prepare(`
        INSERT INTO device_sessions (id, family_id, active_profile_id, token_hash, device_name, created_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .bind(crypto.randomUUID(), familyId, activeProfile.id, tokenHash, deviceName, now, expiresAt)
      .run();

    return jsonResponse(
      {
        success: true,
        token: rawToken,
        family: { id: familyId, email, name, hasPin },
        profiles: profiles.map((p) => ({
          id: p.id,
          familyId: p.family_id,
          name: p.name,
          age: p.age,
          avatar: p.avatar,
          dominantLanguage: p.dominant_language,
        })),
        activeProfile: {
          id: activeProfile.id,
          familyId: activeProfile.family_id,
          name: activeProfile.name,
          age: activeProfile.age,
          avatar: activeProfile.avatar,
          dominantLanguage: activeProfile.dominant_language,
        },
      },
      200,
      request,
      env
    );
  } catch (err: any) {
    return jsonResponse(
      { success: false, error: err?.message || 'Google authentication failed' },
      500,
      request,
      env
    );
  }
}

export async function onRequestOptions(context: { request: Request; env: Env }): Promise<Response> {
  return corsPreflightResponse(context.request, context.env);
}
