// src/content/unifiedBankAdapter.ts — Unified 400+ Bilingual Exercise Adapter (v0.4)
// Converts all 9 verified Miorița pedagogical banks + 100 Quest items + multi-concept Tier 3-4 drills
// into clean Duolingo-style bilingual challenges (word_bank, multiple_choice, spot_the_trap, match_pairs, concept_tip)
// with mandatory English subtitles everywhere.

import { ARTICLE_BANK } from './articleBank';
import { CALQUE_BANK } from './calqueBank';
import { CASE_BANK } from './caseBank';
import { ROMANIAN_DICTIONARY } from './dictionary';
import { NUMBER_BANK } from './numberBank';
import { QUEST_SETS } from './questSets';
import { SUBJUNCTIVE_BANK } from './subjunctiveBank';
import {
  CURATED_POC_PACK_TIER_1_2,
  CURATED_POC_PACK_TIER_3,
  normalizeRomanianDiacritics,
  stripLeadingFalsePraise,
  type ConceptTipPocExercise,
  type MatchPairsPocExercise,
  type MultipleChoicePocExercise,
  type PocCategoryCode,
  type PocDifficultyTier,
  type PocExercise,
  type SpotTheTrapPocExercise,
  type WordBankPocExercise,
} from './pocPracticeEngine';

// ============================================================================
// 12 Unit Spotlight Concept Tips (1 per Unit across the 1-Year Curriculum)
// ============================================================================

