import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  hashSecret,
  verifySecret,
  verifyGoogleIdToken,
  corsPreflightResponse,
  getCorsHeaders,
  hashToken,
  resetRateLimitsForTests,
  type D1Database,
  type Env,
} from '../functions/api/_db';
import { onRequestPost as googleAuthPost, onRequestOptions as googleAuthOptions } from '../functions/api/auth/google';
import { onRequestGet as profilesGet, onRequestPost as profilesPost } from '../functions/api/auth/profiles';
import { onRequestPost as verifyPinPost } from '../functions/api/auth/verify-pin';
import { onRequestPost as syncPullPost } from '../functions/api/sync/pull';
import { onRequestPost as syncPushPost } from '../functions/api/sync/push';
import { onRequestPost as tutorChatPost } from '../functions/api/tutor/chat';

function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function createSignedJwt(
  payload: Record<string, any>,
  privateKey: CryptoKey,
  kid = 'test-kid-1'
): Promise<string> {
  const header = { alg: 'RS256', typ: 'JWT', kid };
  const encHeader = toBase64Url(new TextEncoder().encode(JSON.stringify(header)));
  const encPayload = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signingInput = `${encHeader}.${encPayload}`;
  const sig = new Uint8Array(
    await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(signingInput))
  );
  return `${signingInput}.${toBase64Url(sig)}`;
}

interface MockState {
  families: Array<Record<string, any>>;
  profiles: Array<Record<string, any>>;
  sessions: Array<Record<string, any>>;
  syncDomains: Array<Record<string, any>>;
  rateLimits: Map<string, { count: number; window_start: number; updated_at: number }>;
  queries: string[];
}

function createMockD1(state: MockState): D1Database {
  return {
    prepare(sql: string) {
      let params: unknown[] = [];
      const stmt = {
        bind(...args: unknown[]) {
          params = args;
          return stmt;
        },
        async first<T = Record<string, unknown>>(): Promise<T | null> {
          state.queries.push(sql);
          const s = sql.replace(/\s+/g, ' ').trim();
          if (s.includes('FROM device_sessions')) {
            const [tokenHash] = params as [string];
            const row = state.sessions.find((x) => x.token_hash === tokenHash);
            return (row as T) || null;
          }
          if (s.includes('FROM child_profiles WHERE id = ? AND family_id = ?')) {
            const [id, fid] = params as [string, string];
            return ((state.profiles.find((p) => p.id === id && p.family_id === fid) as T) || null);
          }
          if (s.includes('FROM families WHERE google_sub = ?')) {
            const [sub] = params as [string];
            return ((state.families.find((f) => f.google_sub === sub) as T) || null);
          }
          if (s.includes('FROM families WHERE id = ?')) {
            const [id] = params as [string];
            return ((state.families.find((f) => f.id === id) as T) || null);
          }
          if (s.includes('FROM profile_sync_deltas WHERE family_id = ? AND profile_id = ? AND app = ? AND domain = ?')) {
            const [fid, pid, app, dom] = params as [string, string, string, string];
            return (
              (state.syncDomains.find(
                (d) => d.family_id === fid && d.profile_id === pid && d.app === app && d.domain === dom
              ) as T) || null
            );
          }
          if (s.includes('FROM rate_limits WHERE bucket_key = ?')) {
            const [key] = params as [string];
            return ((state.rateLimits.get(key) as unknown as T) || null);
          }
          return null;
        },
        async all<T = Record<string, unknown>>() {
          state.queries.push(sql);
          const s = sql.replace(/\s+/g, ' ').trim();
          if (s.includes('FROM child_profiles WHERE family_id = ?')) {
            const [fid] = params as [string];
            return { results: state.profiles.filter((p) => p.family_id === fid) as T[], success: true };
          }
          if (s.includes('FROM profile_sync_deltas WHERE family_id = ? AND profile_id = ? AND app = ?')) {
            const [fid, pid, app] = params as [string, string, string];
            return {
              results: state.syncDomains.filter(
                (d) => d.family_id === fid && d.profile_id === pid && d.app === app
              ) as T[],
              success: true,
            };
          }
          return { results: [] as T[], success: true };
        },
        async run() {
          state.queries.push(sql);
          const s = sql.replace(/\s+/g, ' ').trim();
          if (s.startsWith('INSERT INTO families')) {
            const [id, sub, email, name, pinHash, createdAt] = params as any[];
            state.families.push({ id, google_sub: sub, parent_email: email, name, parent_pin_hash: pinHash, created_at: createdAt });
          } else if (s.startsWith('INSERT INTO child_profiles')) {
            const [id, fid, name, avatar, createdAt] = params as any[];
            state.profiles.push({ id, family_id: fid, name, avatar, created_at: createdAt });
          } else if (s.startsWith('INSERT INTO device_sessions')) {
            const [tokenHash, fid, expiresAt, createdAt] = params as any[];
            state.sessions.push({ token_hash: tokenHash, family_id: fid, expires_at: expiresAt, created_at: createdAt });
          } else if (s.startsWith('UPDATE families SET parent_pin_hash')) {
            const pinHash = params[0] as string;
            const fid = params[params.length - 1] as string;
            const fam = state.families.find((f) => f.id === fid);
            if (fam) fam.parent_pin_hash = pinHash;
          } else if (s.startsWith('INSERT INTO rate_limits')) {
            const [key, count, windowStart, updatedAt] = params as [string, number, number, number];
            state.rateLimits.set(key, { count, window_start: windowStart, updated_at: updatedAt });
          } else if (s.startsWith('UPDATE rate_limits SET count = count + 1')) {
            const [updatedAt, key] = params as [number, string];
            const row = state.rateLimits.get(key);
            if (row) {
              row.count += 1;
              row.updated_at = updatedAt;
            }
          } else if (s.startsWith('INSERT INTO profile_sync_deltas')) {
            const [fid, pid, app, dom, ver, payload, clientAt, updatedAt] = params as any[];
            const existing = state.syncDomains.find(
              (d) => d.family_id === fid && d.profile_id === pid && d.app === app && d.domain === dom
            );
            if (existing) {
              existing.version = ver;
              existing.payload_json = payload;
              existing.client_updated_at = clientAt;
              existing.updated_at = updatedAt;
            } else {
              state.syncDomains.push({
                family_id: fid, profile_id: pid, app, domain: dom,
                version: ver, payload_json: payload, client_updated_at: clientAt, updated_at: updatedAt,
              });
            }
          }
          return { success: true };
        },
      };
      return stmt;
    },
  };
}

