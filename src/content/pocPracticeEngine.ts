// src/content/pocPracticeEngine.ts — v0.4 PoC Bilingual Mixed-Concept Exercise Schema, Validator & Starter Packs
// Demonstrates calm Duolingo-style mixed challenges across all 10 website categories with English subtitles everywhere.

export type PocDifficultyTier = 1 | 2 | 3 | 4;

export type PocCategoryCode =
  | 'GEN'
  | 'ART'
  | 'AGR'
  | 'ORD'
  | 'CAS'
  | 'POS'
  | 'SUB'
  | 'NUM'
  | 'CLI'
  | 'CLQ';

export const CATEGORY_LABELS: Record<PocCategoryCode, { ro: string; en: string }> = {
  GEN: { ro: 'Genuri (un/o · doi/două)', en: 'Gender & Counting' },
  ART: { ro: 'Articolul la final (-ul/-a)', en: 'Definite Endings' },
  AGR: { ro: 'Acordul adjectivului', en: 'Adjective Agreement' },
  ORD: { ro: 'Ordinea cuvintelor', en: 'Word Order' },
  CAS: { ro: 'A cui? Cui? (-ii/-ului)', en: 'Possession & Case' },
  POS: { ro: 'Al · A · Ai · Ale', en: 'Possessive Words' },
  SUB: { ro: 'Puntea „să”', en: 'Verb Connector "să"' },
  NUM: { ro: 'Numere (20 + „de”)', en: 'Numbers & "de"' },
  CLI: { ro: 'Persoane cu „pe”', en: 'People & Pronoun Echo' },
  CLQ: { ro: 'Română naturală', en: 'Natural Idioms' },
};

export interface BasePocExercise {
  id: string;
  category: PocCategoryCode;
  secondaryCategory?: PocCategoryCode;
  tier: PocDifficultyTier;
  source: 'curated' | 'agent';
  instructionRo: string;
  instructionEn: string;
  targetSentenceRo: string;
  meaningEn: string;
  explanationRo: string;
  explanationEn: string;
}

export interface ConceptTipPocExercise extends BasePocExercise {
  type: 'concept_tip';
  contrastChips: Array<{
    badgeRo: string;
    phraseRo: string;
    noteEn: string;
    accentColor: string;
  }>;
}

export interface MultipleChoicePocExercise extends BasePocExercise {
  type: 'multiple_choice';
  sentenceBeforeGapRo: string;
  sentenceAfterGapRo: string;
  options: string[];
  correctIndex: number;
}

export interface WordBankPocExercise extends BasePocExercise {
  type: 'word_bank';
  promptEn: string;
  correctTokens: string[];
  distractorTokens: string[];
}

export interface SpotTheTrapPocExercise extends BasePocExercise {
  type: 'spot_the_trap';
  flawedQuoteRo: string;
  flawedLiteralEn: string;
  options: string[];
  correctIndex: number;
}

export interface MatchPairsPocExercise extends BasePocExercise {
  type: 'match_pairs';
  pairs: Array<{
    id: string;
    leftEn: string;
    rightRo: string;
  }>;
}

export type PocExercise =
  | ConceptTipPocExercise
  | MultipleChoicePocExercise
  | WordBankPocExercise
  | SpotTheTrapPocExercise
  | MatchPairsPocExercise;

export interface PocPracticePack {
  packId: string;
  titleRo: string;
  subtitleEn: string;
  tier: PocDifficultyTier;
  source: 'curated' | 'agent';
  modelUsed?: string;
  parolaDeCinaRo: string;
  parolaDeCinaEn: string;
  exercises: PocExercise[];
}