export const UNIT_CONCEPT_TIPS: Record<number, ConceptTipPocExercise> = {
  1: {
    id: 'unit-tip-1',
    type: 'concept_tip',
    category: 'GEN',
    secondaryCategory: 'NUM',
    tier: 1,
    source: 'curated',
    instructionRo: 'Unitatea 1 · Masculin, Feminin și Neutru',
    instructionEn: 'Unit 1 Spotlight · Counting with un/o and doi/două',
    targetSentenceRo: 'În curte sunt doi câini albi și două pisici.',
    meaningEn: 'In the yard there are two white dogs and two cats.',
    contrastChips: [
      {
        badgeRo: 'Masculin (un ➔ doi)',
        phraseRo: 'un câine, doi câini',
        noteEn: 'a dog, two dogs',
        accentColor: '#2F5D8A',
      },
      {
        badgeRo: 'Feminin & Neutru (două)',
        phraseRo: 'un tren, două trenuri',
        noteEn: 'a train, two trains (neuter switches to "două"!)',
        accentColor: '#8C4A27',
      },
    ],
    explanationRo:
      'În română numărăm masculinul cu „un / doi”, femininul cu „o / două”, iar neutrul cu „un” la singular și „două” la plural.',
    explanationEn:
      'English uses "a" and "two" for everything. Romanian uses "un / doi" (masculine), "o / două" (feminine), and "un / două" (neuter).',
  },
  2: {
    id: 'unit-tip-2',
    type: 'concept_tip',
    category: 'CLQ',
    tier: 1,
    source: 'curated',
    instructionRo: 'Unitatea 2 · Română naturală (fără traducere mot-à-mot)',
    instructionEn: 'Unit 2 Spotlight · Natural Romanian vs English word-for-word traps',
    targetSentenceRo: 'Am 8 ani și mi-e foame.',
    meaningEn: 'I am 8 years old and I am hungry.',
    contrastChips: [
      {
        badgeRo: 'Vârsta cu „a avea”',
        phraseRo: 'am 8 ani',
        noteEn: 'I am 8 years old (never "sunt 8 ani")',
        accentColor: '#2E7D32',
      },
      {
        badgeRo: 'Stări cu „mi-e...”',
        phraseRo: 'mi-e frig',
        noteEn: 'I am cold (never "sunt rece")',
        accentColor: '#2F5D8A',
      },
    ],
    explanationRo:
      'În română nu traducem „I am 8” sau „I am cold” cuvânt cu cuvânt: spunem „am 8 ani”, „mi-e frig”, „mi-e foame” și „are sens”.',
    explanationEn:
      'Instead of English "I am", Romanian uses "am" (I have) for age and "mi-e" (to me it is) for cold, hunger, thirst, and sleepiness.',
  },
  3: {
    id: 'unit-tip-3',
    type: 'concept_tip',
    category: 'ART',
    tier: 1,
    source: 'curated',
    instructionRo: 'Unitatea 3 · Articolul „the” stă la sfârșit!',
    instructionEn: 'Unit 3 Spotlight · Attaching "the" to the end of the noun',
    targetSentenceRo: 'Băiatul pune cartea pe masă.',
    meaningEn: 'The boy puts the book on the table.',
    contrastChips: [
      {
        badgeRo: 'Masculin (-ul / -le)',
        phraseRo: 'băiatul',
        noteEn: 'the boy (băiat + -ul)',
        accentColor: '#2F5D8A',
      },
      {
        badgeRo: 'Feminin (-a)',
        phraseRo: 'cartea',
        noteEn: 'the book (carte + -a)',
        accentColor: '#8C4A27',
      },
    ],
    explanationRo:
      'În română cuvântul „the” se lipește la coada substantivului: băiat ➔ băiatul, câine ➔ câinele, carte ➔ cartea.',
    explanationEn:
      'In English "the" stands in front ("the boy"). In Romanian it attaches to the end of the noun (-ul, -le, or -a).',
  },
  4: {
    id: 'unit-tip-4',
    type: 'concept_tip',
    category: 'CAS',
    tier: 2,
    source: 'curated',
    instructionRo: 'Unitatea 4 · A cui este? (-ii și -ului, fără „la”)',
    instructionEn: 'Unit 4 Spotlight · Showing possession without "la"',
    targetSentenceRo: 'Casa bunicii și mingea băiatului.',
    meaningEn: "Grandma's house and the boy's ball.",
    contrastChips: [
      {
        badgeRo: 'Feminin (-ii / -ei)',
        phraseRo: 'casa bunicii',
        noteEn: "grandma's house (bunica ➔ bunicii)",
        accentColor: '#8C4A27',
      },
      {
        badgeRo: 'Masculin (-ului)',
        phraseRo: 'mingea băiatului',
        noteEn: "the boy's ball (băiat ➔ băiatului)",
        accentColor: '#2F5D8A',
      },
    ],
    explanationRo:
      'Nu spunem „casa la bunica”! Schimbăm finalul posesorului: bunica ➔ bunicii (-ii), băiatul ➔ băiatului (-ului).',
    explanationEn:
      'Where English uses apostrophe-s ("grandma\'s"), Romanian changes the owner\'s ending to "-ii/-ei" (feminine) or "-ului" (masculine).',
  },
  5: {
    id: 'unit-tip-5',
    type: 'concept_tip',
    category: 'SUB',
    tier: 2,
    source: 'curated',
    instructionRo: 'Unitatea 5 · Puntea „să” între două verbe',
    instructionEn: 'Unit 5 Spotlight · Connecting two verbs with "să"',
    targetSentenceRo: 'Pe teren vreau să joc fotbal.',
    meaningEn: 'On the pitch I want to play football.',
    contrastChips: [
      {
        badgeRo: 'Vreau + să',
        phraseRo: 'vreau să merg afară',
        noteEn: 'I want to go outside',
        accentColor: '#2E7D32',
      },
      {
        badgeRo: 'Pot + să',
        phraseRo: 'pot să te ajut',
        noteEn: 'I can help you (even when English drops "to"!)',
        accentColor: '#2F5D8A',
      },
    ],
    explanationRo:
      'După „vreau”, „pot”, „trebuie”, „știu” sau „îmi place”, al doilea verb se leagă mereu cu puntea „să”.',
    explanationEn:
      'Even when English drops "to" (like "I can help"), Romanian always connects the second verb using "să" ("pot să te ajut").',
  },
  6: {
    id: 'unit-tip-6',
    type: 'concept_tip',
    category: 'AGR',
    secondaryCategory: 'ORD',
    tier: 2,
    source: 'curated',
    instructionRo: 'Unitatea 6 · Substantivul înaintea culorii și acordul',
    instructionEn: 'Unit 6 Spotlight · Noun first, matching adjective second',
    targetSentenceRo: 'O mașină roșie și doi câini albi.',
    meaningEn: 'A red car and two white dogs.',
    contrastChips: [
      {
        badgeRo: 'Feminin singular',
        phraseRo: 'o mașină roșie',
        noteEn: 'a red car (noun first!)',
        accentColor: '#8C4A27',
      },
      {
        badgeRo: 'Masculin plural (-i)',
        phraseRo: 'doi câini albi',
        noteEn: 'two white dogs (alb ➔ albi)',
        accentColor: '#2F5D8A',
      },
    ],
    explanationRo:
      'În română punem întâi lucrul și apoi însușirea („mașină roșie”), iar adjectivul copiază genul și numărul substantivului.',
    explanationEn:
      'Unlike English ("red car"), Romanian puts the noun first ("mașină roșie") and changes the adjective ending to match plural and gender.',
  },
  7: {
    id: 'unit-tip-7',
    type: 'concept_tip',
    category: 'NUM',
    tier: 3,
    source: 'curated',
    instructionRo: 'Unitatea 7 · Pragul lui 20: Cântarul cu „de”',
    instructionEn: 'Unit 7 Spotlight · Using "de" for numbers 20 and above',
    targetSentenceRo: 'Cinci cărți și douăzeci de mere.',
    meaningEn: 'Five books and twenty apples.',
    contrastChips: [
      {
        badgeRo: '1 – 19 (fără „de”)',
        phraseRo: 'cinci cărți',
        noteEn: 'five books (direct link)',
        accentColor: '#2E7D32',
      },
      {
        badgeRo: '20+ (cu „de”)',
        phraseRo: 'douăzeci de mere',
        noteEn: 'twenty apples (requires "de")',
        accentColor: '#8C4A27',
      },
    ],
    explanationRo:
      'De la 1 la 19 numărăm direct lângă cuvânt („cinci cărți”), dar de la 20 în sus adăugăm puntea „de” („douăzeci de mere”).',
    explanationEn:
      'Numbers 1–19 attach directly to the noun, while numbers 20 and higher always insert "de" before the noun.',
  },
  8: {
    id: 'unit-tip-8',
    type: 'concept_tip',
    category: 'POS',
    tier: 3,
    source: 'curated',
    instructionRo: 'Unitatea 8 · Familia posesivelor: al, a, ai, ale',
    instructionEn: 'Unit 8 Spotlight · Matching "of mine" (al / a / ai / ale)',
    targetSentenceRo: 'Un prieten al meu are o carte a mea.',
    meaningEn: 'A friend of mine has a book of mine.',
    contrastChips: [
      {
        badgeRo: 'Singular: AL / A',
        phraseRo: 'un prieten al meu',
        noteEn: 'masculine "al" vs feminine "o carte a mea"',
        accentColor: '#2F5D8A',
      },
      {
        badgeRo: 'Plural: AI / ALE',
        phraseRo: 'doi câini ai mei',
        noteEn: 'masculine "ai" vs fem/neuter "cărțile ale mele"',
        accentColor: '#2E7D32',
      },
    ],
    explanationRo:
      'Alegem „al” (masculin/neutru sg.), „a” (feminin sg.), „ai” (masculin pl.) și „ale” (feminin/neutru pl.) după obiectul deținut.',
    explanationEn:
      'The possessive helper word agrees with the thing owned: al (masc sg), a (fem sg), ai (masc pl), ale (fem/neuter pl).',
  },
  9: {
    id: 'unit-tip-9',
    type: 'concept_tip',
    category: 'CLI',
    tier: 3,
    source: 'curated',
    instructionRo: 'Unitatea 9 · Persoanele primesc „pe” și un pronume-ecou',
    instructionEn: 'Unit 9 Spotlight · Pronoun echo + "pe" when acting on a person',
    targetSentenceRo: 'L-am văzut pe Ion în parc.',
    meaningEn: 'I saw Ion in the park.',
    contrastChips: [
      {
        badgeRo: 'Masculin (îl / l-)',
        phraseRo: 'l-am văzut pe Ion',
        noteEn: 'I saw Ion ("l-" echo + "pe")',
        accentColor: '#2F5D8A',
      },
      {
        badgeRo: 'Feminin (o / -o)',
        phraseRo: 'am chemat-o pe Maria',
        noteEn: 'I called Maria ("-o" at the end in past tense!)',
        accentColor: '#8C4A27',
      },
    ],
    explanationRo:
      'Când vedem, ajutăm sau chemăm o persoană, punem „pe” în fața numelui și dublăm cu pronumele scurt („îl / l-” sau „o / -o”).',
    explanationEn:
      'Specific people take "pe" plus a short pronoun echo before (or after, for feminine past "-o") the verb.',
  },
  10: {
    id: 'unit-tip-10',
    type: 'concept_tip',
    category: 'ART',
    secondaryCategory: 'AGR',
    tier: 4,
    source: 'curated',
    instructionRo: 'Unitatea 10 · Secretul prepozițiilor: „pe masă” vs. „pe masa mare”',
    instructionEn: 'Unit 10 Spotlight · When prepositions drop (or keep!) the definite ending',
    targetSentenceRo: 'Cartea stă pe masa mare.',
    meaningEn: 'The book is on the big table.',
    contrastChips: [
      {
        badgeRo: 'Singur (fără articol)',
        phraseRo: 'pe masă',
        noteEn: 'on the table (drops "-a")',
        accentColor: '#2E7D32',
      },
      {
        badgeRo: 'Cu descriere (cu articol)',
        phraseRo: 'pe masa mare',
        noteEn: 'on the big table ("-a" comes back!)',
        accentColor: '#8C4A27',
      },
    ],
    explanationRo:
      'După „pe, în, la, sub”, substantivul singur nu primește articol („pe masă”), dar când adăugăm o descriere, articolul revine („pe masa mare”).',
    explanationEn:
      'After simple prepositions (pe, în, la, sub), standalone nouns drop "the" ("pe masă"), but regain it when described ("pe masa mare", "în casa bunicii").',
  },
  11: {
    id: 'unit-tip-11',
    type: 'concept_tip',
    category: 'SUB',
    secondaryCategory: 'CLQ',
    tier: 4,
    source: 'curated',
    instructionRo: 'Unitatea 11 · Cum se schimbă verbul pentru „El / Ea” după „să”',
    instructionEn: 'Unit 11 Spotlight · Third-person verb shift after "să" & duration with "de"',
    targetSentenceRo: 'Tudor vrea să învețe românește.',
    meaningEn: 'He wants to learn Romanian.',
    contrastChips: [
      {
        badgeRo: 'El / Ea + să',
        phraseRo: 'să învețe românește',
        noteEn: 'învață ➔ să învețe, merge ➔ să meargă',
        accentColor: '#2F5D8A',
      },
      {
        badgeRo: 'Durata cu „de”',
        phraseRo: 'locuiesc aici de 3 ani',
        noteEn: 'for 3 years (never "pentru 3 ani")',
        accentColor: '#2E7D32',
      },
    ],
    explanationRo:
      'La persoana a III-a (el/ea), verbul își schimbă vocala după „să” (merge ➔ să meargă, face ➔ să facă, învață ➔ să învețe).',
    explanationEn:
      'For he/she/it, verbs shift their ending after "să" (merge ➔ să meargă), and ongoing duration uses "de" instead of English "for".',
  },
  12: {
    id: 'unit-tip-12',
    type: 'concept_tip',
    category: 'CAS',
    secondaryCategory: 'CLI',
    tier: 4,
    source: 'curated',
    instructionRo: 'Unitatea 12 · Marele Amestec al Meșterului',
    instructionEn: 'Unit 12 Spotlight · Mastering multi-concept Romanian sentences',
    targetSentenceRo: 'Bunica face gogoși calde în casa bunicii.',
    meaningEn: "Grandma makes warm doughnuts in grandma's house.",
    contrastChips: [
      {
        badgeRo: 'Dativul („Cui?”)',
        phraseRo: 'i-am dăruit mamei',
        noteEn: 'I gifted to Mum (mama ➔ mamei)',
        accentColor: '#8C4A27',
      },
      {
        badgeRo: 'Expresii fluente',
        phraseRo: 'abia aștept să te văd',
        noteEn: "I can't wait to see you!",
        accentColor: '#2E7D32',
      },
    ],
    explanationRo:
      'Acum poți combina natural toate cele 10 reguli în aceeași propoziție, exact ca un vorbitor nativ!',
    explanationEn:
      'You are now combining all 10 heritage grammar patterns smoothly inside rich, natural sentences!',
  },
};