describe('Wave 3 — Server Crypto, Google RS256 Verification, CORS & API Security', () => {
  let state: MockState;
  let env: Env;
  let validToken: string;

  beforeEach(async () => {
    resetRateLimitsForTests();
    validToken = 'session_tok_valid_123';
    const tokenHash = await hashToken(validToken);
    const pinHash = await hashSecret('4321');
    state = {
      families: [
        { id: 'fam_a', google_sub: 'sub_a', parent_email: 'a@example.com', name: 'Fam A', parent_pin_hash: pinHash, created_at: 1 },
        { id: 'fam_b', google_sub: 'sub_b', parent_email: 'b@example.com', name: 'Fam B', parent_pin_hash: pinHash, created_at: 1 },
      ],
      profiles: [
        { id: 'prof_a1', family_id: 'fam_a', name: 'Tudor', avatar: '🐑', created_at: 1 },
        { id: 'prof_b1', family_id: 'fam_b', name: 'Ana', avatar: '🦊', created_at: 1 },
      ],
      sessions: [
        { id: 'sess_1', token_hash: tokenHash, family_id: 'fam_a', active_profile_id: 'prof_a1', expires_at: Date.now() + 60_000, created_at: 1 },
      ],
      syncDomains: [
        {
          family_id: 'fam_a',
          profile_id: 'prof_a1',
          app: 'miorita',
          domain: 'rug',
          version: 5,
          payload_json: JSON.stringify({ stitchCount: 120, unlockedMotifs: ['brad'], rows: 6 }),
          client_updated_at: 1000,
          updated_at: 2000,
        },
      ],
      rateLimits: new Map(),
      queries: [],
    };
    env = {
      MIORITA_DB: createMockD1(state),
      GOOGLE_CLIENT_ID: 'client-123.apps.googleusercontent.com',
      ALLOWED_ORIGINS: 'https://miorita.pages.dev',
    };
  });

  it('salted PBKDF2 hashSecret produces unique salts, verifies correct secret, and supports legacy SHA-256 fallback', async () => {
    const h1 = await hashSecret('9876');
    const h2 = await hashSecret('9876');
    assert.ok(h1.startsWith('pbkdf2$'));
    assert.notEqual(h1, h2, 'Each PIN hash must have a unique random salt');
    assert.equal(await verifySecret('9876', h1), true);
    assert.equal(await verifySecret('0000', h1), false);

    // Legacy v1 static-salt PBKDF2 hash verification
    const legacySaltHex = Buffer.from('miorita-family-salt', 'utf-8').toString('hex');
    const legacyHex = (await hashSecret('1234', legacySaltHex)).split('$')[2];
    assert.equal(await verifySecret('1234', legacyHex), true);
    assert.equal(await verifySecret('9999', legacyHex), false);
  });

  it('verifyGoogleIdToken verifies real RS256 signatures and rejects tampered, expired, or wrong-audience tokens', async () => {
    const kp = await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['sign', 'verify']
    );
    const pubJwk = (await crypto.subtle.exportKey('jwk', kp.publicKey)) as any;
    const jwks = { keys: [{ ...pubJwk, kid: 'kid-test-1', alg: 'RS256', use: 'sig' }] };
    const nowSec = Math.floor(Date.now() / 1000);

    const validJwt = await createSignedJwt(
      {
        iss: 'https://accounts.google.com',
        aud: 'client-123.apps.googleusercontent.com',
        sub: 'google-sub-999',
        email: 'parent@example.com',
        email_verified: true,
        name: 'Tata',
        exp: nowSec + 300,
      },
      kp.privateKey,
      'kid-test-1'
    );

    const claims = await verifyGoogleIdToken(validJwt, 'client-123.apps.googleusercontent.com', jwks);
    assert.ok(claims);
    assert.equal(claims.sub, 'google-sub-999');
    assert.equal(claims.email, 'parent@example.com');

    // Tampered payload must fail
    const parts = validJwt.split('.');
    const tamperedPayload = toBase64Url(
      new TextEncoder().encode(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'client-123.apps.googleusercontent.com', sub: 'hacker', exp: nowSec + 300 }))
    );
    assert.equal(await verifyGoogleIdToken(`${parts[0]}.${tamperedPayload}.${parts[2]}`, 'client-123.apps.googleusercontent.com', jwks), null);

    // Expired token must fail
    const expiredJwt = await createSignedJwt(
      { iss: 'https://accounts.google.com', aud: 'client-123.apps.googleusercontent.com', sub: 's', exp: nowSec - 60 },
      kp.privateKey,
      'kid-test-1'
    );
    assert.equal(await verifyGoogleIdToken(expiredJwt, 'client-123.apps.googleusercontent.com', jwks), null);

    // Wrong audience must fail
    assert.equal(await verifyGoogleIdToken(validJwt, 'wrong-client-id', jwks), null);
  });

  it('CORS allowlists configured origins and returns 204 null-body preflight without wildcard *', async () => {
    const okReq = new Request('https://miorita.pages.dev/api/auth/google', {
      method: 'OPTIONS',
      headers: { Origin: 'https://miorita.pages.dev' },
    });
    const preflight = await googleAuthOptions({ request: okReq, env });
    assert.equal(preflight.status, 204);
    assert.equal(await preflight.text(), '');
    assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), 'https://miorita.pages.dev');

    const evilReq = new Request('https://miorita.pages.dev/api/auth/google', {
      headers: { Origin: 'https://evil.attacker.test' },
    });
    const evilHeaders = getCorsHeaders(evilReq, env);
    assert.equal(evilHeaders['Access-Control-Allow-Origin'], undefined);
    const evilPre = corsPreflightResponse(evilReq, env);
    assert.equal(evilPre.status, 204);
  });

  it('auth/google rejects demoUser when ALLOW_DEMO_AUTH is not true and queries google_sub only', async () => {
    const reqDenied = new Request('https://miorita.pages.dev/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demoUser: { email: 'a@example.com', name: 'Attacker' } }),
    });
    const resDenied = await googleAuthPost({ request: reqDenied, env });
    assert.equal(resDenied.status, 403);

    const demoEnv: Env = { ...env, ALLOW_DEMO_AUTH: 'true' };
    const reqAllowed = new Request('https://miorita.pages.dev/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demoUser: { email: 'demo@example.com', name: 'Demo' } }),
    });
    const resAllowed = await googleAuthPost({ request: reqAllowed, env: demoEnv });
    assert.equal(resAllowed.status, 200);
    assert.ok(state.queries.every((q) => !q.includes('OR parent_email')), 'Must never link accounts by OR parent_email');
  });

  it('profiles, verify-pin, sync/pull, sync/push, and tutor/chat enforce 401 auth and 403 family ownership', async () => {
    // 401 without Bearer token
    const noAuthPull = await syncPullPost({
      request: new Request('https://miorita.pages.dev/api/sync/pull', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ familyId: 'fam_a', profileId: 'prof_a1', domainVersions: {} }),
      }),
      env,
    });
    assert.equal(noAuthPull.status, 401);

    const noAuthProfiles = await profilesGet({
      request: new Request('https://miorita.pages.dev/api/auth/profiles?familyId=fam_a'),
      env,
    });
    assert.equal(noAuthProfiles.status, 401);

    const noAuthTutor = await tutorChatPost({
      request: new Request('https://miorita.pages.dev/api/tutor/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', text: 'Salut' }] }),
      }),
      env,
    });
    assert.equal(noAuthTutor.status, 401);

    // 403 cross-family access (fam_a token trying to read/write fam_b or prof_b1)
    const crossProfile = await syncPullPost({
      request: new Request('https://miorita.pages.dev/api/sync/pull', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${validToken}` },
        body: JSON.stringify({ familyId: 'fam_a', profileId: 'prof_b1', domainVersions: {} }),
      }),
      env,
    });
    assert.equal(crossProfile.status, 403);

    const crossCreate = await profilesPost({
      request: new Request('https://miorita.pages.dev/api/auth/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${validToken}` },
        body: JSON.stringify({ familyId: 'fam_b', name: 'Intruder' }),
      }),
      env,
    });
    assert.equal(crossCreate.status, 403);
  });

  it('verify-pin rate-limits repeated wrong PINs with 429 and never leaks default PIN', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await verifyPinPost({
        request: new Request('https://miorita.pages.dev/api/auth/verify-pin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${validToken}` },
          body: JSON.stringify({ familyId: 'fam_a', pin: '0000' }),
        }),
        env,
      });
      assert.equal(res.status, 401);
      const body = (await res.json()) as any;
      assert.ok(!String(body.error || '').includes('1234'), 'Must never leak default PIN 1234');
    }
    const res6 = await verifyPinPost({
      request: new Request('https://miorita.pages.dev/api/auth/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${validToken}` },
        body: JSON.stringify({ familyId: 'fam_a', pin: '4321' }),
      }),
      env,
    });
    assert.equal(res6.status, 429);
  });

  it('sync/push rejects stale versions with 409 Conflict and returns authoritative server payload', async () => {
    const res = await syncPushPost({
      request: new Request('https://miorita.pages.dev/api/sync/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${validToken}` },
        body: JSON.stringify({
          familyId: 'fam_a',
          profileId: 'prof_a1',
          app: 'miorita',
          deltas: [{ domain: 'rug', version: 3, payload: { stitchCount: 10 }, clientUpdatedAt: 999 }],
        }),
      }),
      env,
    });
    assert.equal(res.status, 409);
    const data = (await res.json()) as any;
    assert.equal(data.conflicts.length, 1);
    assert.equal(data.conflicts[0].serverVersion, 5);
    assert.equal(data.conflicts[0].serverPayload.stitchCount, 120);
  });

  it('auth/google never assigns default PIN 1234 and verify-pin initializes unset PIN via D1', async () => {
    const demoEnv: Env = { ...env, ALLOW_DEMO_AUTH: 'true' };
    const authRes = await googleAuthPost({
      request: new Request('https://miorita.pages.dev/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoUser: { email: 'newparent@example.com', name: 'New Parent' } }),
      }),
      env: demoEnv,
    });
    assert.equal(authRes.status, 200);
    const authBody: any = await authRes.json();
    assert.equal(authBody.family.hasPin, false, 'New Google family must not default to PIN 1234');

    const newFam = state.families.find((f) => f.id === authBody.family.id)!;
    assert.ok(String(newFam.parent_pin_hash).startsWith('unset$'));
    state.sessions.push({
      token_hash: await hashToken('new-parent-token'),
      family_id: newFam.id,
      expires_at: Date.now() + 60000,
    });

    const res1234 = await verifyPinPost({
      request: new Request('https://miorita.pages.dev/api/auth/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer new-parent-token' },
        body: JSON.stringify({ familyId: newFam.id, pin: '1234' }),
      }),
      env,
    });
    assert.equal(res1234.status, 400);

    const resInit = await verifyPinPost({
      request: new Request('https://miorita.pages.dev/api/auth/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer new-parent-token' },
        body: JSON.stringify({ familyId: newFam.id, newPin: '7890' }),
      }),
      env,
    });
    assert.equal(resInit.status, 200);
    assert.ok(String(newFam.parent_pin_hash).startsWith('pbkdf2$'));
    assert.ok(state.rateLimits.has(`pin:${newFam.id}`), 'Rate limit bucket must persist in D1 rate_limits table');
  });

  it('tutor/chat rejects oversized payloads with 413', async () => {
    const bigBody = JSON.stringify({ messages: [{ role: 'user', text: 'a'.repeat(40_000) }] });
    const res = await tutorChatPost({
      request: new Request('https://miorita.pages.dev/api/tutor/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${validToken}` },
        body: bigBody,
      }),
      env,
    });
    assert.equal(res.status, 413);
  });
});

