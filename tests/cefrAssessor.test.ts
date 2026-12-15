import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CefrAssessorStore,
  COMPREHENSION_POOL,
  DISCOURSE_TENSES_POOL,
  GRAMMAR_STAIRCASE_POOL,
  PRODUCTION_PROMPTS,
  evaluateProductionDeterministically,
} from '../src/content/cefrAssessorEngine';
import { SIDEBAR_ITEMS } from '../src/components/sidebarNav';
import { PracticeBufferStore } from '../src/storage/practiceBufferStore';

describe('v0.5 Dedicated CEFR Youth B1 Heritage Assessor', () => {
  test('exposes dedicated Nivelul meu (CEFR) item in primary SidebarNav menu', () => {
    const cefrNav = SIDEBAR_ITEMS.find((item) => item.id === 'evaluare_cefr');
    assert.ok(cefrNav, 'SidebarNav must include dedicated evaluare_cefr item');
    assert.equal(cefrNav.group, 'main');
    assert.ok(cefrNav.label.includes('CEFR'));
  });

  test('assessment pools cover A1+ through B1+ with valid options and bilingual instructions', () => {
    for (const q of [...COMPREHENSION_POOL, ...GRAMMAR_STAIRCASE_POOL, ...DISCOURSE_TENSES_POOL]) {
      assert.ok(q.options.length >= 3, `${q.id} must have >= 3 options`);
      assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length);
      assert.ok(q.instructionRo.length > 5 && q.instructionEn.length > 5);
    }
    assert.equal(PRODUCTION_PROMPTS.length, 2);
  });

  test('deterministic B1 production rubric distinguishes A1+ fragment, A2 calque, and B1 connected multi-tense output', () => {
    const fragment = evaluateProductionDeterministically('fotbal', ['reason']);
    assert.equal(fragment.band, 'A1+');

    const a2Calque = evaluateProductionDeterministically(
      'Eu sunt 8 ani și am mers la casa la bunica.',
      ['past', 'future']
    );
    assert.ok(a2Calque.numericScore <= 3, `Calque sentence should not earn B1, got ${a2Calque.band}`);

    const b1Strong = evaluateProductionDeterministically(
      'Weekendul trecut am jucat fotbal în parc cu prietenii mei, iar weekendul viitor o să mergem la munte pentru că ne place zăpada.',
      ['past', 'future']
    );
    assert.ok(
      b1Strong.band === 'B1' || b1Strong.band === 'B1+',
      `Connected past+future+reason sentence must earn B1/B1+, got ${b1Strong.band}`
    );
  });

  test('conservative B1 confirmation rule prevents over-claiming B1 when grammar is still A1+/A2, and calibrates PracticeBufferStore', () => {
    // Spiky profile: B1+ comprehension (5), but A1+/A2 grammar (1.6) -> must NOT confirm overall B1
    const spiky = CefrAssessorStore.computeFinalResult({
      comprehensionScores: [5, 5, 5],
      grammarScores: [1.5, 1.5, 2, 1.5, 1.5],
      discourseScores: [3, 3, 3, 3],
      missedCategories: ['CAS', 'CLI'],
      productionResults: [
        {
          promptId: 'p1',
          responseRo: 'Am jucat fotbal în curte.',
          evaluation: evaluateProductionDeterministically('Am jucat fotbal în curte.', ['past']),
        },
      ],
    });
    assert.equal(spiky.b1Confirmed, false);
    assert.equal(spiky.dimensionBands.comprehension, 'B1+');
    assert.equal(spiky.dimensionBands.grammar, 'A2');

    // Balanced B1 performance across all 4 dimensions -> confirms B1 and calibrates PracticeBufferStore to Tier 3!
    const solidB1 = CefrAssessorStore.computeFinalResult({
      comprehensionScores: [4.35, 4.35, 4.35],
      grammarScores: [4.35, 4.35, 4, 4, 4.35],
      discourseScores: [4, 4.35, 4, 4.35],
      missedCategories: ['POS'],
      productionResults: [
        {
          promptId: 'p1',
          responseRo:
            'Weekendul trecut am vizitat muzeul, iar mâine o să mergem la bunici pentru că este ziua lor.',
          evaluation: evaluateProductionDeterministically(
            'Weekendul trecut am vizitat muzeul, iar mâine o să mergem la bunici pentru că este ziua lor.',
            ['past', 'future']
          ),
        },
      ],
    });
    assert.equal(solidB1.b1Confirmed, true);
    assert.equal(solidB1.overallBand, 'B1');

    const testProf = 'prof_cefr_calib_test';
    CefrAssessorStore.calibratePracticeToAssessment(solidB1, testProf);
    const calibratedState = PracticeBufferStore.getState(testProf);
    assert.equal(calibratedState.categoryMastery.SUB.tier, 3);
    assert.equal(calibratedState.categoryMastery.POS.tier, 2, 'Missed category gets targeted Tier - 1');
    assert.ok(calibratedState.completedPractices >= 65);
  });
});