// ============================================================================
// Helper Extractors & Tokenizers
// ============================================================================

function extractParentheticalEnglish(englishShape: string, fallbackBridge: string): string {
  const m = englishShape.match(/\(([^)]+)\)/);
  if (m && m[1]) {
    const inside = m[1].replace(/^Tudor:\s*/i, '').trim();
    if (/[a-zA-Z]/.test(inside) && !inside.includes('ă') && !inside.includes('ș')) {
      return inside;
    }
  }
  const quoted = fallbackBridge.match(/"([^"]+)"/);
  if (quoted && quoted[1]) return quoted[1];
  return fallbackBridge;
}

function splitTokensClean(sentenceRo: string): string[] {
  return normalizeRomanianDiacritics(sentenceRo)
    .replace(/[.!?]+$/g, '')
    .split(/\s+/)
    .map((t) => t.replace(/^[„"«]+|[”"»,;:]+$/g, '').trim())
    .filter(Boolean);
}

// ============================================================================
// Extra Multi-Concept Word-Bank & Match-Pairs Drills (Tiers 2–4)
// ============================================================================

const EXTRA_MULTI_CONCEPT_EXERCISES: PocExercise[] = [
  ...CURATED_POC_PACK_TIER_1_2.exercises.filter((e) => e.type !== 'concept_tip'),
  ...CURATED_POC_PACK_TIER_3.exercises,
  {
    id: 'multi-wb-01',
    type: 'word_bank',
    category: 'CLI',
    secondaryCategory: 'CAS',
    tier: 2,
    source: 'curated',
    instructionRo: 'Construiește propoziția în română:',
    instructionEn: 'Tap the words in order to translate into Romanian:',
    promptEn: 'I help grandma in the garden.',
    targetSentenceRo: 'O ajut pe bunica în grădină.',
    meaningEn: 'I help grandma in the garden.',
    correctTokens: ['O', 'ajut', 'pe', 'bunica', 'în', 'grădină'],
    distractorTokens: ['la', 'grădina', 'îl'],
    explanationRo: 'Pentru o persoană feminină folosim ecoul „o” și prepoziția „pe”, iar după „în” spunem „în grădină”.',
    explanationEn: 'Feminine person objects take pronoun echo "o" + "pe bunica", and standalone "grădină" stays unarticulated after "în".',
  },
  {
    id: 'multi-wb-02',
    type: 'word_bank',
    category: 'CLI',
    secondaryCategory: 'ART',
    tier: 2,
    source: 'curated',
    instructionRo: 'Construiește propoziția în română:',
    instructionEn: 'Tap the words in order to translate into Romanian:',
    promptEn: 'I am waiting for Dad at school.',
    targetSentenceRo: 'Îl aștept pe tata la școală.',
    meaningEn: 'I am waiting for Dad at school.',
    correctTokens: ['Îl', 'aștept', 'pe', 'tata', 'la', 'școală'],
    distractorTokens: ['O', 'școala', 'pentru'],
    explanationRo: 'Pentru masculin la prezent punem „Îl” + „pe tata”, și spunem „la școală” fără articol.',
    explanationEn: 'Masculine person object takes "Îl" + "pe tata" (never "for" = "pentru"), plus unarticulated "la școală".',
  },
  {
    id: 'multi-wb-03',
    type: 'word_bank',
    category: 'CLI',
    tier: 2,
    source: 'curated',
    instructionRo: 'Construiește propoziția în română:',
    instructionEn: 'Tap the words in order to translate into Romanian:',
    promptEn: 'I saw Ion in the park.',
    targetSentenceRo: 'L-am văzut pe Ion în parc.',
    meaningEn: 'I saw Ion in the park.',
    correctTokens: ['L-am', 'văzut', 'pe', 'Ion', 'în', 'parc'],
    distractorTokens: ['Am', 'la', 'parcul'],
    explanationRo: 'La trecut masculin punem „L-am” cu cratimă și prepoziția „pe” în fața numelui.',
    explanationEn: 'In the past tense, masculine person objects require "L-am" + "pe Ion" (never bare "Am văzut Ion").',
  },
  {
    id: 'multi-wb-04',
    type: 'word_bank',
    category: 'ORD',
    secondaryCategory: 'AGR',
    tier: 1,
    source: 'curated',
    instructionRo: 'Construiește propoziția în română:',
    instructionEn: 'Tap the words in order (remember noun before color!):',
    promptEn: 'The blue pencil is on the table.',
    targetSentenceRo: 'Creionul albastru este pe masă.',
    meaningEn: 'The blue pencil is on the table.',
    correctTokens: ['Creionul', 'albastru', 'este', 'pe', 'masă'],
    distractorTokens: ['albastră', 'masa', 'creion'],
    explanationRo: 'Mai întâi spunem substantivul articulat („Creionul”) și apoi culoarea („albastru”), iar la final „pe masă”.',
    explanationEn: 'Put the definite noun first ("Creionul"), followed by matching adjective ("albastru") and unarticulated "pe masă".',
  },
  {
    id: 'multi-wb-05',
    type: 'word_bank',
    category: 'POS',
    secondaryCategory: 'GEN',
    tier: 2,
    source: 'curated',
    instructionRo: 'Construiește propoziția în română:',
    instructionEn: 'Tap the words in order to translate into Romanian:',
    promptEn: 'A book of mine is in the backpack.',
    targetSentenceRo: 'O carte a mea este în ghiozdan.',
    meaningEn: 'A book of mine is in the backpack.',
    correctTokens: ['O', 'carte', 'a', 'mea', 'este', 'în', 'ghiozdan'],
    distractorTokens: ['Un', 'al', 'meu'],
    explanationRo: '„Carte” este feminin singular, așa că folosim „o carte” și posesivul „a mea”.',
    explanationEn: 'Because "carte" is feminine singular, it pairs with "o" and the feminine possessive "a mea".',
  },
  {
    id: 'multi-wb-06',
    type: 'word_bank',
    category: 'NUM',
    secondaryCategory: 'AGR',
    tier: 3,
    source: 'curated',
    instructionRo: 'Construiește propoziția în română:',
    instructionEn: 'Tap the words in order (combine number ≥ 20 + adjective agreement!):',
    promptEn: 'We eat twenty sweet apples at grandma’s.',
    targetSentenceRo: 'Noi mâncăm douăzeci de mere dulci la bunica.',
    meaningEn: 'We eat twenty sweet apples at grandma’s.',
    correctTokens: ['Noi', 'mâncăm', 'douăzeci', 'de', 'mere', 'dulci', 'la', 'bunica'],
    distractorTokens: ['dulce', 'doi'],
    explanationRo: 'Numărul 20 cere puntea „de”, iar adjectivul „dulci” stă după „mere” la plural.',
    explanationEn: 'Numbers 20+ need "de" ("douăzeci de mere"), and plural adjective "dulci" follows the noun.',
  },
  {
    id: 'multi-wb-07',
    type: 'word_bank',
    category: 'CAS',
    secondaryCategory: 'SUB',
    tier: 4,
    source: 'curated',
    instructionRo: 'Construiește propoziția în română:',
    instructionEn: 'Translate into Romanian (combine Dative "to Mum" + subjunctive "să"!):',
    promptEn: 'I want to give Mum a blue flower.',
    targetSentenceRo: 'Vreau să-i dau mamei o floare albastră.',
    meaningEn: 'I want to give Mum a blue flower.',
    correctTokens: ['Vreau', 'să-i', 'dau', 'mamei', 'o', 'floare', 'albastră'],
    distractorTokens: ['la', 'mama', 'albastru'],
    explanationRo: 'Legăm verbele cu „să-i”, folosim dativul „mamei” (nu „la mama”) și acordăm „floare albastră”.',
    explanationEn: 'Combines 3 rules: subjunctive clitic "să-i", dative "mamei" (to Mum, never "la mama"), and feminine noun-first "floare albastră".',
  },
  {
    id: 'multi-wb-08',
    type: 'word_bank',
    category: 'CLQ',
    secondaryCategory: 'SUB',
    tier: 4,
    source: 'curated',
    instructionRo: 'Construiește propoziția în română:',
    instructionEn: 'Translate this natural Romanian expression:',
    promptEn: 'I am thirsty and I want to drink water.',
    targetSentenceRo: 'Mi-e sete și vreau să beau apă.',
    meaningEn: 'I am thirsty and I want to drink water.',
    correctTokens: ['Mi-e', 'sete', 'și', 'vreau', 'să', 'beau', 'apă'],
    distractorTokens: ['Sunt', 'setos', 'bea'],
    explanationRo: 'Spunem natural „mi-e sete” (nu „sunt setos”) și legăm verbul al doilea cu puntea „să”: „vreau să beau”.',
    explanationEn: 'Natural Romanian uses "mi-e sete" for "I am thirsty" and bridges the second verb with "să" ("vreau să beau").',
  },
  {
    id: 'multi-pairs-01',
    type: 'match_pairs',
    category: 'CLQ',
    secondaryCategory: 'CAS',
    tier: 1,
    source: 'curated',
    instructionRo: 'Potrivește expresia din engleză cu româna de acasă:',
    instructionEn: 'Tap an English phrase on the left, then tap its natural Romanian match:',
    targetSentenceRo: 'mi-e foame',
    meaningEn: 'Everyday home expressions and family possession.',
    pairs: [
      { id: 'mp1-1', leftEn: 'I am hungry', rightRo: 'mi-e foame' },
      { id: 'mp1-2', leftEn: 'I am sleepy', rightRo: 'mi-e somn' },
      { id: 'mp1-3', leftEn: "Dad's car", rightRo: 'mașina tatălui' },
      { id: 'mp1-4', leftEn: "the cat's milk", rightRo: 'laptele pisicii' },
    ],
    explanationRo: 'Stările corpului folosesc „mi-e...”, iar posesia schimbă finalul cuvântului (-lui / -ii).',
    explanationEn: 'Feelings like hunger/sleepiness use "mi-e...", while possession uses endings "-lui" and "-ii".',
  },
  {
    id: 'multi-pairs-02',
    type: 'match_pairs',
    category: 'SUB',
    secondaryCategory: 'CLI',
    tier: 2,
    source: 'curated',
    instructionRo: 'Potrivește acțiunile din engleză cu româna naturală:',
    instructionEn: 'Match each English verb phrase to its Romanian partner:',
    targetSentenceRo: 'îmi place să citesc',
    meaningEn: 'Verb bridges with "să" and pronoun echoes with "pe".',
    pairs: [
      { id: 'mp2-1', leftEn: 'I like to read', rightRo: 'îmi place să citesc' },
      { id: 'mp2-2', leftEn: 'we must leave', rightRo: 'trebuie să plecăm' },
      { id: 'mp2-3', leftEn: 'I help the boys', rightRo: 'îi ajut pe băieți' },
      { id: 'mp2-4', leftEn: 'I listen to grandma', rightRo: 'o ascult pe bunica' },
    ],
    explanationRo: 'Două verbe se leagă cu „să”, iar persoanele primesc „pe” plus pronumele-ecou („îi”, „o”).',
    explanationEn: 'Second verbs always connect via "să", and human objects take "pe" + pronoun echo ("îi", "o").',
  },
  {
    id: 'multi-pairs-03',
    type: 'match_pairs',
    category: 'AGR',
    secondaryCategory: 'ORD',
    tier: 2,
    source: 'curated',
    instructionRo: 'Potrivește grupurile cu substantive și adjective acordate:',
    instructionEn: 'Match each English phrase to Romanian noun-first agreement:',
    targetSentenceRo: 'florile albastre',
    meaningEn: 'Noun-first word order and plural adjective endings.',
    pairs: [
      { id: 'mp3-1', leftEn: 'the red car', rightRo: 'mașina roșie' },
      { id: 'mp3-2', leftEn: 'the black dog', rightRo: 'câinele negru' },
      { id: 'mp3-3', leftEn: 'the blue flowers', rightRo: 'florile albastre' },
      { id: 'mp3-4', leftEn: 'the tall trees', rightRo: 'pomii înalți' },
    ],
    explanationRo: 'Substantivul articulat stă primul, urmat de adjectivul acordat în gen și număr.',
    explanationEn: 'In Romanian the definite noun comes first, followed by the adjective matching its gender and number.',
  },
  {
    id: 'multi-pairs-04',
    type: 'match_pairs',
    category: 'CLQ',
    secondaryCategory: 'SUB',
    tier: 4,
    source: 'curated',
    instructionRo: 'Potrivește expresiile idiomatice de nivel Meșter:',
    instructionEn: 'Match each English idiom to natural, idiomatic Romanian:',
    targetSentenceRo: 'abia aștept să te văd',
    meaningEn: 'Idiomatic Romanian expressions vs English calques.',
    pairs: [
      { id: 'mp4-1', leftEn: "I can't wait to see you", rightRo: 'abia aștept să te văd' },
      { id: 'mp4-2', leftEn: 'I changed my mind', rightRo: 'm-am răzgândit' },
      { id: 'mp4-3', leftEn: 'I realized the answer', rightRo: 'mi-am dat seama de răspuns' },
      { id: 'mp4-4', leftEn: 'take a photo', rightRo: 'fă o poză' },
    ],
    explanationRo: 'Expresiile autentice românești sună mult mai firesc decât traducerile cuvânt cu cuvânt!',
    explanationEn: 'Idiomatic Romanian phrases use reflexive verbs ("m-am răzgândit", "mi-am dat seama") rather than literal English words.',
  },
  // CEFR B1 Discourse Connectors (pentru că, ca să, deși, dacă) & 3 Tenses (trecut / prezent / viitor cu "o să")
  {
    id: 'b1-disc-01',
    type: 'word_bank',
    category: 'SUB',
    secondaryCategory: 'CLQ',
    tier: 3,
    source: 'curated',
    instructionRo: 'Construiește propoziția la timpul viitor (cu „o să”):',
    instructionEn: 'Build this spoken future-tense sentence (using "o să" + verb shift):',
    promptEn: 'Tomorrow my brother is going to go to grandma’s house.',
    targetSentenceRo: 'Mâine fratele meu o să meargă la casa bunicii.',
    meaningEn: 'Tomorrow my brother is going to go to grandma’s house.',
    correctTokens: ['Mâine', 'fratele', 'meu', 'o', 'să', 'meargă', 'la', 'casa', 'bunicii'],
    distractorTokens: ['merge', 'bunica'],
    explanationRo: 'În vorbirea de zi cu zi viitorul se formează cu „o să” + conjunctivul („o să meargă”), plus genitivul „casa bunicii”.',
    explanationEn: 'Spoken Romanian forms the future with "o să" + subjunctive ("o să meargă", not "o să merge") plus possessive "casa bunicii".',
  },
  {
    id: 'b1-disc-02',
    type: 'multiple_choice',
    category: 'SUB',
    tier: 3,
    source: 'curated',
    instructionRo: 'Alege cuvântul de legătură care arată SCOPUL („in order to / so that”):',
    instructionEn: 'Pick the B1 connector that expresses PURPOSE ("so that / in order to"):',
    sentenceBeforeGapRo: 'L-am chemat pe tata',
    sentenceAfterGapRo: 'mă ajute la bicicletă.',
    options: ['ca să', 'pentru', 'pentru că', 'deși'],
    correctIndex: 0,
    targetSentenceRo: 'L-am chemat pe tata ca să mă ajute la bicicletă.',
    meaningEn: 'I called Dad so that he could help me with my bike.',
    explanationRo: 'Când arătăm scopul unei acțiuni, folosim „ca să” urmat de verb („ca să mă ajute”), niciodată „pentru mă ajuta”.',
    explanationEn: 'To express purpose ("in order to / so that"), Romanian uses "ca să" + verb — never bare "pentru" before a verb.',
  },
  {
    id: 'b1-disc-03',
    type: 'multiple_choice',
    category: 'CLQ',
    tier: 3,
    source: 'curated',
    instructionRo: 'Alege conectorul care arată CAUZA („because”):',
    instructionEn: 'Choose the natural connector that explains WHY ("because"):',
    sentenceBeforeGapRo: 'Am rămas în casă',
    sentenceAfterGapRo: 'afară ploua foarte tare.',
    options: ['pentru că', 'ca să', 'pentru', 'dacă'],
    correctIndex: 0,
    targetSentenceRo: 'Am rămas în casă pentru că afară ploua foarte tare.',
    meaningEn: 'We stayed inside the house because it was raining heavily outside.',
    explanationRo: 'Pentru a explica motivul („because”), legăm propozițiile cu „pentru că” (sau „fiindcă”).',
    explanationEn: 'Use "pentru că" (because) to introduce a reason clause, and note unarticulated "în casă".',
  },
  {
    id: 'b1-disc-04',
    type: 'word_bank',
    category: 'CLQ',
    secondaryCategory: 'SUB',
    tier: 4,
    source: 'curated',
    instructionRo: 'Construiește fraza cu „deși” („although / even though”):',
    instructionEn: 'Build this B1 contrast sentence using "deși" (even though):',
    promptEn: 'Even though I was cold, I wanted to play football.',
    targetSentenceRo: 'Deși mi-era frig am vrut să joc fotbal.',
    meaningEn: 'Even though I was cold, I wanted to play football.',
    correctTokens: ['Deși', 'mi-era', 'frig', 'am', 'vrut', 'să', 'joc', 'fotbal'],
    distractorTokens: ['eram', 'rece', 'juca'],
    explanationRo: 'La trecut spunem „mi-era frig” (nu „eram rece”), iar „deși” introduce contrastul la nivel B1.',
    explanationEn: 'Past-tense feeling uses "mi-era frig" (not "eram rece"), introduced by B1 contrast connector "deși" (even though).',
  },
  {
    id: 'b1-disc-05',
    type: 'multiple_choice',
    category: 'SUB',
    secondaryCategory: 'CLQ',
    tier: 4,
    source: 'curated',
    instructionRo: 'Alege forma corectă pentru o condiție în viitor („If it is sunny tomorrow...”):',
    instructionEn: 'Choose the natural Romanian future conditional clause:',
    sentenceBeforeGapRo: 'Dacă mâine',
    sentenceAfterGapRo: ', o să urcăm pe munte cu bunicul.',
    options: ['o să fie soare', 'este fiind soare', 'o să este soare', 'va fi să soare'],
    correctIndex: 0,
    targetSentenceRo: 'Dacă mâine o să fie soare, o să urcăm pe munte cu bunicul.',
    meaningEn: 'If it is sunny tomorrow, we are going to climb the mountain with grandpa.',
    explanationRo: 'După „o să”, verbul „a fi” devine „o să fie” („Dacă mâine o să fie soare...”).',
    explanationEn: 'After future marker "o să", the verb "a fi" (to be) takes its subjunctive form "fie" ("o să fie").',
  },
  {
    id: 'b1-disc-06',
    type: 'spot_the_trap',
    category: 'CLQ',
    secondaryCategory: 'SUB',
    tier: 4,
    source: 'curated',
    instructionRo: 'Repară fraza tradusă mot-à-mot din engleză (trecut + viitor):',
    instructionEn: 'Fix the English calques in this two-tense B1 sentence:',
    flawedQuoteRo: 'Ieri am luat un test greu, dar mâine o să fac o poză cu echipa.',
    flawedLiteralEn: 'Trap: "am luat un test" (literal "took a test")',
    options: [
      'Ieri am dat un test greu, dar mâine o să fac o poză cu echipa.',
      'Ieri am luat un test greu, dar mâine o să iau o poză cu echipa.',
      'Ieri am făcut un test greu, dar mâine o să iau o poză cu echipa.',
    ],
    correctIndex: 0,
    targetSentenceRo: 'Ieri am dat un test greu, dar mâine o să fac o poză cu echipa.',
    meaningEn: 'Yesterday I took a hard test, business done, and tomorrow I will take a photo with the team.',
    explanationRo: 'În română „dăm un test” la școală (nu „luăm un test”) și „facem o poză” (nu „luăm o poză”).',
    explanationEn: 'English uses "take" for both tests and photos, whereas Romanian says "a da un test" and "a face o poză"!',
  },
  {
    id: 'b1-disc-07',
    type: 'match_pairs',
    category: 'SUB',
    secondaryCategory: 'CLQ',
    tier: 3,
    source: 'curated',
    instructionRo: 'Potrivește timpurile și cuvintele de legătură (Nivel B1):',
    instructionEn: 'Match each English B1 connector or tense to natural Romanian:',
    targetSentenceRo: 'o să mergem mâine',
    meaningEn: 'Past, present, future, and B1 discourse connectors.',
    pairs: [
      { id: 'b1p-1', leftEn: 'we went yesterday', rightRo: 'am mers ieri' },
      { id: 'b1p-2', leftEn: 'we will go tomorrow', rightRo: 'o să mergem mâine' },
      { id: 'b1p-3', leftEn: 'so that he helps me', rightRo: 'ca să mă ajute' },
      { id: 'b1p-4', leftEn: 'even though I was cold', rightRo: 'deși mi-era frig' },
    ],
    explanationRo: 'Stăpânirea lui „am mers / mergem / o să mergem” și a legăturilor „ca să / deși” este cheia nivelului B1!',
    explanationEn: 'Switching smoothly across past, present, and "o să" future while linking clauses with "ca să" and "deși" is core CEFR B1!',
  },
  {
    id: 'b1-disc-08',
    type: 'word_bank',
    category: 'CLI',
    secondaryCategory: 'CAS',
    tier: 4,
    source: 'curated',
    instructionRo: 'Construiește fraza completă de nivel B1:',
    instructionEn: 'Build this full B1 sentence combining Dative + Clitic + Subjunctive:',
    promptEn: 'I told Mum that I want to help Dad.',
    targetSentenceRo: 'I-am spus mamei că vreau să-l ajut pe tata.',
    meaningEn: 'I told Mum that I want to help Dad.',
    correctTokens: ['I-am', 'spus', 'mamei', 'că', 'vreau', 'să-l', 'ajut', 'pe', 'tata'],
    distractorTokens: ['la', 'mama', 'ajuta'],
    explanationRo: 'Combinăm dativul („i-am spus mamei”), conjuncția „că” și dublarea clitică după „să” („să-l ajut pe tata”).',
    explanationEn: 'A true B1 milestone sentence: dative "i-am spus mamei" + clause connector "că" + clitic-subjunctive "să-l ajut pe tata"!',
  },
];