import { FamilyAuth } from '../src/auth/familyAuth';
import { getSrsCards, recordSrsAttempt } from '../src/storage/srs';
import { TutorProgressManager } from '../src/storage/tutorProgress';
import { GrammarProficiencyStore } from '../src/storage/grammarProficiencyStore';
import { saveCaietEntry, getCaietEntries } from '../src/components/caietulLuiTata';
import { MioritaDB } from '../src/storage/db';
import { SyncEngine } from '../src/storage/syncEngine';

class MemoryStorage {
  private map = new Map<string, string>();
  get length() { return this.map.size; }
  clear() { this.map.clear(); }
  getItem(k: string) { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  key(i: number) { return Array.from(this.map.keys())[i] ?? null; }
}

describe('Wave 3 — Client Auth Hardening, Per-Child Isolation & Real Delta Sync', () => {
  beforeEach(() => {
    const store = new MemoryStorage();
    (globalThis as any).localStorage = store;
    if (typeof (globalThis as any).window === 'undefined') {
      (globalThis as any).window = { localStorage: store };
    }
    FamilyAuth.loginAsTudorGuest();
  });

  it('FamilyAuth never stores plaintext PIN, clears verifier on logout, and rejects wrong current PIN in updatePin', async () => {
    // Quick family setup stores salted hash verifier, never plaintext
    FamilyAuth.setupQuickFamily('Familia Test', 'Tudor', '1234');
    const ok = await FamilyAuth.unlockParentWithPin('1234');
    assert.equal(ok.success, true);
    assert.equal(localStorage.getItem('miorita_parent_pin_cached'), null, 'Plaintext PIN key must not exist');
    const storedVerifier = localStorage.getItem('miorita_parent_pin_hash_v1');
    assert.ok(storedVerifier && storedVerifier.includes('$'), 'Salted PIN verifier should be stored');
    assert.ok(!storedVerifier.includes('1234'), 'Stored verifier must not contain plaintext PIN');

    // Wrong current PIN rejected
    const badUpdate = await FamilyAuth.updatePin('5678', '9999');
    assert.equal(badUpdate, false);

    // Valid current PIN updates verifier
    const goodUpdate = await FamilyAuth.updatePin('5678', '1234');
    assert.equal(goodUpdate, true);
    assert.equal((await FamilyAuth.unlockParentWithPin('5678')).success, true);
    assert.equal((await FamilyAuth.unlockParentWithPin('1234')).success, false);

    // Logout clears PIN verifier and session token
    localStorage.setItem('miorita_auth_token_v1', 'tok_secret_xyz');
    assert.equal(FamilyAuth.getAuthHeaders().Authorization, 'Bearer tok_secret_xyz');
    FamilyAuth.logout();
    assert.equal(localStorage.getItem('miorita_parent_pin_hash_v1'), null);
    assert.equal(FamilyAuth.getAuthToken(), null);
    assert.deepEqual(FamilyAuth.getAuthHeaders(), {});
  });

  it('isolates SRS, TutorProgress, GrammarProficiency, and Caietul lui Tata completely across sibling profiles', async () => {
    // Record progress as Tudor (prof_tudor)
    recordSrsAttempt('CLQ-T1-01', 'CLQ', true);
    TutorProgressManager.recordCompletedSession({ theme: 'story_stana', focusCategory: 'GEN', widgetsUsed: ['word_morph_slider'], goldenStitchesEarned: 3, correctCount: 3, attemptCount: 3, caughtErrors: [] });
    GrammarProficiencyStore.recordTesterAnswer('substantiv', true);
    saveCaietEntry({ said: 'am 8 ani eng', correct: 'am 8 ani', category: 'CLQ', source: 'home' });

    assert.ok(Object.keys(getSrsCards()).includes('CLQ-T1-01'));
    assert.equal(TutorProgressManager.getState().totalSessionsCompleted, 1);
    assert.equal(getCaietEntries().length, 1);

    // Add & switch to sibling Mara
    const mara = await FamilyAuth.addChildProfile('Mara', '🦊');
    assert.ok(mara);
    FamilyAuth.setActiveProfile(mara.id);

    // Sibling starts completely clean — zero leakage from Tudor
    assert.deepEqual(getSrsCards(), {});
    assert.equal(TutorProgressManager.getState().totalSessionsCompleted, 0);
    assert.equal(getCaietEntries().length, 0);
    assert.equal(GrammarProficiencyStore.load().proficiencyByPillar['substantiv'].testerAttempts, 0);

    // Switch back to Tudor — Tudor's data is intact
    FamilyAuth.setActiveProfile('prof_tudor');
    assert.ok(Object.keys(getSrsCards()).includes('CLQ-T1-01'));
    assert.equal(TutorProgressManager.getState().totalSessionsCompleted, 1);
    assert.equal(getCaietEntries().length, 1);
  });

  it('MioritaDB.collectDeltas returns real payloads and SyncEngine resolves 409 conflicts and merges pulled deltas', async () => {
    localStorage.setItem('miorita_auth_token_v1', 'tok_sync_test');
    await MioritaDB.saveRug({ stitchCount: 15, unlockedMotifs: ['stea'], rows: 1 }, 'prof_tudor');
    await MioritaDB.recordAttempt({ itemId: 'GEN-01', category: 'GEN', correct: true }, 'prof_tudor');

    const deltas = await MioritaDB.collectDeltas('prof_tudor');
    const rugDelta = deltas.find((d) => d.domain === 'rug');
    assert.ok(rugDelta, 'rug delta should be collected');
    assert.equal(rugDelta.payload.stitchCount, 15);
    assert.deepEqual(rugDelta.payload.unlockedMotifs, ['stea']);
    assert.equal('syncedAt' in rugDelta.payload, false, 'Must not return stub { syncedAt } payload');

    // Mock fetch: push returns 409 conflict on rug, pull returns newer srs delta
    const origFetch = globalThis.fetch;
    const seenAuthHeaders: string[] = [];
    let seenPullDomains: string[] = [];
    try {
      globalThis.fetch = (async (input: any, init?: any) => {
        const url = String(input);
        const hdrs = (init?.headers || {}) as Record<string, string>;
        if (hdrs.Authorization) seenAuthHeaders.push(hdrs.Authorization);

        if (url.endsWith('/api/sync/push')) {
          return new Response(
            JSON.stringify({
              success: false,
              syncedDomains: ['attempts'],
              serverTimestamp: Date.now(),
              conflicts: [
                {
                  domain: 'rug',
                  serverVersion: 4,
                  serverPayload: { stitchCount: 80, unlockedMotifs: ['stea', 'brad'], rows: 4 },
                  serverUpdatedAt: Date.now(),
                },
              ],
            }),
            { status: 409, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url.endsWith('/api/sync/pull')) {
          const body = JSON.parse(String(init?.body || '{}'));
          seenPullDomains = Object.keys(body.domainVersions || {});
          return new Response(
            JSON.stringify({
              success: true,
              serverTimestamp: Date.now(),
              deltas: [
                {
                  domain: 'srs',
                  version: 3,
                  payload: {
                    cards: {
                      'REMOTE-01': {
                        itemId: 'REMOTE-01',
                        category: 'GEN',
                        box: 4,
                        nextReviewDate: '2026-12-20',
                        lapses: 0,
                        lastReviewed: '2026-12-03',
                      },
                    },
                  },
                  clientUpdatedAt: Date.now(),
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response('{}', { status: 404 });
      }) as any;

      const synced = await SyncEngine.syncNow();
      assert.equal(synced, true);
      assert.ok(seenAuthHeaders.every((h) => h === 'Bearer tok_sync_test'));
      assert.ok(seenPullDomains.includes('tutor_progress'));
      assert.ok(seenPullDomains.includes('grammar_proficiency'));

      // Verify 409 conflict applied server rug state
      const rugPayload = await MioritaDB.readDomainPayload('rug', 'prof_tudor');
      assert.equal(rugPayload.stitchCount, 80);
      assert.equal(MioritaDB.getDomainVersion('rug', 'prof_tudor'), 4);

      // Verify pulled SRS card merged locally
      const srsCards = getSrsCards();
      assert.ok(srsCards['REMOTE-01'], 'Pulled remote SRS card must be merged into local storage');
      assert.equal(srsCards['REMOTE-01'].box, 4);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
