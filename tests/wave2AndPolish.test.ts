// tests/wave2AndPolish.test.ts — Regression tests for Wave 2 (P1) & P2 Polish
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';

import {
  getGoogleClientId,
  isGoogleGisAvailable,
  requestGoogleIdToken,
} from '../src/auth/googleGis';
import { FamilyAuth } from '../src/auth/familyAuth';
import { AntrenamentulZileiStation } from '../src/stations/antrenamentulZilei';
import { TutoreAgenticStation } from '../src/stations/tutoreAgentic';
import { StanaMioriteiStation } from '../src/stations/stanaMioritei';
import { GradinaCuGenuriStation } from '../src/stations/gradinaCuGenuri';
import { PodulCuiStation } from '../src/stations/podulCui';
import { VanatorulDeEnglezismeStation } from '../src/stations/vanatorulDeEnglezisme';
import { MoaraCuArticoleStation } from '../src/stations/moaraCuArticole';
import { PotecaLuiSaStation } from '../src/stations/potecaLuiSa';
import { FantanaPosesivelorStation } from '../src/stations/fantanaPosesivelor';
import { TargulDeNumereStation } from '../src/stations/targulDeNumere';
import { EcoulDinMunteStation } from '../src/stations/ecoulDinMunte';
import { AtelierulDeCuloriStation } from '../src/stations/atelierulDeCulori';
import { CasaGramaticiiModal } from '../src/components/casaGramaticii';
import { MioritaHud } from '../src/components/mioritaHud';
import { RoleReversalDetectorWidget } from '../src/components/tutorWidgets/roleReversalDetector';
import { writeScopedStorage } from '../src/storage/profileScope';
import { QUEST_SETS } from '../src/content/questSets';
import { saveCaietEntry } from '../src/components/caietulLuiTata';
import { buildMioritaSystemPrompt } from '../src/ai/mioritaTutorProxy';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() { return store.size; },
    clear() { store.clear(); },
    getItem(k: string) { return store.has(k) ? store.get(k)! : null; },
    key(i: number) { return Array.from(store.keys())[i] ?? null; },
    removeItem(k: string) { store.delete(k); },
    setItem(k: string, v: string) { store.set(k, String(v)); },
  };
}

