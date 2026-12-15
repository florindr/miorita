// src/content/practiceComposer.ts — 1-Year (12-Unit / 120+ Practice) Mixed-Concept Session Composer
// Composes bounded 8-step Duolingo-style practices interleaving all 10 website concepts:
//   ~40% Active Unit Frontier · ~40% Cross-Website 7-Box SRS & Interleaved Review · ~20% Caiet Home Slips
// Scales difficulty smoothly across Levels 1 -> 2 -> 3 -> 4 with rolling 220-item anti-repeat protection.

import { getCaietEntries } from '../components/caietulLuiTata';
import { getDueCards } from '../storage/srs';
import {
  ALL_CATEGORIES,
  PracticeBufferStore,
  computeExerciseHash,
} from '../storage/practiceBufferStore';
import {
  normalizeRomanianDiacritics,
  type PocCategoryCode,
  type PocDifficultyTier,
  type PocExercise,
  type PocPracticePack,
  type SpotTheTrapPocExercise,
} from './pocPracticeEngine';
import { UNIT_CONCEPT_TIPS, getUnifiedExercisePool } from './unifiedBankAdapter';

export interface YearUnitSpec {
  unitNumber: number; // 1 to 12 (10 practices per unit = 120 core practices/year)
  titleRo: string;
  titleEn: string;
  baseTier: PocDifficultyTier;
  focusCategories: PocCategoryCode[];
  parolaDeCinaRo: string;
  parolaDeCinaEn: string;
}

export const YEAR_UNITS: YearUnitSpec[] = [
  {
    unitNumber: 1,
    titleRo: 'Unitatea 1 · Pășunea Genurilor',
    titleEn: 'Unit 1 · Gender & Counting Basics',
    baseTier: 1,
    focusCategories: ['GEN', 'NUM', 'CLQ'],
    parolaDeCinaRo: 'La stână sunt un câine și doi berbeci voinici!',
    parolaDeCinaEn: 'At the sheepfold there is one dog and two strong rams!',
  },
  {
    unitNumber: 2,
    titleRo: 'Unitatea 2 · Vorba de Acasă',
    titleEn: 'Unit 2 · Natural Home Expressions',
    baseTier: 1,
    focusCategories: ['CLQ', 'GEN', 'ART'],
    parolaDeCinaRo: 'Am opt ani, mi-e foame și planul nostru are sens!',
    parolaDeCinaEn: 'I am eight years old, I am hungry, and our plan makes sense!',
  },
  {
    unitNumber: 3,
    titleRo: 'Unitatea 3 · Moara Cuvintelor',
    titleEn: 'Unit 3 · Definite Endings (-ul, -le, -a)',
    baseTier: 1,
    focusCategories: ['ART', 'ORD', 'GEN'],
    parolaDeCinaRo: 'Băiatul pune cartea interesantă pe masă!',
    parolaDeCinaEn: 'The boy puts the interesting book on the table!',
  },
  {
    unitNumber: 4,
    titleRo: 'Unitatea 4 · Podul Posesiei',
    titleEn: 'Unit 4 · Whose Is It? (-ii & -ului)',
    baseTier: 2,
    focusCategories: ['CAS', 'ART', 'CLQ'],
    parolaDeCinaRo: 'Bunica face gogoși calde în casa bunicii!',
    parolaDeCinaEn: "Grandma makes warm doughnuts in grandma's house!",
  },
  {
    unitNumber: 5,
    titleRo: 'Unitatea 5 · Puntea Acțiunilor',
    titleEn: 'Unit 5 · Connecting Verbs with "să"',
    baseTier: 2,
    focusCategories: ['SUB', 'CAS', 'CLQ'],
    parolaDeCinaRo: 'Pe teren vreau să joc fotbal cu prietenii!',
    parolaDeCinaEn: 'On the pitch I want to play football with my friends!',
  },
  {
    unitNumber: 6,
    titleRo: 'Unitatea 6 · Atelierul Culorilor',
    titleEn: 'Unit 6 · Adjective Agreement & Word Order',
    baseTier: 2,
    focusCategories: ['AGR', 'ORD', 'CAS'],
    parolaDeCinaRo: 'Am văzut o mașină roșie și doi câini albi!',
    parolaDeCinaEn: 'I saw a red car and two white dogs!',
  },
  {
    unitNumber: 7,
    titleRo: 'Unitatea 7 · Târgul Numerelor Mari',
    titleEn: 'Unit 7 · Numbers 20+ with "de"',
    baseTier: 3,
    focusCategories: ['NUM', 'AGR', 'SUB'],
    parolaDeCinaRo: 'Noi mâncăm douăzeci de mere dulci la bunica!',
    parolaDeCinaEn: 'We eat twenty sweet apples at grandma’s!',
  },
  {
    unitNumber: 8,
    titleRo: 'Unitatea 8 · Fântâna Posesivelor',
    titleEn: 'Unit 8 · Mastering al, a, ai, ale',
    baseTier: 3,
    focusCategories: ['POS', 'CAS', 'AGR'],
    parolaDeCinaRo: 'Un prieten al meu a citit două cărți ale mele!',
    parolaDeCinaEn: 'A friend of mine read two books of mine!',
  },
  {
    unitNumber: 9,
    titleRo: 'Unitatea 9 · Ecoul din Carpați',
    titleEn: 'Unit 9 · People with "pe" & Pronoun Echoes',
    baseTier: 3,
    focusCategories: ['CLI', 'SUB', 'CAS'],
    parolaDeCinaRo: 'L-am văzut pe tata și am ajutat-o pe bunica!',
    parolaDeCinaEn: 'I saw Dad and I helped grandma!',
  },
  {
    unitNumber: 10,
    titleRo: 'Unitatea 10 · Secretele Prepozițiilor',
    titleEn: 'Unit 10 · Fine Article & Preposition Contrasts',
    baseTier: 4,
    focusCategories: ['ART', 'POS', 'CLI'],
    parolaDeCinaRo: 'Am pus cartea fetei pe masa mare din bucătărie!',
    parolaDeCinaEn: "I put the girl's book on the big kitchen table!",
  },
  {
    unitNumber: 11,
    titleRo: 'Unitatea 11 · Timpul și Expresiile',
    titleEn: 'Unit 11 · Idiomatic Fluency & Verb Shifts',
    baseTier: 4,
    focusCategories: ['SUB', 'CLQ', 'NUM'],
    parolaDeCinaRo: 'Locuiesc aici de trei ani și abia aștept să te văd!',
    parolaDeCinaEn: "I've lived here for three years and I can't wait to see you!",
  },
  {
    unitNumber: 12,
    titleRo: 'Unitatea 12 · Marele Meșter al Satului',
    titleEn: 'Unit 12 · Full-Website Heritage Mastery',
    baseTier: 4,
    focusCategories: ['CAS', 'CLI', 'SUB', 'CLQ', 'POS'],
    parolaDeCinaRo: 'Vreau să-i dăruiesc mamei cele mai frumoase flori!',
    parolaDeCinaEn: 'I want to gift Mum the most beautiful flowers!',
  },
];