export function normalizeRomanianDiacritics(input: string): string {
  return String(input || '')
    .replace(/\u015f/g, 'ș')
    .replace(/\u0163/g, 'ț')
    .replace(/\u015e/g, 'Ș')
    .replace(/\u0162/g, 'Ț')
    .replace(/\b(două|trei|patru|cinci|șase|șapte|opt|nouă)\s+zeci\b/gi, '$1zeci')
    .replace(/\bșaizeci\b/gi, 'șaizeci')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripLeadingFalsePraise(input: string): string {
  return normalizeRomanianDiacritics(input)
    .replace(
      /^(bravo[^.!?:]*[.!?:]\s*|excelent[^.!?:]*[.!?:]\s*|super[^.!?:]*[.!?:]\s*|corect[^.!?:]*[.!?:]\s*|minunat[^.!?:]*[.!?:]\s*|exact[^.!?:]*[.!?:]\s*|foarte bine[^.!?:]*[.!?:]\s*|great[^.!?:]*[.!?:]\s*|correct[^.!?:]*[.!?:]\s*)+/i,
      ''
    )
    .trim();
}

export function normalizeSentenceComparison(input: string): string {
  return normalizeRomanianDiacritics(input)
    .toLowerCase()
    .replace(/[.,!?;:„”"«»()]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Deterministic Exercise Validator:
 * Rejects nonsensical / incomplete AI outputs (such as dropped words like "și",
 * missing English subtitles, or mismatched options) before they ever reach the UI.
 */
export function validateAndNormalizePocExercise(
  raw: Record<string, any>,
  fallbackIndex = 0
): PocExercise | null {
  if (!raw || typeof raw !== 'object') return null;

  const validCats: PocCategoryCode[] = [
    'GEN',
    'ART',
    'AGR',
    'ORD',
    'CAS',
    'POS',
    'SUB',
    'NUM',
    'CLI',
    'CLQ',
  ];
  const rawCat = String(raw.category || 'CAS').toUpperCase() as PocCategoryCode;
  const category: PocCategoryCode = validCats.includes(rawCat) ? rawCat : 'CAS';
  const rawSec = raw.secondaryCategory
    ? (String(raw.secondaryCategory).toUpperCase() as PocCategoryCode)
    : undefined;
  const secondaryCategory = rawSec && validCats.includes(rawSec) ? rawSec : undefined;

  const tierNum = Number(raw.tier);
  const tier: PocDifficultyTier =
    tierNum === 1 || tierNum === 2 || tierNum === 3 || tierNum === 4 ? tierNum : 2;

  const targetSentenceRo = normalizeRomanianDiacritics(raw.targetSentenceRo || '');
  const meaningEn = normalizeRomanianDiacritics(raw.meaningEn || raw.promptEn || '');
  const explanationRo = stripLeadingFalsePraise(raw.explanationRo || '');
  const explanationEn = stripLeadingFalsePraise(raw.explanationEn || '');

  // Mandatory bilingual completeness check
  if (!targetSentenceRo || !meaningEn || !explanationRo || !explanationEn) {
    return null;
  }

  const id = String(raw.id || `agent-ex-${Date.now()}-${fallbackIndex}`);
  const type = String(raw.type || '');

  if (type === 'word_bank') {
    const promptEn = normalizeRomanianDiacritics(raw.promptEn || meaningEn);
    let correctTokens: string[] = Array.isArray(raw.correctTokens)
      ? raw.correctTokens.map((t: unknown) => normalizeRomanianDiacritics(String(t))).filter(Boolean)
      : [];

    // If model dropped a token (like "și") or mismatched targetSentenceRo, derive tokens cleanly from targetSentenceRo
    const joinedTokens = normalizeSentenceComparison(correctTokens.join(' '));
    const normTarget = normalizeSentenceComparison(targetSentenceRo);
    if (correctTokens.length < 3 || joinedTokens !== normTarget) {
      correctTokens = targetSentenceRo
        .replace(/[.!?]+$/g, '')
        .split(/\s+/)
        .map((t) => t.replace(/^[„"«]+|[”"»,;:]+$/g, '').trim())
        .filter(Boolean);
    }
    if (correctTokens.length < 3 || correctTokens.length > 12) return null;

    const correctLowerSet = new Set(correctTokens.map((t) => t.toLowerCase()));
    const distractorTokens: string[] = Array.isArray(raw.distractorTokens)
      ? Array.from(
          new Set(
            raw.distractorTokens
              .map((t: unknown) =>
                normalizeRomanianDiacritics(String(t)).replace(/[.,!?;:„”"]/g, '').trim()
              )
              .filter((t: string) => t.length > 0 && !correctLowerSet.has(t.toLowerCase()))
          )
        ).slice(0, 4)
      : [];

    return {
      id,
      type: 'word_bank',
      category,
      secondaryCategory,
      tier,
      source: 'agent',
      instructionRo: normalizeRomanianDiacritics(
        raw.instructionRo || 'Construiește propoziția în română:'
      ),
      instructionEn: normalizeRomanianDiacritics(
        raw.instructionEn || 'Tap the words in order to build the Romanian sentence:'
      ),
      promptEn,
      targetSentenceRo,
      meaningEn,
      correctTokens,
      distractorTokens,
      explanationRo,
      explanationEn,
    };
  }

  if (type === 'multiple_choice') {
    const rawOptions: string[] = Array.isArray(raw.options)
      ? raw.options.map((o: unknown) => normalizeRomanianDiacritics(String(o))).filter(Boolean)
      : [];
    const uniqueOptions = Array.from(new Set(rawOptions));
    if (uniqueOptions.length < 2) return null;

    const rawCorrectText = rawOptions[Number(raw.correctIndex) || 0] || uniqueOptions[0];
    const correctIndex = uniqueOptions.indexOf(rawCorrectText);
    if (correctIndex < 0) return null;

    let before = normalizeRomanianDiacritics(raw.sentenceBeforeGapRo ?? '');
    let after = normalizeRomanianDiacritics(raw.sentenceAfterGapRo ?? '');

    // Support sentenceWithGapRo ("Acesta este un prieten ___ meu.") if model supplied a single string
    if (!before && !after && typeof raw.sentenceWithGapRo === 'string') {
      const parts = normalizeRomanianDiacritics(raw.sentenceWithGapRo).split(/_{2,}|\.\.\./);
      before = (parts[0] || '').trim();
      after = (parts[1] || '').trim();
    }
    if (!before && !after) return null;

    return {
      id,
      type: 'multiple_choice',
      category,
      secondaryCategory,
      tier,
      source: 'agent',
      instructionRo: normalizeRomanianDiacritics(
        raw.instructionRo || 'Completează spațiul liber cu varianta naturală:'
      ),
      instructionEn: normalizeRomanianDiacritics(
        raw.instructionEn || 'Choose the natural Romanian word or phrase to fill the gap:'
      ),
      sentenceBeforeGapRo: before,
      sentenceAfterGapRo: after,
      options: uniqueOptions.slice(0, 4),
      correctIndex: Math.min(correctIndex, 3),
      targetSentenceRo,
      meaningEn,
      explanationRo,
      explanationEn,
    };
  }

  if (type === 'spot_the_trap') {
    const flawedQuoteRo = normalizeRomanianDiacritics(raw.flawedQuoteRo || '');
    const flawedLiteralEn = normalizeRomanianDiacritics(
      raw.flawedLiteralEn || 'Literal word-for-word translation from English'
    );
    const rawOptions: string[] = Array.isArray(raw.options)
      ? raw.options.map((o: unknown) => normalizeRomanianDiacritics(String(o))).filter(Boolean)
      : [];
    const uniqueOptions = Array.from(new Set(rawOptions));
    if (!flawedQuoteRo || uniqueOptions.length < 2) return null;

    const rawCorrectText = rawOptions[Number(raw.correctIndex) || 0] || uniqueOptions[0];
    const correctIndex = uniqueOptions.indexOf(rawCorrectText);
    if (correctIndex < 0) return null;
    if (
      normalizeSentenceComparison(uniqueOptions[correctIndex]) ===
      normalizeSentenceComparison(flawedQuoteRo)
    ) {
      return null;
    }

    return {
      id,
      type: 'spot_the_trap',
      category,
      secondaryCategory,
      tier,
      source: 'agent',
      instructionRo: normalizeRomanianDiacritics(
        raw.instructionRo || 'Repară expresia tradusă mot-à-mot din engleză:'
      ),
      instructionEn: normalizeRomanianDiacritics(
        raw.instructionEn || 'This sounds translated word-for-word from English. Pick the natural Romanian sentence:'
      ),
      flawedQuoteRo,
      flawedLiteralEn,
      options: uniqueOptions.slice(0, 3),
      correctIndex: Math.min(correctIndex, 2),
      targetSentenceRo,
      meaningEn,
      explanationRo,
      explanationEn,
    };
  }

  if (type === 'match_pairs') {
    const rawPairs = Array.isArray(raw.pairs) ? raw.pairs : [];
    const seenEn = new Set<string>();
    const seenRo = new Set<string>();
    const pairs: Array<{ id: string; leftEn: string; rightRo: string }> = [];

    rawPairs.forEach((p: any, idx: number) => {
      const leftEn = normalizeRomanianDiacritics(p?.leftEn || '');
      const rightRo = normalizeRomanianDiacritics(p?.rightRo || '');
      if (
        leftEn &&
        rightRo &&
        !seenEn.has(leftEn.toLowerCase()) &&
        !seenRo.has(rightRo.toLowerCase())
      ) {
        seenEn.add(leftEn.toLowerCase());
        seenRo.add(rightRo.toLowerCase());
        pairs.push({ id: `${id}-p${idx}`, leftEn, rightRo });
      }
    });

    if (pairs.length < 3) return null;

    return {
      id,
      type: 'match_pairs',
      category,
      secondaryCategory,
      tier,
      source: 'agent',
      instructionRo: normalizeRomanianDiacritics(
        raw.instructionRo || 'Potrivește expresiile din engleză cu româna naturală:'
      ),
      instructionEn: normalizeRomanianDiacritics(
        raw.instructionEn || 'Tap an English phrase on the left, then tap its natural Romanian match on the right:'
      ),
      pairs: pairs.slice(0, 4),
      targetSentenceRo,
      meaningEn,
      explanationRo,
      explanationEn,
    };
  }

  return null;
}

// ============================================================================
// Curated Starter Mixed-Concept PoC Packs (0ms Instant Launch + Studio Audio)
// ============================================================================

export const CURATED_POC_PACK_TIER_1_2: PocPracticePack = {
  packId: 'poc-curated-tier-1-2',
  titleRo: 'Practica #1 · Amestec de Bază',
  subtitleEn: 'Mixed Foundation Practice · 6 quick steps across 6 website concepts',
  tier: 1,
  source: 'curated',
  parolaDeCinaRo: 'Bunica face gogoși calde în casa bunicii!',
  parolaDeCinaEn: "Grandma makes warm doughnuts in grandma's house!",
  exercises: [
    {
      id: 'poc-t1-1-tip',
      type: 'concept_tip',
      category: 'NUM',
      secondaryCategory: 'GEN',
      tier: 1,
      source: 'curated',
      instructionRo: 'Ideea rapidă de azi: Doi vs. Două',
      instructionEn: "Today's 15-second spotlight: Two ways to say 'two'",
      targetSentenceRo: 'În curte sunt doi câini albi și două pisici.',
      meaningEn: 'In the yard there are two white dogs and two cats.',
      contrastChips: [
        {
          badgeRo: 'Masculin ➔ DOI',
          phraseRo: 'doi câini albi',
          noteEn: 'two white dogs (masculine takes "doi")',
          accentColor: '#2F5D8A',
        },
        {
          badgeRo: 'Feminin & Neutru ➔ DOUĂ',
          phraseRo: 'două trenuri',
          noteEn: 'two trains (feminine & neuter take "două")',
          accentColor: '#8C4A27',
        },
      ],
      explanationRo:
        'În română, numărul 2 este „doi” pentru masculin, dar „două” pentru feminin și neutru.',
      explanationEn:
        'In Romanian, "two" changes to "doi" for masculine nouns, and "două" for feminine or neuter nouns.',
    },
    {
      id: 'poc-t1-2-pos',
      type: 'multiple_choice',
      category: 'POS',
      tier: 1,
      source: 'curated',
      instructionRo: 'Completează spațiul liber:',
      instructionEn: 'Choose the right possessive word to fill the gap:',
      sentenceBeforeGapRo: 'Acesta este un prieten',
      sentenceAfterGapRo: 'meu de la școală.',
      options: ['al', 'a', 'ai', 'ale'],
      correctIndex: 0,
      targetSentenceRo: 'un prieten al meu',
      meaningEn: 'This is a friend of mine from school.',
      explanationRo:
        '„Prieten” este masculin singular (un prieten), așa că alegem „al”: un prieten al meu.',
      explanationEn:
        'Do not copy English "a friend"! Because "prieten" is masculine singular, it takes "al" ("a" is only for feminine nouns like "o carte a mea").',
    },
    {
      id: 'poc-t1-3-wb-cas',
      type: 'word_bank',
      category: 'CAS',
      secondaryCategory: 'AGR',
      tier: 1,
      source: 'curated',
      instructionRo: 'Construiește propoziția în română:',
      instructionEn: 'Tap the Romanian words in order to translate this sentence:',
      promptEn: "Grandma's house is beautiful.",
      targetSentenceRo: 'Casa bunicii este frumoasă.',
      meaningEn: "Grandma's house is beautiful.",
      correctTokens: ['Casa', 'bunicii', 'este', 'frumoasă'],
      distractorTokens: ['la', 'bunica', 'frumos'],
      explanationRo:
        'Spunem „casa bunicii” (cu terminația „-ii”, fără „la”), iar „frumoasă” se acordă cu „casa”.',
      explanationEn:
        'Romanian shows possession by changing "bunica" ➔ "bunicii" (-ii) instead of using "la", and "frumoasă" agrees with feminine "casa".',
    },
    {
      id: 'poc-t1-4-trap-clq',
      type: 'spot_the_trap',
      category: 'CLQ',
      tier: 1,
      source: 'curated',
      instructionRo: 'Miorița a tradus cuvânt cu cuvânt din engleză. Cum spunem natural?',
      instructionEn: 'Miorița translated word-for-word from English. Pick the natural Romanian sentence:',
      flawedQuoteRo: 'Eu sunt 8 ani și afară sunt rece!',
      flawedLiteralEn: 'Literal English structure: "I am 8 years and outside I am cold!"',
      options: [
        'Am 8 ani și afară mi-e frig!',
        'Sunt 8 ani și afară am frig!',
        'Fac 8 ani și afară sunt frig!',
      ],
      correctIndex: 0,
      targetSentenceRo: 'Am 8 ani și afară mi-e frig!',
      meaningEn: 'I am 8 years old and outside I am cold!',
      explanationRo:
        'Pentru vârstă spunem „am 8 ani” (cu verbul „a avea”), iar pentru frig spunem „mi-e frig”.',
      explanationEn:
        'In Romanian you "have" your age ("am 8 ani") and cold happens "to you" ("mi-e frig" — never "sunt rece").',
    },
    {
      id: 'poc-t1-5-wb-sub',
      type: 'word_bank',
      category: 'SUB',
      tier: 2,
      source: 'curated',
      instructionRo: 'Construiește propoziția în română:',
      instructionEn: 'Tap the words in order (watch out for the bridge word between two verbs!):',
      promptEn: 'On the pitch I want to play football.',
      targetSentenceRo: 'Pe teren vreau să joc fotbal.',
      meaningEn: 'On the pitch I want to play football.',
      correctTokens: ['Pe', 'teren', 'vreau', 'să', 'joc', 'fotbal'],
      distractorTokens: ['pentru', 'juca'],
      explanationRo:
        'Când urmează o a doua acțiune după „vreau”, legăm verbele cu puntea „să”: vreau să joc.',
      explanationEn:
        'Where English links two verbs with "to" ("want to play"), Romanian always connects them with "să" ("vreau să joc").',
    },
    {
      id: 'poc-t1-6-pairs',
      type: 'match_pairs',
      category: 'NUM',
      secondaryCategory: 'CLI',
      tier: 2,
      source: 'curated',
      instructionRo: 'Potrivește fiecare expresie cu româna naturală:',
      instructionEn: 'Tap an English phrase on the left, then tap its Romanian match on the right:',
      targetSentenceRo: 'douăzeci de mere',
      meaningEn: 'Four mixed patterns: 20 + de, possession, natural idioms, and "pe" for people.',
      pairs: [
        { id: 'p1', leftEn: '20 apples', rightRo: 'douăzeci de mere' },
        { id: 'p2', leftEn: "the boy's ball", rightRo: 'mingea băiatului' },
        { id: 'p3', leftEn: 'that makes sense', rightRo: 'asta are sens' },
        { id: 'p4', leftEn: 'I saw Ion', rightRo: 'l-am văzut pe Ion' },
      ],
      explanationRo:
        'Ai combinat 4 reguli: „de” de la 20 în sus, posesia cu „-ului”, „are sens” și „l-am văzut pe”.',
      explanationEn:
        'You just mixed 4 core rules: "de" for numbers ≥ 20, "-ului" for masculine possession, "are sens", and pronoun echo + "pe" for people!',
    },
  ],
};

export const CURATED_POC_PACK_TIER_3: PocPracticePack = {
  packId: 'poc-curated-tier-3',
  titleRo: 'Practica Avansată · Provocarea Meșterului',
  subtitleEn: 'Higher-Difficulty Mixed Practice · Combining 2–3 concepts per sentence',
  tier: 3,
  source: 'curated',
  parolaDeCinaRo: 'Am pus cartea fetei pe masa mare din casa bunicii!',
  parolaDeCinaEn: "I put the girl's book on the big table in grandma's house!",
  exercises: [
    {
      id: 'poc-t3-1-wb-art-cas',
      type: 'word_bank',
      category: 'ART',
      secondaryCategory: 'CAS',
      tier: 3,
      source: 'curated',
      instructionRo: 'Construiește propoziția (atenție la „pe masă” și posesie!):',
      instructionEn: 'Translate into Romanian (watch the preposition rule and possession!):',
      promptEn: "I put the book on the table in grandma's house.",
      targetSentenceRo: 'Am pus cartea pe masă în casa bunicii.',
      meaningEn: "I put the book on the table in grandma's house.",
      correctTokens: ['Am', 'pus', 'cartea', 'pe', 'masă', 'în', 'casa', 'bunicii'],
      distractorTokens: ['masa', 'la', 'bunica'],
      explanationRo:
        'După „pe” substantivul simplu stă nearticulat („pe masă”, cu „ă”), dar când urmează „bunicii”, spunem articulat „în casa bunicii”!',
      explanationEn:
        'After prepositions like "pe" or "în", a standalone noun drops "the" ("pe masă"), unless a modifier follows it ("în casa bunicii")!',
    },
    {
      id: 'poc-t3-2-mc-cli',
      type: 'multiple_choice',
      category: 'CLI',
      tier: 3,
      source: 'curated',
      instructionRo: 'Alege forma corectă la timpul trecut:',
      instructionEn: 'Pick the natural past-tense form when talking about a person:',
      sentenceBeforeGapRo: 'Ieri după școală',
      sentenceAfterGapRo: 'ca să ne jucăm în parc.',
      options: [
        'am chemat-o pe Maria',
        'am chemat Maria',
        'o am chemat pe Maria',
        'am chemat pe Maria',
      ],
      correctIndex: 0,
      targetSentenceRo: 'am chemat-o pe Maria ieri',
      meaningEn: 'Yesterday after school I called Maria so we could play in the park.',
      explanationRo:
        'La trecut feminin, pronumele-ecou „-o” sare la sfârșitul verbului cu cratimă („am chemat-o”) și adăugăm „pe Maria”.',
      explanationEn:
        'In the past tense, the feminine pronoun echo "-o" attaches to the end of the verb ("am chemat-o") alongside "pe Maria".',
    },
    {
      id: 'poc-t3-3-trap-sub-num',
      type: 'spot_the_trap',
      category: 'SUB',
      secondaryCategory: 'NUM',
      tier: 3,
      source: 'curated',
      instructionRo: 'Această propoziție are două mici capcane. Alege varianta complet corectă:',
      instructionEn: 'This sentence hides two traps (verb after "să" + number ≥ 20). Pick the clean fix:',
      flawedQuoteRo: 'Fratele meu vrea să merge la meci cu douăzeci prieteni.',
      flawedLiteralEn: 'Traps: "să merge" (wrong 3rd-person subjunctive) + "douăzeci prieteni" (missing "de")',
      options: [
        'Fratele meu vrea să meargă la meci cu douăzeci de prieteni.',
        'Fratele meu vrea să merge la meci cu douăzeci de prieteni.',
        'Fratele meu vrea meargă la meci cu douăzeci prieteni.',
      ],
      correctIndex: 0,
      targetSentenceRo: 'Fratele meu vrea să meargă la meci cu douăzeci de prieteni.',
      meaningEn: 'My brother wants to go to the match with twenty friends.',
      explanationRo:
        'Pentru „el / ea” după „să”, verbul devine „să meargă” (nu „să merge”), iar numărul 20 cere puntea „de”.',
      explanationEn:
        'For "he/she", the verb changes after "să" ("merge" ➔ "să meargă"), and numbers 20 and up require "de" before the noun.',
    },
    {
      id: 'poc-t3-4-wb-pos-ord',
      type: 'word_bank',
      category: 'POS',
      secondaryCategory: 'ORD',
      tier: 3,
      source: 'curated',
      instructionRo: 'Construiește propoziția în română:',
      instructionEn: 'Tap the words in order (combine noun-first word order + plural possessive!):',
      promptEn: 'Two white dogs of mine are running in the garden.',
      targetSentenceRo: 'Doi câini albi ai mei aleargă în grădină.',
      meaningEn: 'Two white dogs of mine are running in the garden.',
      correctTokens: ['Doi', 'câini', 'albi', 'ai', 'mei', 'aleargă', 'în', 'grădină'],
      distractorTokens: ['Două', 'al', 'ale', 'grădina'],
      explanationRo:
        '„Câini” este masculin plural, deci folosim „doi”, adjectivul „albi” și posesivul „ai mei”, iar după „în” spunem „în grădină”.',
      explanationEn:
        'Masculine plural "câini" takes "doi", adjective ending "-i" ("albi"), and plural possessive "ai mei" (plus unarticulated "în grădină").',
    },
    {
      id: 'poc-t3-5-mc-clq',
      type: 'multiple_choice',
      category: 'CLQ',
      secondaryCategory: 'SUB',
      tier: 3,
      source: 'curated',
      instructionRo: 'Cum exprimăm durata în timp („for 3 years”) în română?',
      instructionEn: 'How do we express "for 3 years" (something still happening now) in Romanian?',
      sentenceBeforeGapRo: 'Locuiesc aici',
      sentenceAfterGapRo: 'și îmi place să citesc în română.',
      options: ['de 3 ani', 'pentru 3 ani', 'din 3 ani', 'cu 3 ani'],
      correctIndex: 0,
      targetSentenceRo: 'locuiesc aici de 3 ani',
      meaningEn: 'I have been living here for 3 years and I like reading in Romanian.',
      explanationRo:
        'Pentru o acțiune care a început în trecut și continuă acum, româna folosește „de” („locuiesc aici de 3 ani”), nu „pentru”.',
      explanationEn:
        'Avoid translating English "for 3 years" as "pentru 3 ani"! For ongoing duration, Romanian always uses "de" ("de 3 ani").',
    },
    {
      id: 'poc-t3-6-pairs-contrasts',
      type: 'match_pairs',
      category: 'ART',
      secondaryCategory: 'POS',
      tier: 3,
      source: 'curated',
      instructionRo: 'Potrivește contrastele fine din gramatica română:',
      instructionEn: 'Match each English phrase to the exact Romanian ending & agreement:',
      targetSentenceRo: 'pe masa mare',
      meaningEn: 'Subtle contrasts: preposition with/without adjective and masculine vs feminine plural possessives.',
      pairs: [
        { id: 't3p1', leftEn: 'on the table', rightRo: 'pe masă' },
        { id: 't3p2', leftEn: 'on the big table', rightRo: 'pe masa mare' },
        { id: 't3p3', leftEn: 'two dogs of mine', rightRo: 'doi câini ai mei' },
        { id: 't3p4', leftEn: 'the books of mine', rightRo: 'cărțile ale mele' },
      ],
      explanationRo:
        'Superb! Observă cum articolul reapare când adăugăm un adjectiv („pe masă” ➔ „pe masa mare”) și diferența „ai mei” vs „ale mele”.',
      explanationEn:
        'Notice how the definite "-a" returns when an adjective follows ("pe masă" ➔ "pe masa mare"), and masculine "ai mei" vs feminine "ale mele"!',
    },
  ],
};