function makeMockElement(): HTMLElement {
  const listeners = new Map<string, Array<(...args: any[]) => void>>();
  const el: any = {
    innerHTML: '',
    textContent: '',
    className: '',
    id: '',
    title: '',
    style: {},
    dataset: {},
    children: [],
    setAttribute(k: string, v: string) { el[k] = v; },
    getAttribute(k: string) { return el[k] ?? null; },
    appendChild(child: any) { el.children.push(child); return child; },
    addEventListener(evt: string, fn: any) {
      if (!listeners.has(evt)) listeners.set(evt, []);
      listeners.get(evt)!.push(fn);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    scrollIntoView() {},
  };
  return el as HTMLElement;
}

describe('Wave 2 (P1) — Google Identity Services Wrapper', () => {
  const prevEnv = process.env.VITE_GOOGLE_CLIENT_ID;
  const prevWin = (globalThis as any).window;

  afterEach(() => {
    if (prevEnv === undefined) delete process.env.VITE_GOOGLE_CLIENT_ID;
    else process.env.VITE_GOOGLE_CLIENT_ID = prevEnv;
    (globalThis as any).window = prevWin;
  });

  it('reports unavailable without client ID and resolves JWT via GIS callback when configured', async () => {
    delete process.env.VITE_GOOGLE_CLIENT_ID;
    assert.strictEqual(getGoogleClientId(), '');
    assert.strictEqual(isGoogleGisAvailable(), false);

    process.env.VITE_GOOGLE_CLIENT_ID = 'test-client-123.apps.googleusercontent.com';
    let savedCallback: ((res: { credential?: string }) => void) | null = null;
    (globalThis as any).window = {
      google: {
        accounts: {
          id: {
            initialize(opts: { client_id: string; callback: (res: { credential?: string }) => void }) {
              assert.strictEqual(opts.client_id, 'test-client-123.apps.googleusercontent.com');
              savedCallback = opts.callback;
            },
            prompt() {
              savedCallback?.({ credential: 'header.payload.signature' });
            },
          },
        },
      },
    };

    assert.strictEqual(isGoogleGisAvailable(), true);
    const token = await requestGoogleIdToken(2000);
    assert.strictEqual(token, 'header.payload.signature');
  });
});

describe('Wave 2 (P1) — SRS Daily Quest, Tutor Wiring & Dynamic Child Names', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = createMemoryStorage();
    (globalThis as any).sessionStorage = createMemoryStorage();
    (globalThis as any).document = {
      createElement: () => makeMockElement(),
    };
    FamilyAuth.lockParent();
  });

  it('AntrenamentulZileiStation daily quest prioritizes due SRS cards from getDueCards()', () => {
    const dueQuestion = QUEST_SETS[4].questions[2];
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    writeScopedStorage(
      'miorita_srs_cards',
      JSON.stringify({
        [dueQuestion.id]: {
          id: dueQuestion.id,
          category: dueQuestion.category,
          box: 1,
          nextReviewDate: yesterday,
          lapses: 1,
        },
      })
    );

    const station = new AntrenamentulZileiStation(() => {});
    const queue = (station as any).items as Array<{ id: string }>;
    assert.strictEqual(queue.length, 5, 'Daily quest should schedule 5 items');
    assert.ok(
      queue.some((q) => q.id === dueQuestion.id),
      `Expected due SRS card ${dueQuestion.id} to be prioritized in daily quest`
    );
    assert.strictEqual(typeof station.destroy, 'function');
    station.destroy();
  });

  it('TutoreAgenticStation honors lessonNumber, appends multi-turn history, sends Caiet mistakes, and exposes destroy()', async () => {
    saveCaietEntry({
      said: 'casa la mama',
      correct: 'casa mamei',
      category: 'CAS',
      date: '2026-05-01',
      source: 'home',
    });

    const capturedBodies: any[] = [];
    const prevFetch = globalThis.fetch;
    (globalThis as any).fetch = async (_url: string, init?: RequestInit) => {
      capturedBodies.push(JSON.parse(String(init?.body || '{}')));
      return {
        ok: true,
        json: async () => ({
          mioritaReplyRo: 'Bravo, hai să continuăm!',
          questionRo: 'Cum spunem corect?',
          quickChips: ['casa mamei'],
          expectedVoiceTargets: ['casa mamei'],
          isCorrectOrGoodEffort: true,
          goldenStitchesAwarded: 2,
        }),
      };
    };

    try {
      const container = makeMockElement();
      const hud = { say() {}, celebrate() {}, prompt() {} } as any;
      const tutor = new TutoreAgenticStation(container, hud, () => {}, () => {}, {
        lessonNumber: 12,
      });

      assert.ok(container.innerHTML.includes('Lecția #12'), 'Header must display active lesson #12');
      assert.ok(
        !container.innerHTML.includes('Halou Auriu = Cuvânt cu voce'),
        'Misleading golden halo legend should be removed'
      );

      await tutor.advanceToNextRepetitionOrNugget('casa la mama');
      const history = tutor.getChatHistory();
      assert.strictEqual(history.length, 2, 'Should record both tudor and miorita turns');
      assert.strictEqual(history[0].role, 'tudor');
      assert.strictEqual(history[1].role, 'miorita');
      assert.strictEqual(capturedBodies[0].lessonNumber, 12);
      assert.ok(
        Array.isArray(capturedBodies[0].recentMistakes) &&
          capturedBodies[0].recentMistakes.some((m: string) => m.includes('casa la mama')),
        'Tutor request must include recent Caiet entries in recentMistakes'
      );
      assert.strictEqual(typeof tutor.destroy, 'function');
      tutor.destroy();
    } finally {
      (globalThis as any).fetch = prevFetch;
    }
  });

  it('uses escaped active child name dynamically across Stana, HUD, and RoleReversal widget', () => {
    FamilyAuth.setupQuickFamily('Familia Test', 'Ana <img src=x>', 8, 'fox', '1234');

    const stanaRoot = makeMockElement();
    const stana = new StanaMioriteiStation(30);
    stana.render(stanaRoot);
    assert.ok(stanaRoot.innerHTML.includes('Covorul lui Ana &lt;img src=x&gt;'));
    assert.ok(!stanaRoot.innerHTML.includes('Covorul lui Tudor'));

    const widgetRoot = makeMockElement();
    new RoleReversalDetectorWidget(
      widgetRoot,
      {
        widgetType: 'RoleReversalDetector',
        titleRo: 'Prinde greșeala!',
        mioritaQuoteWords: ['Casa', 'la', 'mama'],
        mistakeWordIndices: [1],
        mistakePhraseRo: 'la mama',
        correctedSentenceRo: 'Casa mamei',
        englishTrapRo: "mom's house",
      },
      () => {}
    );
    assert.ok(widgetRoot.innerHTML.includes('Profesorul Ana &lt;img src=x&gt;'));
    assert.ok(!widgetRoot.innerHTML.includes('Profesorul Tudor'));

    const hud = new MioritaHud();
    const speech = (hud as any).currentSpeech as string;
    assert.ok(speech.includes('Ana &lt;img src=x&gt;'));
    assert.ok(!speech.includes('Tudor'));
  });

  it('parent-gates the 96-lesson annual matrix in CasaGramaticiiModal', async () => {
    const container = makeMockElement();
    const modal = new CasaGramaticiiModal(container, () => {}, () => {}, {
      inlineMode: true,
      initialTopic: 'plan_agentic',
    });

    FamilyAuth.lockParent();
    modal.render();
    assert.ok(container.innerHTML.includes('data-parent-locked="true"'), 'Kid mode shows calm 1-card launcher');
    assert.ok(!container.innerHTML.includes('season-filter-btn'), 'Kid mode hides 4-season 96-lesson matrix');

    FamilyAuth.setupQuickFamily('Familia Test', 'Tudor', 8, 'lamb', '1234');
    FamilyAuth.lockParent();
    const unlockRes = await FamilyAuth.unlockParentWithPin('1234');
    assert.strictEqual(unlockRes.success, true);
    modal.render();
    assert.ok(container.innerHTML.includes('season-filter-btn'), 'Parent mode unlocks 4-season 96-lesson matrix');
    FamilyAuth.lockParent();
  });

  it('all 12 station classes expose a destroy() lifecycle hook', () => {
    const noop = () => {};
    const instances = [
      new GradinaCuGenuriStation(noop),
      new PodulCuiStation(noop),
      new VanatorulDeEnglezismeStation(noop),
      new MoaraCuArticoleStation(noop),
      new PotecaLuiSaStation(noop),
      new FantanaPosesivelorStation(noop),
      new TargulDeNumereStation(noop),
      new EcoulDinMunteStation(noop),
      new AtelierulDeCuloriStation(noop),
      new AntrenamentulZileiStation(noop),
      new StanaMioriteiStation(0),
    ];
    for (const inst of instances) {
      assert.strictEqual(typeof inst.destroy, 'function');
      inst.destroy();
    }
  });
});

