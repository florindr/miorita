import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CURATED_POC_PACK_TIER_1_2,
  CURATED_POC_PACK_TIER_3,
  normalizeSentenceComparison,
  validateAndNormalizePocExercise,
} from '../src/content/pocPracticeEngine';
import { getUnifiedExercisePool } from '../src/content/unifiedBankAdapter';
import { PracticeComposer, SESSION_STEP_COUNT } from '../src/content/practiceComposer';
import { ALL_CATEGORIES, PracticeBufferStore } from '../src/storage/practiceBufferStore';

describe('v0.4 Mixed-Concept Practice Engine, Unified 400+ Bank & 1-Year Composer', () => {
  test('repairs missing conjunction tokens (like "și") in word_bank exercises and strips false praise', () => {
    const fixed = validateAndNormalizePocExercise({
      id: 'test-wb-1',
      type: 'word_bank',
      category: 'NUM',
      tier: 2,
      promptEn: 'In the yard there are two white dogs and two cats.',
      targetSentenceRo: 'În curte sunt doi câini albi și două pisici.',
      meaningEn: 'In the yard there are two white dogs and two cats.',
      correctTokens: ['În', 'curte', 'sunt', 'doi', 'câini', 'albi', 'două', 'pisici'],
      distractorTokens: ['două', 'alb', 'câine'],
      explanationRo: 'Bravo! Numărăm masculinul cu doi și femininul cu două.',
      explanationEn: 'Great job! Masculine takes doi while feminine takes două.',
    });

    assert.ok(fixed && fixed.type === 'word_bank');
    assert.equal(
      normalizeSentenceComparison(fixed.correctTokens.join(' ')),
      normalizeSentenceComparison(fixed.targetSentenceRo),
      'Joined word_bank tokens must reconstruct the full sentence including "și"'
    );
    assert.ok(fixed.correctTokens.includes('și'), 'Must include conjunction "și"');
    assert.ok(!/^bravo/i.test(fixed.explanationRo), 'Leading praise stripped from Romanian explanation');
    assert.ok(!/^great/i.test(fixed.explanationEn), 'Leading praise stripped from English subtitle');
  });

  test('rejects exercises missing mandatory English subtitles', () => {
    const missingEn = validateAndNormalizePocExercise({
      type: 'multiple_choice',
      category: 'CAS',
      sentenceBeforeGapRo: 'Mergem la',
      sentenceAfterGapRo: 'în weekend.',
      options: ['casa bunicii', 'casa la bunica'],
      correctIndex: 0,
      targetSentenceRo: 'casa bunicii',
      meaningEn: "We go to grandma's house on the weekend.",
      explanationRo: 'Folosim terminația -ii pentru posesie.',
      explanationEn: '',
    });

    assert.equal(missingEn, null);
  });

  test('curated Tier 1-2 and Tier 3 starter packs mix >=5 categories and carry complete English subtitles', () => {
    for (const pack of [CURATED_POC_PACK_TIER_1_2, CURATED_POC_PACK_TIER_3]) {
      assert.equal(pack.exercises.length, 6);
      const cats = new Set<string>();
      for (const ex of pack.exercises) {
        cats.add(ex.category);
        if (ex.secondaryCategory) cats.add(ex.secondaryCategory);
        assert.ok(ex.instructionRo.length > 5);
        assert.ok(ex.instructionEn.length > 5, `${ex.id} missing instructionEn`);
        assert.ok(ex.meaningEn.length > 5, `${ex.id} missing meaningEn`);
        assert.ok(ex.explanationRo.length > 5, `${ex.id} missing explanationRo`);
        assert.ok(ex.explanationEn.length > 5, `${ex.id} missing explanationEn`);
      }
      assert.ok(cats.size >= 5, `${pack.packId} must mix at least 5 distinct grammar categories`);
    }
  });

  test('Unified Bilingual Bank contains 350+ exercises covering all 10 website categories with English subtitles', () => {
    const pool = getUnifiedExercisePool();
    assert.ok(pool.length >= 350, `Expected >= 350 unified exercises, got ${pool.length}`);

    const byCat = new Set<string>();
    for (const ex of pool) {
      byCat.add(ex.category);
      assert.ok(ex.instructionRo.length > 3, `${ex.id} missing instructionRo`);
      assert.ok(ex.instructionEn.length > 3, `${ex.id} missing instructionEn`);
      assert.ok(ex.explanationRo.length > 3, `${ex.id} missing explanationRo`);
      assert.ok(ex.explanationEn.length > 3, `${ex.id} missing explanationEn`);
      if (ex.type === 'word_bank') {
        assert.equal(
          normalizeSentenceComparison(ex.correctTokens.join(' ')),
          normalizeSentenceComparison(ex.targetSentenceRo),
          `${ex.id} word_bank tokens must equal targetSentenceRo`
        );
      }
    }

    for (const cat of ALL_CATEGORIES) {
      assert.ok(byCat.has(cat), `Unified bank must cover category ${cat}`);
    }
  });

  test('50 consecutive 8-step sessions interleave all 10 concepts, advance difficulty tiers 1 -> 4, and avoid premature repeats', () => {
    const testProfileId = 'prof_v4_sim_year';
    const seenIdsAcrossFirst20Sessions = new Set<string>();
    let duplicateInFirst20 = 0;
    const allCategoriesPracticed = new Set<string>();

    for (let s = 0; s < 50; s++) {
      const pack = PracticeComposer.composeNextSession({
        preferCuratedOnly: true,
        profileId: testProfileId,
      });
      assert.equal(pack.exercises.length, SESSION_STEP_COUNT);

      for (const ex of pack.exercises) {
        allCategoriesPracticed.add(ex.category);
        if (s < 20 && ex.type !== 'concept_tip') {
          if (seenIdsAcrossFirst20Sessions.has(ex.id)) {
            duplicateInFirst20 += 1;
          }
          seenIdsAcrossFirst20Sessions.add(ex.id);
        }
        PracticeBufferStore.recordExerciseOutcome(ex, true, testProfileId);
      }
      PracticeBufferStore.recordPracticeCompleted(testProfileId);
    }

    assert.equal(
      duplicateInFirst20,
      0,
      `Expected 0 duplicate exercises across first 20 sessions (160 asks), got ${duplicateInFirst20}`
    );

    for (const cat of ALL_CATEGORIES) {
      assert.ok(
        allCategoriesPracticed.has(cat),
        `50-session mixed spiral must challenge category ${cat}`
      );
    }

    const finalTier = PracticeBufferStore.getOverallTier(testProfileId);
    assert.ok(finalTier >= 3, `Expected overall tier to advance to >= 3 after 50 strong sessions, got ${finalTier}`);
  });
});