// ============================================================================
// Lazy Singleton Builder Over All 6 Verified Content Banks (400+ Exercises)
// ============================================================================

let cachedUnifiedPool: PocExercise[] | null = null;

export function getUnifiedExercisePool(): PocExercise[] {
  if (cachedUnifiedPool) return cachedUnifiedPool;

  const pool: PocExercise[] = [...EXTRA_MULTI_CONCEPT_EXERCISES];

  // 1. QUEST_SETS (100 curated items across all 10 categories)
  for (const set of QUEST_SETS) {
    const inferredTier: PocDifficultyTier = set.id <= 3 ? 1 : set.id <= 7 ? 2 : 3;
    for (const q of set.questions) {
      const uniqueOpts = Array.from(
        new Set([q.authenticRom, ...q.options].map(normalizeRomanianDiacritics).filter(Boolean))
      );
      if (uniqueOpts.length < 2) continue;
      const correctIndex = uniqueOpts.indexOf(normalizeRomanianDiacritics(q.authenticRom));
      if (correctIndex < 0) continue;

      const trapClean = normalizeRomanianDiacritics(q.englishTrap.replace(/\s*\([^)]*\)\s*/g, '').trim());
      const enHint = extractParentheticalEnglish(q.englishTrap, q.bridge);

      const ex: SpotTheTrapPocExercise = {
        id: `qst-${q.id}`,
        type: 'spot_the_trap',
        category: q.category as PocCategoryCode,
        tier: inferredTier,
        source: 'curated',
        instructionRo: normalizeRomanianDiacritics(`${q.title} — ${q.situation}`),
        instructionEn: 'Avoid the literal English trap — pick the natural Romanian form:',
        flawedQuoteRo: trapClean || q.englishTrap,
        flawedLiteralEn: `English interference trap (${enHint})`,
        options: uniqueOpts.slice(0, 4),
        correctIndex,
        targetSentenceRo: normalizeRomanianDiacritics(q.authenticRom),
        meaningEn: enHint,
        explanationRo: stripLeadingFalsePraise(q.hint),
        explanationEn: stripLeadingFalsePraise(q.bridge),
      };
      pool.push(ex);
    }
  }

  // 2. CALQUE_BANK (36 items across Tiers 1–3)
  for (const item of CALQUE_BANK) {
    const uniqueOpts = Array.from(
      new Set([item.authenticRom, ...item.options].map(normalizeRomanianDiacritics).filter(Boolean))
    );
    const correctIndex = uniqueOpts.indexOf(normalizeRomanianDiacritics(item.authenticRom));
    if (uniqueOpts.length >= 2 && correctIndex >= 0) {
      const ex: SpotTheTrapPocExercise = {
        id: `clq-${item.id}`,
        type: 'spot_the_trap',
        category: 'CLQ',
        tier: item.difficulty as PocDifficultyTier,
        source: 'curated',
        instructionRo: normalizeRomanianDiacritics(item.promptContext),
        instructionEn: `How do you naturally say "${item.englishOriginal}" in Romanian?`,
        flawedQuoteRo: normalizeRomanianDiacritics(item.calqueSaid),
        flawedLiteralEn: `Word-for-word translation of "${item.englishOriginal}"`,
        options: uniqueOpts.slice(0, 3),
        correctIndex,
        targetSentenceRo: normalizeRomanianDiacritics(item.authenticRom),
        meaningEn: item.englishOriginal,
        explanationRo: stripLeadingFalsePraise(item.hint),
        explanationEn: stripLeadingFalsePraise(item.englishBridge),
      };
      pool.push(ex);
    }
  }

  // 3. CASE_BANK (36 items across Tiers 1–3)
  for (const item of CASE_BANK) {
    const cleanPrompt = normalizeRomanianDiacritics(item.promptSentence.replace(/\.{2,}$/, '').trim());
    const fullWords = item.options.map((ending) => {
      const cleanEnd = ending.replace(/^-/, '');
      return normalizeRomanianDiacritics(`${item.stem}${cleanEnd}`);
    });
    const correctWord = normalizeRomanianDiacritics(
      `${item.stem}${item.correctEnding.replace(/^-/, '')}`
    );
    // Add the realistic "la + bare" interference distractor!
    const laTrap = item.englishShape.split('(')[0]?.trim() || '';
    const laSuffix = laTrap.includes(' la ') ? `la ${laTrap.split(' la ')[1]?.trim()}` : '';
    const allOpts = Array.from(
      new Set([correctWord, ...(laSuffix ? [normalizeRomanianDiacritics(laSuffix)] : []), ...fullWords])
    ).slice(0, 4);
    const correctIdx = allOpts.indexOf(correctWord);
    const meaning = extractParentheticalEnglish(item.englishShape, item.englishBridge);

    if (correctIdx >= 0 && allOpts.length >= 2) {
      const mc: MultipleChoicePocExercise = {
        id: `cas-${item.id}`,
        type: 'multiple_choice',
        category: 'CAS',
        tier: item.difficulty as PocDifficultyTier,
        source: 'curated',
        instructionRo:
          item.dativeOrGenitive === 'dativ'
            ? 'Cui? Alege forma corectă (fără „la”):'
            : 'A cui? Alege posesorul cu terminația corectă:',
        instructionEn:
          item.dativeOrGenitive === 'dativ'
            ? 'To whom? Pick the natural Romanian dative ending:'
            : 'Whose is it? Pick the natural Romanian possessive ending:',
        sentenceBeforeGapRo: cleanPrompt,
        sentenceAfterGapRo: '.',
        options: allOpts,
        correctIndex: correctIdx,
        targetSentenceRo: normalizeRomanianDiacritics(item.correctAnswer),
        meaningEn: meaning,
        explanationRo: stripLeadingFalsePraise(item.hint),
        explanationEn: stripLeadingFalsePraise(item.englishBridge),
      };
      pool.push(mc);
    }
  }

  // 4. SUBJUNCTIVE_BANK (36 items across Tiers 1–3 — converted into both multiple_choice and word_bank!)
  SUBJUNCTIVE_BANK.forEach((item, idx) => {
    const meaning = extractParentheticalEnglish(item.englishShape, item.englishBridge);
    const cleanTrigger = normalizeRomanianDiacritics(item.triggerVerb.replace(/\.{2,}$/, '').trim());
    const opts = Array.from(new Set(item.options.map(normalizeRomanianDiacritics).filter(Boolean)));
    const corrIdx = opts.indexOf(normalizeRomanianDiacritics(item.correctPhrase));

    if (idx % 2 === 0 && corrIdx >= 0 && opts.length >= 2) {
      const mc: MultipleChoicePocExercise = {
        id: `sub-mc-${item.id}`,
        type: 'multiple_choice',
        category: 'SUB',
        tier: item.difficulty as PocDifficultyTier,
        source: 'curated',
        instructionRo: 'Completează acțiunea folosind puntea „să”:',
        instructionEn: 'Complete the sentence by connecting the second verb with "să":',
        sentenceBeforeGapRo: cleanTrigger,
        sentenceAfterGapRo: '.',
        options: opts.slice(0, 4),
        correctIndex: corrIdx,
        targetSentenceRo: normalizeRomanianDiacritics(item.fullCorrect),
        meaningEn: meaning,
        explanationRo: stripLeadingFalsePraise(item.hint),
        explanationEn: stripLeadingFalsePraise(item.englishBridge),
      };
      pool.push(mc);
    } else {
      const tokens = splitTokensClean(item.fullCorrect);
      if (tokens.length >= 3 && tokens.length <= 10) {
        const wb: WordBankPocExercise = {
          id: `sub-wb-${item.id}`,
          type: 'word_bank',
          category: 'SUB',
          tier: (item.difficulty >= 3 ? 4 : item.difficulty + 1) as PocDifficultyTier,
          source: 'curated',
          instructionRo: 'Construiește propoziția în română (nu uita puntea „să”!):',
          instructionEn: 'Tap the words in order to translate (remember the "să" bridge!):',
          promptEn: meaning.charAt(0).toUpperCase() + meaning.slice(1) + '.',
          targetSentenceRo: normalizeRomanianDiacritics(item.fullCorrect),
          meaningEn: meaning,
          correctTokens: tokens,
          distractorTokens: ['pentru', 'la'].filter(
            (d) => !tokens.some((t) => t.toLowerCase() === d)
          ),
          explanationRo: stripLeadingFalsePraise(item.hint),
          explanationEn: stripLeadingFalsePraise(item.englishBridge),
        };
        pool.push(wb);
      }
    }
  });

  // 5. NUMBER_BANK (36 items across Tiers 1–3)
  for (const item of NUMBER_BANK) {
    const opts = Array.from(new Set(item.options.map(normalizeRomanianDiacritics).filter(Boolean)));
    const corrIdx = opts.indexOf(normalizeRomanianDiacritics(item.correctPhrase));
    if (corrIdx >= 0 && opts.length >= 2) {
      const mc: MultipleChoicePocExercise = {
        id: `num-${item.id}`,
        type: 'multiple_choice',
        category: 'NUM',
        tier: item.difficulty as PocDifficultyTier,
        source: 'curated',
        instructionRo: `Cum numărăm corect: ${normalizeRomanianDiacritics(item.numberDisplay)} + ${normalizeRomanianDiacritics(item.noun)}?`,
        instructionEn:
          item.category === 'de_rule'
            ? 'Does this number connect directly (1–19) or need "de" (20 and up)?'
            : 'Match the number form to the noun gender:',
        sentenceBeforeGapRo: 'Am numărat',
        sentenceAfterGapRo: '.',
        options: opts.slice(0, 4),
        correctIndex: corrIdx,
        targetSentenceRo: normalizeRomanianDiacritics(item.correctPhrase),
        meaningEn: `${item.numberDisplay.split(' ')[0]} ${item.noun}`,
        explanationRo: stripLeadingFalsePraise(item.hint),
        explanationEn: stripLeadingFalsePraise(item.englishBridge),
      };
      pool.push(mc);
    }
  }

  // 6. ARTICLE_BANK (36 items across Tiers 1–3)
  for (const item of ARTICLE_BANK) {
    const cleanPrompt = normalizeRomanianDiacritics(item.promptContext.replace(/\.{2,}$/, '').trim());
    let opts: string[] = [];
    if (item.category === 'prepozitie') {
      opts = item.options.map((o) =>
        normalizeRomanianDiacritics(o.replace(/\s*\([^)]*\)\s*/g, '').trim())
      );
    } else {
      const bare = normalizeRomanianDiacritics(item.bareWord);
      const art = normalizeRomanianDiacritics(item.articledWord);
      const wrongUl = bare.endsWith('ă') ? `${bare.slice(0, -1)}ul` : `${bare}a`;
      opts = Array.from(new Set([art, bare, wrongUl, `the ${bare}`]));
    }

    const corrText = normalizeRomanianDiacritics(item.articledWord);
    const uniqueOpts = Array.from(new Set([corrText, ...opts])).slice(0, 4);
    const corrIdx = uniqueOpts.indexOf(corrText);

    if (corrIdx >= 0 && uniqueOpts.length >= 2) {
      const mc: MultipleChoicePocExercise = {
        id: `art-${item.id}`,
        type: 'multiple_choice',
        category: 'ART',
        tier: (item.category === 'prepozitie' && item.difficulty >= 3
          ? 4
          : item.difficulty) as PocDifficultyTier,
        source: 'curated',
        instructionRo:
          item.category === 'prepozitie'
            ? 'După prepoziție: cu articol sau fără articol?'
            : `Cum articulăm cuvântul „${normalizeRomanianDiacritics(item.bareWord)}”?`,
        instructionEn:
          item.category === 'prepozitie'
            ? 'Watch the preposition rule: standalone noun vs noun with description!'
            : 'Attach the definite "the" ending to the noun:',
        sentenceBeforeGapRo: cleanPrompt,
        sentenceAfterGapRo: '!',
        options: uniqueOpts,
        correctIndex: corrIdx,
        targetSentenceRo: corrText,
        meaningEn: extractParentheticalEnglish(item.englishBridge, item.englishBridge),
        explanationRo: stripLeadingFalsePraise(item.hint),
        explanationEn: stripLeadingFalsePraise(item.englishBridge),
      };
      pool.push(mc);
    }
  }

  // 7. ROMANIAN_DICTIONARY (78 nouns -> GEN counting multiple_choice + grouped 4-item match_pairs!)
  ROMANIAN_DICTIONARY.forEach((entry) => {
    const sgArt = entry.gender === 'feminin' ? 'o' : 'un';
    const plNum = entry.gender === 'masculin' ? 'doi' : 'două';
    const correctCounted = `${sgArt} ${entry.word}, ${plNum} ${entry.plural}`;

    const wrong1 =
      entry.gender === 'feminin'
        ? `un ${entry.word}, doi ${entry.plural}`
        : entry.gender === 'neutru'
          ? `un ${entry.word}, doi ${entry.plural}`
          : `o ${entry.word}, două ${entry.plural}`;
    const wrong2 =
      entry.gender === 'neutru'
        ? `o ${entry.word}, două ${entry.plural}`
        : `un ${entry.word}, două ${entry.plural}`;

    const uniqueOpts = Array.from(new Set([correctCounted, wrong1, wrong2]));

    const mc: MultipleChoicePocExercise = {
      id: `dic-gen-${entry.id}`,
      type: 'multiple_choice',
      category: 'GEN',
      tier: entry.difficulty as PocDifficultyTier,
      source: 'curated',
      instructionRo: `Cum numărăm în română „${entry.word}” (${entry.english}) la singular și plural?`,
      instructionEn: `Pick the right gender & counting pair for "${entry.english}":`,
      sentenceBeforeGapRo: 'Numărăm corect:',
      sentenceAfterGapRo: '.',
      options: uniqueOpts,
      correctIndex: 0,
      targetSentenceRo: correctCounted,
      meaningEn: `one ${entry.english}, two ${entry.english}s`,
      explanationRo: stripLeadingFalsePraise(entry.hint),
      explanationEn: stripLeadingFalsePraise(entry.englishBridge),
    };
    pool.push(mc);
  });

  // Group dictionary entries in chunks of 4 into fast EN <-> RO definite/counted Match-Pairs exercises
  for (let i = 0; i + 3 < ROMANIAN_DICTIONARY.length; i += 6) {
    const slice = ROMANIAN_DICTIONARY.slice(i, i + 4);
    const tier = Math.max(...slice.map((s) => s.difficulty)) as PocDifficultyTier;
    const mp: MatchPairsPocExercise = {
      id: `dic-pairs-${i}`,
      type: 'match_pairs',
      category: 'GEN',
      secondaryCategory: 'ART',
      tier,
      source: 'curated',
      instructionRo: 'Potrivește cuvintele cu forma lor numărată în română:',
      instructionEn: 'Match each English word to its singular & plural Romanian gender form:',
      targetSentenceRo: `${slice[0].gender === 'feminin' ? 'o' : 'un'} ${slice[0].word}, ${
        slice[0].gender === 'masculin' ? 'doi' : 'două'
      } ${slice[0].plural}`,
      meaningEn: slice.map((s) => s.english).join(', '),
      pairs: slice.map((s, idx) => ({
        id: `dp-${i}-${idx}`,
        leftEn: `a ${s.english} / two`,
        rightRo: `${s.gender === 'feminin' ? 'o' : 'un'} ${s.word}, ${
          s.gender === 'masculin' ? 'doi' : 'două'
        } ${s.plural}`,
      })),
      explanationRo:
        'Masculinul numără „un / doi”, femininul „o / două”, iar neutrul „un / două”.',
      explanationEn:
        'Masculine uses "un / doi", feminine uses "o / două", and neuter switches from "un" (singular) to "două" (plural)!',
    };
    pool.push(mp);
  }

  cachedUnifiedPool = pool;
  return pool;
}