describe('P2 Polish — Tablet Ergonomics, Fonts, SW Precaching & Repo Hygiene', () => {
  const repoRoot = process.cwd();

  it('enforces >=48px touch targets and compact <=160px station banners in main.css', () => {
    const css = fs.readFileSync(path.join(repoRoot, 'src/styles/main.css'), 'utf-8');
    assert.ok(css.includes('min-height: 48px;'), 'CSS must enforce 48px touch targets');
    assert.ok(css.includes('height: 148px;') && css.includes('max-height: 160px;'), 'Station banner must be compact <=160px');
  });

  it('loads Fraunces font and Google Identity Services script in index.html', () => {
    const html = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf-8');
    assert.ok(html.includes('family=Fraunces'), 'index.html must load Fraunces font');
    assert.ok(html.includes('https://accounts.google.com/gsi/client'), 'index.html must include GIS script');
  });

  it('precaches hashed build assets via dist/precache-manifest.json and sw.js v5', () => {
    const sw = fs.readFileSync(path.join(repoRoot, 'public/sw.js'), 'utf-8');
    assert.ok(/miorita-cache-v([6-9]|\d{2,})/.test(sw), 'SW cache version must be bumped to >= v6');
    assert.ok(sw.includes("event.request.mode === 'navigate'"), 'SW must use network-first for HTML navigations');
    assert.ok(sw.includes('/precache-manifest.json'), 'SW install must fetch /precache-manifest.json');

    const manifestPath = path.join(repoRoot, 'dist/precache-manifest.json');
    if (fs.existsSync(manifestPath)) {
      const assets = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
      assert.ok(Array.isArray(assets) && assets.length >= 2, 'Build precache manifest must list JS & CSS bundles');
      assert.ok(assets.some((a: string) => a.startsWith('/assets/') && a.endsWith('.js')));
      assert.ok(assets.some((a: string) => a.startsWith('/assets/') && a.endsWith('.css')));
    }
  });

  it('contains zero unreferenced duplicate moodboard/sheet JPGs in public/art/', () => {
    const artFiles = fs.readdirSync(path.join(repoRoot, 'public/art'));
    const dupes = artFiles.filter((f) => /miorita_(mascot_sheet|moodboard_)/.test(f));
    assert.deepStrictEqual(dupes, [], `Found unreferenced duplicate art files: ${dupes.join(', ')}`);
  });
});

