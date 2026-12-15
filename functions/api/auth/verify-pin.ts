// functions/api/auth/verify-pin.ts — Cloudflare Pages Function: Authenticated & Rate-Limited Parent PIN Verification
import {
  Env,
  checkRateLimitDurable,
  corsPreflightResponse,
  hashSecret,
  jsonResponse,
  requireSession,
  verifySecret,
} from '../_db';

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;
  const auth = await requireSession(request, env);
  if (auth.error) return auth.error;

  try {
    const body: {
      familyId?: string;
      pin?: string;
      newPin?: string;
    } = await request.json();

    if (body.familyId && body.familyId !== auth.session.familyId) {
      return jsonResponse({ success: false, error: 'Forbidden' }, 403, request, env);
    }

    const familyId = auth.session.familyId;
    const pin = String(body.pin || '').trim();
    const nextPin = body.newPin ? String(body.newPin).trim() : '';
    if (!pin && !nextPin) {
      return jsonResponse({ success: false, error: 'pin is required' }, 400, request, env);
    }

    const rl = await checkRateLimitDurable(env, `pin:${familyId}`, 5, 15 * 60 * 1000);
    if (!rl.allowed) {
      return jsonResponse(
        { success: false, error: 'Prea multe încercări. Încearcă din nou mai târziu.', retryAfterSec: rl.retryAfterSec },
        429,
        request,
        env
      );
    }

    const db = env.MIORITA_DB || env.CLAWEY_DB;
    if (!db) {
      return jsonResponse({ success: false, error: 'Database unavailable' }, 503, request, env);
    }

    const family = await db
      .prepare('SELECT parent_pin_hash FROM families WHERE id = ? LIMIT 1')
      .bind(familyId)
      .first<{ parent_pin_hash: string }>();

    if (!family) {
      return jsonResponse({ success: false, error: 'Family not found' }, 404, request, env);
    }

    const isUnset = family.parent_pin_hash.startsWith('unset$');
    if (isUnset) {
      if (!nextPin) {
        return jsonResponse(
          { success: false, error: 'Setează mai întâi un PIN parental propriu.' },
          400,
          request,
          env
        );
      }
      if (nextPin.length < 4 || nextPin.length > 12) {
        return jsonResponse({ success: false, error: 'Noul PIN trebuie să aibă 4-12 caractere.' }, 400, request, env);
      }
      const newHash = await hashSecret(nextPin);
      await db
        .prepare('UPDATE families SET parent_pin_hash = ?, updated_at = ? WHERE id = ?')
        .bind(newHash, Date.now(), familyId)
        .run();
      return jsonResponse({ success: true, verified: true, pinInitialized: true }, 200, request, env);
    }

    if (!pin) {
      return jsonResponse({ success: false, error: 'pin is required' }, 400, request, env);
    }

    const isValid = await verifySecret(pin, family.parent_pin_hash);
    if (!isValid) {
      return jsonResponse({ success: false, error: 'PIN incorect.' }, 401, request, env);
    }

    if (nextPin) {
      if (nextPin.length < 4 || nextPin.length > 12) {
        return jsonResponse({ success: false, error: 'Noul PIN trebuie să aibă 4-12 caractere.' }, 400, request, env);
      }
      const newHash = await hashSecret(nextPin);
      await db
        .prepare('UPDATE families SET parent_pin_hash = ?, updated_at = ? WHERE id = ?')
        .bind(newHash, Date.now(), familyId)
        .run();
    } else if (!family.parent_pin_hash.startsWith('pbkdf2$')) {
      // Transparently upgrade legacy unsalted hash to salted PBKDF2
      const upgradedHash = await hashSecret(pin);
      await db
        .prepare('UPDATE families SET parent_pin_hash = ?, updated_at = ? WHERE id = ?')
        .bind(upgradedHash, Date.now(), familyId)
        .run();
    }

    return jsonResponse({ success: true, verified: true }, 200, request, env);
  } catch (err: any) {
    return jsonResponse({ success: false, error: err?.message || 'Verification failed' }, 500, request, env);
  }
}

export async function onRequestOptions(context: { request: Request; env: Env }): Promise<Response> {
  return corsPreflightResponse(context.request, context.env);
}
