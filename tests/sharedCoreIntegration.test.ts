import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml } from '../src/utils/html';
import {
  DEFAULT_PROFILE_ID,
  scopedKey,
  readScopedStorage,
  writeScopedStorage,
  removeScopedStorage,
} from '../src/storage/profileScope';
import {
  recordSrsAttempt,
  getSrsCards,
  getDueCards,
  pickNovelThemeForCard,
} from '../src/storage/srs';
import { AdaptiveEngine } from '../src/storage/adaptiveEngine';
import { MioritaTutorProxy } from '../src/ai/mioritaTutorProxy';
import {
  hashSecret,
  verifySecret,
  generateToken,
  hashToken,
  checkRateLimitDurable,
  resetRateLimitsForTests,
} from '../functions/api/_db';
import { onRequestPost as syncPush } from '../functions/api/sync/push';
import { onRequestPost as syncPull } from '../functions/api/sync/pull';

class MemoryStorage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(k: string) {
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  key(i: number) {
    return Array.from(this.map.keys())[i] ?? null;
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  setItem(k: string, v: string) {
    this.map.set(k, String(v));
  }
}

function createMockD1() {
  const sessions = new Map<string, any>();
  const profiles = new Map<string, any>();
  const deltas = new Map<string, any>();
  const rateLimits = new Map<string, any>();

  return {
    sessions,
    profiles,
    deltas,
    prepare(sql: string) {
      return {
        bind(...args: any[]) {
          return {
            async first<T = any>(): Promise<T | null> {
              if (sql.includes('FROM device_sessions')) {
                const s = sessions.get(args[0]);
                return (s ?? null) as T | null;
              }
              if (sql.includes('FROM child_profiles')) {
                const p = profiles.get(`${args[0]}:${args[1]}`);
                return (p ?? null) as T | null;
              }
              if (sql.includes('FROM profile_sync_deltas') && sql.includes('LIMIT 1')) {
                const key = `${args[0]}:${args[1]}:${args[2]}:${args[3]}`;
                return (deltas.get(key) ?? null) as T | null;
              }
              if (sql.includes('FROM rate_limits')) {
                return (rateLimits.get(args[0]) ?? null) as T | null;
              }
              return null;
            },
            async all<T = any>(): Promise<{ results: T[] }> {
              if (sql.includes('FROM profile_sync_deltas')) {
                const [familyId, profileId, app] = args;
                const out: any[] = [];
                for (const [k, v] of deltas.entries()) {
                  if (k.startsWith(`${familyId}:${profileId}:${app}:`)) {
                    out.push(v);
                  }
                }
                return { results: out as T[] };
              }
              return { results: [] };
            },
            async run() {
              if (sql.includes('INTO profile_sync_deltas')) {
                const [_id, familyId, profileId, app, domain, version, payload_json, client_updated_at, server_updated_at] = args;
                const key = `${familyId}:${profileId}:${app}:${domain}`;
                deltas.set(key, { version, payload_json, client_updated_at, server_updated_at, domain });
              } else if (sql.includes('UPDATE profile_sync_deltas')) {
                const [version, payload_json, client_updated_at, server_updated_at, familyId, profileId, app, domain] = args;
                const key = `${familyId}:${profileId}:${app}:${domain}`;
                deltas.set(key, { version, payload_json, client_updated_at, server_updated_at, domain });
              } else if (sql.includes('INTO rate_limits')) {
                const [bucket_key, count, window_start, updated_at] = args;
                rateLimits.set(bucket_key, { count, window_start, updated_at });
              } else if (sql.includes('UPDATE rate_limits')) {
                const [updated_at, bucket_key] = args;
                const cur = rateLimits.get(bucket_key);
                if (cur) {
                  cur.count += 1;
                  cur.updated_at = updated_at;
                }
              }
              return { success: true };
            },
          };
        },
      };
    },
  };
}

describe('Miorita Cross-Domain Integration Suite (Pre & Post Refactor Contract)', () => {
  const originalFetch = globalThis.fetch;
  const originalLocalStorage = (globalThis as any).localStorage;

  beforeEach(() => {
    (globalThis as any).localStorage = new MemoryStorage();
    resetRateLimitsForTests();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    (globalThis as any).localStorage = originalLocalStorage;
  });

  it('integrates HTML escaping, profile-scoped storage, 7-box gentle-lapse SRS, and 3-tier Adaptive DDA', () => {
    assert.equal(escapeHtml(`<img src=x onerror="alert('xss')">`), '&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;');

    (globalThis as any).localStorage.setItem('miorita_legacy_key', 'legacy-val');
    assert.equal(readScopedStorage('miorita_legacy_key', DEFAULT_PROFILE_ID), 'legacy-val');
    assert.equal(readScopedStorage('miorita_legacy_key', 'prof_sibling'), null);

    writeScopedStorage('miorita_custom', 'tudor-1', DEFAULT_PROFILE_ID);
    writeScopedStorage('miorita_custom', 'sibling-1', 'prof_sibling');
    assert.equal(scopedKey('miorita_custom', 'prof_sibling'), 'miorita_custom__prof_sibling');
    assert.equal(readScopedStorage('miorita_custom', DEFAULT_PROFILE_ID), 'tudor-1');
    assert.equal(readScopedStorage('miorita_custom', 'prof_sibling'), 'sibling-1');
    removeScopedStorage('miorita_custom', 'prof_sibling');
    assert.equal(readScopedStorage('miorita_custom', 'prof_sibling'), null);

    const baseDate = new Date('2026-10-01T10:00:00Z');
    let card = recordSrsAttempt('gen-1', 'genuri', true, { now: baseDate, contextTheme: 'minecraft' });
    card = recordSrsAttempt('gen-1', 'genuri', true, { now: baseDate, contextTheme: 'fotbal' });
    card = recordSrsAttempt('gen-1', 'genuri', true, { now: baseDate });
    card = recordSrsAttempt('gen-1', 'genuri', true, { now: baseDate });
    assert.equal(card.box, 5);
    const afterMiss = recordSrsAttempt('gen-1', 'genuri', false, { now: baseDate, contextTheme: 'minecraft' });
    assert.equal(afterMiss.box, 3);
    assert.equal(afterMiss.lapses, 1);
    assert.notEqual(pickNovelThemeForCard(afterMiss, 'minecraft'), 'minecraft');
    assert.equal(Object.keys(getSrsCards()).includes('gen-1'), true);
    assert.equal(getDueCards('2026-10-15').some((c) => c.id === 'gen-1'), true);

    AdaptiveEngine.reset('prof_tudor', 'genuri');
    AdaptiveEngine.recordAttempt('prof_tudor', 'genuri', true);
    AdaptiveEngine.recordAttempt('prof_tudor', 'genuri', true);
    const promo = AdaptiveEngine.recordAttempt('prof_tudor', 'genuri', true);
    assert.equal(promo.promoted, true);
    assert.equal(promo.currentLevel, 2);

    AdaptiveEngine.recordAttempt('prof_tudor', 'genuri', false);
    const demo = AdaptiveEngine.recordAttempt('prof_tudor', 'genuri', false);
    assert.equal(demo.demoted, true);
    assert.equal(demo.currentLevel, 1);
  });

  it('normalizes MioritaTutorProxy Gemini live turn and recovers gracefully on incomplete widget output', async () => {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      titleRo: ' Articolul Hotărât ',
                      mioritaReplyRo: 'În română punem **-ul** la finalul substantivului.',
                      secretFormulaRo: '🇬🇧 the train ➔ 🇷🇴 trenul',
                      bridgeEn: 'Romanian attaches the definite article to the end of the noun.',
                      sentenceFullText: 'Trenul merge repede.',
                      colorCodedWords: [
                        {
                          word: 'Trenul',
                          role: 'substantiv',
                          roleLabel: 'Substantiv Articulat',
                          questionHook: 'Cine?',
                          explanation: 'Are articolul -ul la sfârșit.',
                        },
                      ],
                      testerQuestion: {
                        questionRo: 'Cum spunem "the dog"?',
                        options: ['câinele', 'un câine'],
                        correctIndex: 0,
                        explanationRo: 'Bravo! Spunem câinele cu articolul -le.',
                      },
                      activeWidget: { invalid: true },
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    const result = await MioritaTutorProxy.handleChatTurn(
      {
        themeId: 'minecraft',
        themeLabelRo: 'Minecraft',
        focusCategory: 'articole',
        secondaryCategory: 'genuri',
        checkpointId: 1,
        checkpointNameRo: 'Cetatea Cuvintelor',
        turnCount: 1,
        messages: [{ role: 'tudor', text: 'Cum spun the train?' }],
        childName: 'Tudor',
      },
      'test-gemini-key'
    );

    assert.equal(result.status, 200);
    const body = result.body as any;
    assert.equal(body.source, 'gemini-live');
    assert.equal(body.activeWidget.type, 'WordMorphSlider');
    assert.equal(body.generatedGrammarLesson.testerQuestion.explanationRo.startsWith('Bravo'), false);
  });

  it('enforces PBKDF2 auth, durable rate limits, profile ownership, and monotonic sync merge in Edge API', async () => {
    const hash = await hashSecret('1234');
    assert.equal(hash.startsWith('pbkdf2$'), true);
    assert.equal(await verifySecret('1234', hash), true);
    assert.equal(await verifySecret('9999', hash), false);

    const mockDb = createMockD1();
    const rawToken = generateToken();
    const tokenHash = await hashToken(rawToken);
    mockDb.sessions.set(tokenHash, {
      id: 'sess-1',
      family_id: 'fam-1',
      active_profile_id: 'prof_tudor',
      expires_at: Date.now() + 60_000,
    });
    mockDb.profiles.set('prof_tudor:fam-1', { id: 'prof_tudor' });

    const env = { MIORITA_DB: mockDb as any };

    const rl1 = await checkRateLimitDurable(env, 'test-bucket', 2, 60_000);
    const rl2 = await checkRateLimitDurable(env, 'test-bucket', 2, 60_000);
    const rl3 = await checkRateLimitDurable(env, 'test-bucket', 2, 60_000);
    assert.equal(rl1.allowed, true);
    assert.equal(rl2.allowed, true);
    assert.equal(rl3.allowed, false);

    const pushReq1 = new Request('https://miorita.example/api/sync/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${rawToken}`,
      },
      body: JSON.stringify({
        profileId: 'prof_tudor',
        app: 'miorita',
        deltas: [{ domain: 'stats', version: 1, payload: { goldenStitches: 25, streakDays: 4 }, clientUpdatedAt: 1000 }],
      }),
    });
    const pushRes1 = await syncPush({ request: pushReq1, env });
    assert.equal(pushRes1.status, 200);

    const stalePushReq = new Request('https://miorita.example/api/sync/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${rawToken}`,
      },
      body: JSON.stringify({
        profileId: 'prof_tudor',
        app: 'miorita',
        deltas: [{ domain: 'stats', version: 1, payload: { goldenStitches: 5, streakDays: 1 }, clientUpdatedAt: 1500 }],
      }),
    });
    const stalePushRes = await syncPush({ request: stalePushReq, env });
    assert.equal(stalePushRes.status, 409);

    const pushReq2 = new Request('https://miorita.example/api/sync/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${rawToken}`,
      },
      body: JSON.stringify({
        profileId: 'prof_tudor',
        app: 'miorita',
        deltas: [{ domain: 'stats', version: 2, payload: { goldenStitches: 35, streakDays: 6 }, clientUpdatedAt: 2000 }],
      }),
    });
    const pushRes2 = await syncPush({ request: pushReq2, env });
    assert.equal(pushRes2.status, 200);

    const pullReq = new Request('https://miorita.example/api/sync/pull', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${rawToken}`,
      },
      body: JSON.stringify({
        profileId: 'prof_tudor',
        app: 'miorita',
        domainVersions: { stats: 0 },
      }),
    });
    const pullRes = await syncPull({ request: pullReq, env });
    const pullJson = (await pullRes.json()) as any;
    assert.equal(pullJson.success, true);
    assert.equal(pullJson.deltas[0].payload.goldenStitches, 35);
    assert.equal(pullJson.deltas[0].payload.streakDays, 6);
  });
});