describe('Final Hardening — All P1/P2 Gaps Closed', () => {
  const repoRoot = process.cwd();

  it('escapes brandChildTarget in main.ts, destroys SyncStatusBadge on re-init, and routes score through MioritaDB.saveRug', () => {
    const mainTs = fs.readFileSync(path.join(repoRoot, 'src/main.ts'), 'utf-8');
    assert.ok(mainTs.includes('Pentru ${escapeHtml(activeChild.name)}</span>'), 'brandChildTarget must escape activeChild.name');
    assert.ok(mainTs.includes('document.title = `Miorița — Pentru ${activeChild.name}`;'), 'document.title must not double-escape');
    assert.ok(mainTs.includes('activeSyncBadge?.destroy()'), 'initApp must destroy previous SyncStatusBadge');
    assert.ok(mainTs.includes('MioritaDB.saveRug('), 'updateScore must persist rug stitches via MioritaDB.saveRug');
  });

  it('wires all 9 grammar practice stations to recordSrsAttempt() and MioritaDB.recordAttempt()', () => {
    const stations = [
      'gradinaCuGenuri.ts',
      'podulCui.ts',
      'vanatorulDeEnglezisme.ts',
      'moaraCuArticole.ts',
      'potecaLuiSa.ts',
      'fantanaPosesivelor.ts',
      'targulDeNumere.ts',
      'ecoulDinMunte.ts',
      'atelierulDeCulori.ts',
    ];
    for (const file of stations) {
      const src = fs.readFileSync(path.join(repoRoot, 'src/stations', file), 'utf-8');
      assert.ok(src.includes('recordSrsAttempt('), `${file} must call recordSrsAttempt`);
      assert.ok(src.includes('MioritaDB.recordAttempt('), `${file} must call MioritaDB.recordAttempt`);
    }
  });

  it('personalizes live AI system prompt with dynamic childName and removes punitive red wrong-answer tints', () => {
    const promptAna = buildMioritaSystemPrompt('Ana');
    assert.ok(promptAna.includes('Ana'), 'System prompt must address active child Ana');
    assert.ok(!promptAna.includes('Tudor'), 'System prompt must not hardcode Tudor for sibling profiles');

    const tutorSrc = fs.readFileSync(path.join(repoRoot, 'src/stations/tutoreAgentic.ts'), 'utf-8');
    assert.ok(!tutorSrc.includes('#C0292B') && !tutorSrc.includes('#FDE8E8'), 'TutoreAgentic must not flash red on wrong answers');
    const ecouSrc = fs.readFileSync(path.join(repoRoot, 'src/stations/ecoulDinMunte.ts'), 'utf-8');
    const culoriSrc = fs.readFileSync(path.join(repoRoot, 'src/stations/atelierulDeCulori.ts'), 'utf-8');
    assert.ok(!ecouSrc.includes('#FFEBEE') && !culoriSrc.includes('#FFEBEE'), 'Practice stations must use warm amber, not red, on retries');
  });

  it('ships PNG PWA icons, neutral manifest, >=48px inline modal buttons, D1 rate_limits migration, and zero legacy dead files', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, 'public/manifest.json'), 'utf-8'));
    assert.ok(!String(manifest.description).includes('Tudor'), 'Manifest description must be child-neutral');
    assert.ok(manifest.icons.some((i: any) => i.src === '/art/icon-192.png' && i.type === 'image/png'));
    assert.ok(manifest.icons.some((i: any) => i.src === '/art/icon-512.png' && i.type === 'image/png'));
    assert.ok(fs.existsSync(path.join(repoRoot, 'public/art/icon-192.png')));
    assert.ok(fs.existsSync(path.join(repoRoot, 'public/art/icon-512.png')));
    assert.ok(fs.existsSync(path.join(repoRoot, 'migrations/0002_rate_limits.sql')));

    assert.strictEqual(fs.existsSync(path.join(repoRoot, 'prototype.html')), false, 'Legacy prototype.html must be removed');
    assert.strictEqual(fs.existsSync(path.join(repoRoot, 'review.html')), false, 'Legacy review.html must be removed');
    assert.strictEqual(fs.existsSync(path.join(repoRoot, 'src/motifs/bannerResolver.ts')), false, 'Orphan bannerResolver.ts must be removed');

    const famSrc = fs.readFileSync(path.join(repoRoot, 'src/components/familyModal.ts'), 'utf-8');
    const caietSrc = fs.readFileSync(path.join(repoRoot, 'src/components/caietulLuiTata.ts'), 'utf-8');
    assert.ok(!famSrc.includes('width: 36px; height: 36px'), 'FamilyModal close button must be >=48px');
    assert.ok(!caietSrc.includes('width: 36px; height: 36px'), 'Caiet close button must be >=48px');
  });
});