export const SESSION_STEP_COUNT = 8;

export function getUnitForPracticeCount(completedPractices: number): {
  unit: YearUnitSpec;
  practiceInUnit: number; // 1..10
  globalPracticeNumber: number; // 1..120+
} {
  const globalPracticeNumber = completedPractices + 1;
  const unitIdx = Math.min(YEAR_UNITS.length - 1, Math.floor(completedPractices / 10));
  const practiceInUnit = (completedPractices % 10) + 1;
  return {
    unit: YEAR_UNITS[unitIdx],
    practiceInUnit,
    globalPracticeNumber,
  };
}

function buildCaietExercises(): SpotTheTrapPocExercise[] {
  const entries = getCaietEntries().slice(0, 6);
  const validCats = new Set<string>(ALL_CATEGORIES);
  const items: SpotTheTrapPocExercise[] = [];

  entries.forEach((entry, idx) => {
    const said = normalizeRomanianDiacritics(entry.said || '');
    const correct = normalizeRomanianDiacritics(entry.correct || '');
    if (!said || !correct || said.toLowerCase() === correct.toLowerCase()) return;
    const cat = (validCats.has(entry.category) ? entry.category : 'CLQ') as PocCategoryCode;

    items.push({
      id: `caiet-live-${entry.id || idx}-${correct.slice(0, 12)}`,
      type: 'spot_the_trap',
      category: cat,
      tier: 2,
      source: 'curated',
      instructionRo: 'Din Caietul de acasă — alege forma românească naturală:',
      instructionEn: 'From your home notebook — pick the natural Romanian phrasing:',
      flawedQuoteRo: said,
      flawedLiteralEn: 'Slip heard recently in conversation',
      options: [correct, said],
      correctIndex: 0,
      targetSentenceRo: correct,
      meaningEn: 'Authentic Romanian phrasing practiced with family',
      explanationRo: `În loc de „${said}”, în română spunem natural: „${correct}”.`,
      explanationEn: `Instead of "${said}", natural Romanian uses "${correct}".`,
    });
  });

  return items;
}

