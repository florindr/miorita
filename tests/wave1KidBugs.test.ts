import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { CALQUE_BANK } from '../src/content/calqueBank';
import { YEAR_SYLLABUS_96_LESSONS } from '../src/content/yearSyllabus';
import { CUMULATIVE_NUGGET_LADDER } from '../src/storage/grammarProficiencyStore';
import { GEMINI_MODELS, MIORITA_AGENTIC_SYSTEM_PROMPT, MioritaTutorProxy } from '../src/ai/mioritaTutorProxy';
import { sound } from '../src/audio/synth';
import { NEURAL_AUDIO_MANIFEST } from '../src/audio/audioManifest';
import { QUEST_SETS } from '../src/content/questSets';
import { escapeHtml } from '../src/utils/html';

const REPO_ROOT = path.resolve(process.cwd());

describe('Wave 1 — Kid-Facing Learning Blockers & Romanian Grammar Accuracy', () => {
  it('every CALQUE_BANK item has its exact authenticRom selectable in options', () => {
    assert.ok(CALQUE_BANK.length >= 36, `Expected >= 36 calque items, got ${CALQUE_BANK.length}`);
    for (const item of CALQUE_BANK) {
      assert.ok(
        item.options.includes(item.authenticRom),
        `CALQUE_BANK item ${item.id} has authenticRom="${item.authenticRom}" missing from options=${JSON.stringify(item.options)}`
      );
    }
  });

  it('atelierulDeCulori ORD-02 has selectable authenticRom matching its option', () => {
    const src = fs.readFileSync(path.join(REPO_ROOT, 'src/stations/atelierulDeCulori.ts'), 'utf-8');
    assert.ok(src.includes("authenticRom: 'casa frumoasă'"), 'ORD-02 should use authenticRom: casa frumoasă');
    assert.ok(src.includes("options: ['casa frumoasă', 'frumoasă casa', 'frumosul casă']"), 'ORD-02 options mismatch');
    assert.ok(src.includes('renderRoundComplete'), 'atelierulDeCulori should have a round completion screen');
  });

  it('eliminates ungrammatical double-articulated possessives across stations, syllabus, tutor prompt, and grammar store', () => {
    const forbidden = [
      'colegii ai mei',
      'jucăriile ale mele',
      'prietenii ai mei',
      'jocurile ale lor',
      'cartea a mea',
    ];

    const filesToCheck = [
      'src/stations/fantanaPosesivelor.ts',
      'src/content/yearSyllabus.ts',
      'src/ai/mioritaTutorProxy.ts',
      'src/storage/grammarProficiencyStore.ts',
      'src/audio/synth.ts',
    ];

    for (const rel of filesToCheck) {
      const content = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf-8').toLowerCase();
      for (const bad of forbidden) {
        assert.ok(!content.includes(bad), `Found ungrammatical "${bad}" in ${rel}`);
      }
    }

    // Verify yearSyllabus and Nugget 10 contain valid indefinite possessives
    const syllabusStr = JSON.stringify(YEAR_SYLLABUS_96_LESSONS).toLowerCase();
    assert.ok(syllabusStr.includes('niște jucării ale mele'));
    assert.ok(syllabusStr.includes('niște prieteni ai mei'));
    assert.ok(syllabusStr.includes('niște jocuri ale lor'));

    const nugget10 = CUMULATIVE_NUGGET_LADDER.find((n) => n.nuggetIndex === 10);
    assert.ok(nugget10, 'Nugget 10 should exist');
    const gpSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/storage/grammarProficiencyStore.ts'), 'utf-8').toLowerCase();
    assert.ok(gpSrc.includes('o carte a mea'));
    assert.ok(!MIORITA_AGENTIC_SYSTEM_PROMPT.toLowerCase().includes('colegii ai mei'));
  });

  it('audio lookup uses exact match only — single words never hijack unrelated multi-word MP3s, and fixed possessives + calques are covered', () => {
    assert.equal(sound.getMatchingAudioClip('pe masă'), '/audio/art_pe_masa.mp3');
    assert.notEqual(sound.getMatchingAudioClip('masă'), '/audio/art_pe_masa.mp3');
    assert.equal(sound.hasRecordedAudio('roșie'), false);
    assert.equal(sound.hasRecordedAudio('colegii ai mei'), false);
    assert.equal(sound.hasRecordedAudio('jucăriile ale mele'), false);
    assert.equal(sound.hasRecordedAudio('niște colegi ai mei'), true);
    assert.equal(sound.hasRecordedAudio('niște jucării ale mele'), true);
    assert.equal(sound.hasRecordedAudio('un câine al tău'), true);
    for (const item of CALQUE_BANK) {
      assert.equal(sound.hasRecordedAudio(item.authenticRom), true, `Missing neural audio for calque ${item.id}: ${item.authenticRom}`);
    }
    for (const set of QUEST_SETS) {
      for (const q of set.questions) {
        assert.equal(sound.hasRecordedAudio(q.authenticRom), true, `Missing neural audio for quest ${q.id}: ${q.authenticRom}`);
      }
    }
    const entries = Object.entries(NEURAL_AUDIO_MANIFEST);
    assert.ok(entries.length >= 500, `Expected >= 500 manifest entries, got ${entries.length}`);
    for (const [phrase, relUrl] of entries) {
      const fullPath = path.join(REPO_ROOT, 'public', relUrl.replace(/^\//, ''));
      assert.ok(fs.existsSync(fullPath), `Missing MP3 file on disk for "${phrase}": ${relUrl}`);
      assert.ok(fs.statSync(fullPath).size > 200, `Empty/corrupt MP3 file: ${relUrl}`);
    }
  });

  it('Gemini tutor proxy uses real 2.5/2.0 models and passes API key via x-goog-api-key header', async () => {
    assert.ok(GEMINI_MODELS.includes('gemini-2.5-flash-lite'));
    assert.ok(GEMINI_MODELS.every((m) => !m.includes('3.5') && !m.includes('3.0')));

    const origFetch = globalThis.fetch;
    let capturedUrl = '';
    let capturedHeaders: Record<string, string> = {};
    try {
      globalThis.fetch = (async (input: any, init?: any) => {
        capturedUrl = String(input);
        capturedHeaders = (init?.headers || {}) as Record<string, string>;
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        replyRo: 'Bravo, Tudor!',
                        socraticHintRo: 'Spunem am 8 ani.',
                        englishBridgeEn: 'Romanian uses "I have 8 years".',
                        detectedErrorCategory: null,
                        correctionObserved: null,
                        mood: 'celebrating',
                        voiceFeedbackRo: 'Bravo!',
                        suggestedNextPromptRo: 'Hai mai departe!',
                        lessonPhaseHint: 'wrap_up',
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as any;

      const res = await MioritaTutorProxy.handleChatTurn(
        { messages: [{ role: 'user', text: 'Eu am 8 ani!' }] },
        'test-secret-api-key'
      );
      assert.equal(res.status, 200);
      assert.ok(!capturedUrl.includes('key='), `API key must NOT be in URL query string: ${capturedUrl}`);
      assert.equal(capturedHeaders['x-goog-api-key'], 'test-secret-api-key');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('escapeHtml neutralizes HTML and attribute XSS payloads', () => {
    const payload = `<img src=x onerror="alert('xss')">&`;
    const escaped = escapeHtml(payload);
    assert.equal(escaped, '&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;&amp;');
  });

  it('CSS tokens, viewport zoom, reduced motion, positive pedagogy, and feminine genitive fixes are in place', () => {
    const tokens = fs.readFileSync(path.join(REPO_ROOT, 'src/styles/tokens.css'), 'utf-8');
    assert.ok(tokens.includes('--ie-red:'), '--ie-red token must be defined');

    const indexHtml = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf-8');
    assert.ok(!indexHtml.includes('user-scalable=no'), 'Viewport must allow pinch-to-zoom');
    assert.ok(!indexHtml.includes('maximum-scale=1.0'), 'Viewport must allow zoom > 1.0');

    const mainCss = fs.readFileSync(path.join(REPO_ROOT, 'src/styles/main.css'), 'utf-8');
    assert.ok(mainCss.includes('prefers-reduced-motion'), 'main.css must support prefers-reduced-motion');

    const ecou = fs.readFileSync(path.join(REPO_ROOT, 'src/stations/ecoulDinMunte.ts'), 'utf-8');
    assert.ok(!ecou.includes('Fără ecou (greșit)'), 'ecoulDinMunte must not display ungrammatical red badge');

    const casa = fs.readFileSync(path.join(REPO_ROOT, 'src/components/casaGramaticii.ts'), 'utf-8');
    assert.ok(casa.includes("${isCorrect ? 'disabled' : ''}"), 'casaGramaticii should keep quiz buttons clickable after wrong answer');

    for (const rel of ['src/stations/gradinaCuGenuri.ts', 'src/stations/podulCui.ts']) {
      const s = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf-8');
      assert.ok(!s.includes('Sfatul lui Miorița'), `${rel} must use feminine genitive Sfatul Mioriței`);
    }

    const adaptiveStations = [
      'src/stations/gradinaCuGenuri.ts',
      'src/stations/podulCui.ts',
      'src/stations/moaraCuArticole.ts',
      'src/stations/potecaLuiSa.ts',
      'src/stations/targulDeNumere.ts',
      'src/stations/vanatorulDeEnglezisme.ts',
    ];
    for (const rel of adaptiveStations) {
      const s = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf-8').toLowerCase();
      assert.ok(!s.includes('coborâm la nivelul'), `${rel} must not contain punitive demotion message`);
      assert.ok(!s.includes('am coborât puțin pasul'), `${rel} must not contain punitive demotion message`);
    }
  });
});
