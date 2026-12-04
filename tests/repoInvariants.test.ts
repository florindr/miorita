import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function listFiles(dir: string, exts: string[]): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results.sort();
}

describe('Repo-Wide Bug-Class Invariants', () => {
  test('Class 1 (XSS): zero raw ${profile.name} or unescaped ${childName} in station/component HTML', () => {
    const files = [
      ...listFiles(path.join(ROOT, 'src', 'stations'), ['.ts']),
      ...listFiles(path.join(ROOT, 'src', 'components'), ['.ts']),
      path.join(ROOT, 'src', 'main.ts'),
    ];
    const violations: string[] = [];
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      const rel = path.relative(ROOT, file);
      const lines = text.split(/\r?\n/);
      const preEscapedChildName = /const\s+childName\s*=\s*(escapeHtml\(|this\.getActiveChildName\(\))/.test(text);
      lines.forEach((line, idx) => {
        if (line.includes('${profile.name}')) {
          violations.push(`${rel}:${idx + 1} raw \${profile.name}`);
        }
        if (line.includes('${activeChild.name}') && !line.includes('document.title')) {
          violations.push(`${rel}:${idx + 1} raw \${activeChild.name}`);
        }
        if (!preEscapedChildName && line.includes('${childName}') && !line.includes('escapeHtml(childName)')) {
          violations.push(`${rel}:${idx + 1} unescaped \${childName}`);
        }
      });
    }
    assert.deepEqual(violations, []);
  });

  test('Class 2 (Multi-Child): zero hardcoded "Tudor" in live tutor scenarios, manifest, or live AI prompt', () => {
    const liveFiles = [
      'src/content/tutorScenarios.ts',
      'src/ai/mioritaTutorProxy.ts',
      'public/manifest.json',
      'src/components/welcomeSplash.ts',
      'src/components/caietulLuiTata.ts',
    ];
    const violations: string[] = [];
    for (const rel of liveFiles) {
      const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      const lines = text.split(/\r?\n/);
      lines.forEach((line, idx) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
        const stripped = line.replace(/\btudorInput\b|'tudor'|prof_tudor|TudorTutorProgress|btnTudorFast|loginAsTudorGuest/g, '');
        if (/tudor/i.test(stripped)) {
          violations.push(`${rel}:${idx + 1}: ${trimmed.slice(0, 100)}`);
        }
      });
    }
    assert.deepEqual(violations, []);
  });

  test('Class 3 (Tablet Ergonomics): standalone buttons have >=48px floor and zero inline height < 48px', () => {
    const css = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'main.css'), 'utf8');
    assert.ok(
      css.includes('button:not(.inline-audio-halo):not(.color-coded-word-btn)'),
      'main.css must enforce >=48px touch-target floor on standalone buttons'
    );

    const files = listFiles(path.join(ROOT, 'src'), ['.ts']);
    const violations: string[] = [];
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      const rel = path.relative(ROOT, file);
      const matches = text.matchAll(/<button\b[^>]*style="([^"]*)"[^>]*>/gs);
      for (const m of matches) {
        const style = m[1];
        const h = style.match(/(?:^|;|\s)height\s*:\s*(\d+)px/);
        if (h && Number(h[1]) < 48) {
          violations.push(`${rel}: inline button height ${h[1]}px < 48px`);
        }
      }
    }
    assert.deepEqual(violations, []);
  });

  test('Class 4 (Non-Punitive UX): zero punitive red error fills in stations or quiz .wrong CSS', () => {
    const stationFiles = listFiles(path.join(ROOT, 'src', 'stations'), ['.ts']);
    const violations: string[] = [];
    const punitiveRed = /#FDE8E8|#FFEBEE|#C0292B|#D32F2F|#E53935|#ef4444|#dc2626/i;
    for (const file of stationFiles) {
      const text = fs.readFileSync(file, 'utf8');
      const rel = path.relative(ROOT, file);
      text.split(/\r?\n/).forEach((line, idx) => {
        if (punitiveRed.test(line)) {
          violations.push(`${rel}:${idx + 1}: ${line.trim()}`);
        }
      });
    }
    const css = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'main.css'), 'utf8');
    const wrongBlock = css.match(/\.grammar-quiz-option-btn\.wrong\s*\{[^}]*\}/s)?.[0] || '';
    assert.ok(!punitiveRed.test(wrongBlock), '.grammar-quiz-option-btn.wrong must use warm amber, not red');
    assert.deepEqual(violations, []);
  });

  test('Class 5 (Lifecycle): all 12 stations, SyncEngine, SyncStatusBadge, and MioritaHud expose destroy()', () => {
    const stationFiles = listFiles(path.join(ROOT, 'src', 'stations'), ['.ts']);
    assert.equal(stationFiles.length, 12);
    for (const file of stationFiles) {
      const text = fs.readFileSync(file, 'utf8');
      assert.ok(/\bdestroy\s*\(/.test(text), `${path.basename(file)} must expose destroy()`);
    }
    for (const rel of [
      'src/storage/syncEngine.ts',
      'src/components/syncStatusBadge.ts',
      'src/components/mioritaHud.ts',
    ]) {
      const text = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      assert.ok(/\bdestroy\s*\(/.test(text), `${rel} must expose destroy()`);
    }
    const mainTs = fs.readFileSync(path.join(ROOT, 'src', 'main.ts'), 'utf8');
    assert.ok(mainTs.includes('activeSyncBadge?.destroy()'));
    assert.ok(mainTs.includes('activeHud?.destroy()'));
    assert.ok(mainTs.includes('activeStationInstance?.destroy?.()'));
  });

  test('Class 6 (SRS & Persistence): all 10 practice/quest stations wire recordSrsAttempt + MioritaDB.recordAttempt', () => {
    const practiceStations = [
      'antrenamentulZilei.ts',
      'atelierulDeCulori.ts',
      'ecoulDinMunte.ts',
      'fantanaPosesivelor.ts',
      'gradinaCuGenuri.ts',
      'moaraCuArticole.ts',
      'podulCui.ts',
      'potecaLuiSa.ts',
      'targulDeNumere.ts',
      'vanatorulDeEnglezisme.ts',
    ];
    for (const name of practiceStations) {
      const text = fs.readFileSync(path.join(ROOT, 'src', 'stations', name), 'utf8');
      assert.ok(text.includes('recordSrsAttempt('), `${name} missing recordSrsAttempt()`);
      assert.ok(text.includes('MioritaDB.recordAttempt('), `${name} missing MioritaDB.recordAttempt()`);
    }
  });

  test('Class 7 (Edge Security): all functions/api routes export CORS preflight and never use in-memory-only rate limits or default PIN 1234', () => {
    const apiFiles = listFiles(path.join(ROOT, 'functions', 'api'), ['.ts']).filter(
      (f) => path.basename(f) !== '_db.ts'
    );
    assert.ok(apiFiles.length >= 6);
    for (const file of apiFiles) {
      const text = fs.readFileSync(file, 'utf8');
      const rel = path.relative(ROOT, file);
      assert.ok(text.includes('onRequestOptions'), `${rel} must export onRequestOptions`);
      assert.ok(!/\bcheckRateLimit\(/.test(text), `${rel} must use checkRateLimitDurable, not in-memory checkRateLimit`);
      assert.ok(!/hashSecret\(['"]1234['"]\)/.test(text), `${rel} must never assign default PIN 1234`);
    }
  });

  test('Class 8 & 9 (Diacritics, Assets & Hygiene): zero cedilla ş/ţ outside STT folding and zero broken /art/ refs', () => {
    const codeFiles = [
      ...listFiles(path.join(ROOT, 'src'), ['.ts']),
      ...listFiles(path.join(ROOT, 'functions'), ['.ts']),
      ...listFiles(path.join(ROOT, 'content'), ['.json']),
    ];
    const cedillaViolations: string[] = [];
    for (const file of codeFiles) {
      const rel = path.relative(ROOT, file).replace(/\\/g, '/');
      if (rel === 'src/audio/voiceRecognizer.ts') continue;
      const text = fs.readFileSync(file, 'utf8');
      if (/[şţŞŢ]/.test(text)) {
        cedillaViolations.push(rel);
      }
    }
    assert.deepEqual(cedillaViolations, []);

    const artCheckedFiles = [
      ...listFiles(path.join(ROOT, 'src'), ['.ts', '.css']),
      path.join(ROOT, 'index.html'),
      path.join(ROOT, 'public', 'manifest.json'),
      path.join(ROOT, 'public', 'sw.js'),
    ];
    const missingArt: string[] = [];
    for (const file of artCheckedFiles) {
      const text = fs.readFileSync(file, 'utf8');
      for (const m of text.matchAll(/(\/art\/[A-Za-z0-9_.\-/]+)/g)) {
        const ref = m[1];
        const disk = path.join(ROOT, 'public', ref.replace(/^\//, ''));
        if (!fs.existsSync(disk)) {
          missingArt.push(`${path.relative(ROOT, file)} -> ${ref}`);
        }
      }
    }
    assert.deepEqual(missingArt, []);
  });

  test('Class 10 (Romanian UI Clarity): zero jargon or clunky calques in visible UI copy', () => {
    const uiFiles = [
      ...listFiles(path.join(ROOT, 'src', 'components'), ['.ts']),
      ...listFiles(path.join(ROOT, 'src', 'stations'), ['.ts']),
      path.join(ROOT, 'src', 'main.ts'),
      path.join(ROOT, 'src', 'storage', 'grammarProficiencyStore.ts'),
    ];
    const awkward = /(Pepit[aăe]|Planul Agentic|Miorița AI|Configurează Copilul|Rond Încheiat|Scor Rond|Rond Nou|Reia Acest Rond|Ochiuri:|& Recast)/i;
    const violations: string[] = [];
    for (const file of uiFiles) {
      const rel = path.relative(ROOT, file);
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
        if (awkward.test(line)) {
          violations.push(`${rel}:${idx + 1}: ${trimmed.slice(0, 100)}`);
        }
      });
    }
    assert.deepEqual(violations, []);
  });
});