export class PracticeComposer {
  /**
   * Composes a complete 8-step mixed Duolingo-style practice session in <5ms:
   * - Uses a pre-fetched live Gemini pack if available for the target tier, OR
   * - Mixes 40% Unit Frontier + 40% All-Website SRS Review + 20% Caiet/Weak Spots from the 400+ Unified Bank.
   */
  static composeNextSession(options?: {
    overrideTier?: PocDifficultyTier;
    preferCuratedOnly?: boolean;
    profileId?: string;
  }): PocPracticePack {
    const state = PracticeBufferStore.getState(options?.profileId);
    const { unit, practiceInUnit, globalPracticeNumber } = getUnitForPracticeCount(
      state.completedPractices
    );
    const effectiveTier =
      options?.overrideTier ||
      (Math.max(
        unit.baseTier,
        PracticeBufferStore.getOverallTier(options?.profileId)
      ) as PocDifficultyTier);

    const isFirstPracticeOfUnit = practiceInUnit === 1 && !options?.overrideTier;
    const unitTip = UNIT_CONCEPT_TIPS[unit.unitNumber];

    // 1. Check if a pre-fetched AI pack is ready in local buffer
    if (!options?.preferCuratedOnly) {
      const buffered = PracticeBufferStore.popPrefetchedPack(effectiveTier, options?.profileId);
      if (buffered && buffered.exercises.length >= 6) {
        let exercises = [...buffered.exercises];
        if (isFirstPracticeOfUnit && unitTip && exercises[0]?.type !== 'concept_tip') {
          exercises = [unitTip, ...exercises];
        }
        return {
          ...buffered,
          titleRo: `${unit.titleRo} · Practica ${practiceInUnit}/10`,
          subtitleEn: `${unit.titleEn} · Practice #${globalPracticeNumber}`,
          exercises: exercises.slice(0, SESSION_STEP_COUNT),
        };
      }
    }

    // 2. Deterministic 0ms Mixer across the 400+ Unified Bilingual Pool
    const pool = getUnifiedExercisePool();
    const seenSet = new Set(state.seenHashes);
    const chosen: PocExercise[] = [];
    const chosenIds = new Set<string>();
    const chosenSentences = new Set<string>();

    const tryPick = (
      candidates: PocExercise[],
      avoidSameTypeTwice = true,
      allowSeenFallback = false
    ): boolean => {
      const prevType1 = chosen[chosen.length - 1]?.type;
      const prevType2 = chosen[chosen.length - 2]?.type;
      const passes = allowSeenFallback
        ? (['unseen_varied', 'unseen_any', 'fallback_any'] as const)
        : (['unseen_varied', 'unseen_any'] as const);

      for (const pass of passes) {
        for (const ex of candidates) {
          if (chosenIds.has(ex.id)) continue;
          const hash = computeExerciseHash(ex);
          if (chosenSentences.has(hash)) continue;

          const isSeen = seenSet.has(`id:${ex.id}`) || seenSet.has(hash);
          if (pass !== 'fallback_any' && isSeen) continue;

          if (
            pass === 'unseen_varied' &&
            avoidSameTypeTwice &&
            prevType1 === ex.type &&
            prevType2 === ex.type
          ) {
            continue;
          }

          chosen.push(ex);
          chosenIds.add(ex.id);
          chosenSentences.add(hash);
          return true;
        }
      }
      return false;
    };

    const matchesTierWindow = (exTier: PocDifficultyTier, target: PocDifficultyTier): boolean =>
      Math.abs(exTier - target) <= 1;

    // Step 1: 15-second Concept Spotlight on the first practice of each Unit (or Practice #1)
    if (isFirstPracticeOfUnit && unitTip) {
      chosen.push(unitTip);
      chosenIds.add(unitTip.id);
      chosenSentences.add(computeExerciseHash(unitTip));
    }

    // Slot Group A (~20% = 1 item): Personal Home Slips from Caietul lui Tata
    const caietDrills = buildCaietExercises();
    if (caietDrills.length > 0) {
      tryPick(caietDrills, false);
    }

    // Prioritize interactive Word-Bank & Match-Pairs so every session feels tactile like Duolingo!
    const wordBanksAtTier = pool.filter(
      (e) => e.type === 'word_bank' && matchesTierWindow(e.tier, effectiveTier)
    );
    tryPick(wordBanksAtTier);

    // Slot Group B (~40% = 3 items): Active Unit Frontier Categories at target tier
    for (const focusCat of unit.focusCategories) {
      if (chosen.length >= 5) break;
      const catTier = options?.overrideTier || state.categoryMastery[focusCat]?.tier || effectiveTier;
      const exactCatPool = pool.filter(
        (e) =>
          (e.category === focusCat || e.secondaryCategory === focusCat) &&
          matchesTierWindow(e.tier, catTier)
      );
      // Prefer varied mechanics (word_bank / spot_the_trap / multiple_choice)
      const sorted = [...exactCatPool].sort((a, b) => {
        const scoreType = (t: PocExercise['type']) =>
          t === 'word_bank' ? 0 : t === 'spot_the_trap' ? 1 : t === 'multiple_choice' ? 2 : 3;
        return Math.abs(a.tier - catTier) - Math.abs(b.tier - catTier) || scoreType(a.type) - scoreType(b.type);
      });
      tryPick(sorted);
    }

    // Slot Group C (~40% = 3-4 items): Cross-Website SRS Due Cards & Interleaved Categories!
    const dueCards = getDueCards();
    for (const card of dueCards) {
      if (chosen.length >= SESSION_STEP_COUNT - 1) break;
      const srsMatches = pool.filter(
        (e) => e.id.includes(card.id) || e.category === (card.category as PocCategoryCode)
      );
      tryPick(srsMatches);
    }

    // Sample across ALL OTHER website categories (sorted by lowest attempts / lowest tier so nothing gets neglected!)
    const coveredCats = new Set(chosen.map((c) => c.category));
    const remainingCats = [...ALL_CATEGORIES]
      .filter((c) => !coveredCats.has(c))
      .sort(
        (a, b) =>
          state.categoryMastery[a].totalAttempts - state.categoryMastery[b].totalAttempts ||
          state.categoryMastery[a].tier - state.categoryMastery[b].tier
      );

    for (const revCat of remainingCats) {
      if (chosen.length >= SESSION_STEP_COUNT - 1) break;
      const revTier = options?.overrideTier || state.categoryMastery[revCat]?.tier || effectiveTier;
      const revPool = pool.filter(
        (e) => e.category === revCat && matchesTierWindow(e.tier, revTier)
      );
      tryPick(revPool);
    }

    // Finish with 1 Match-Pairs sprint as the energetic final step (Step 8)!
    if (!chosen.some((c) => c.type === 'match_pairs')) {
      const pairsPool = pool.filter(
        (e) => e.type === 'match_pairs' && matchesTierWindow(e.tier, effectiveTier)
      );
      tryPick(pairsPool, false);
    }

    // Fill any remaining slots up to SESSION_STEP_COUNT (8): first unseen at tier, then unseen anywhere in pool, then seen fallback
    const generalAtTier = pool.filter((e) => matchesTierWindow(e.tier, effectiveTier));
    while (chosen.length < SESSION_STEP_COUNT) {
      if (tryPick(generalAtTier, true, false)) continue;
      if (tryPick(pool, true, false)) continue;
      if (!tryPick(pool, false, true)) break;
    }

    return {
      packId: `composed-u${unit.unitNumber}-p${globalPracticeNumber}-${Date.now()}`,
      titleRo: `${unit.titleRo} · Practica ${practiceInUnit}/10`,
      subtitleEn: `${unit.titleEn} · Practice #${globalPracticeNumber} (8 mixed challenges)`,
      tier: effectiveTier,
      source: 'curated',
      parolaDeCinaRo: unit.parolaDeCinaRo,
      parolaDeCinaEn: unit.parolaDeCinaEn,
      exercises: chosen.slice(0, SESSION_STEP_COUNT),
    };
  }
}
