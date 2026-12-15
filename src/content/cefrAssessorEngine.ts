// src/content/cefrAssessorEngine.ts — Adaptive 4-Dimension CEFR Youth B1 Heritage Assessor Engine (A1+ -> B1+)
// Evaluates an 8-year-old heritage speaker across 4 dimensions:
//   1. Comprehension (Listening & Reading short stories: A2 -> B1+)
//   2. Morphosyntax / Grammar Accuracy (CAT-adaptive staircase across the 10 interference categories: A1+ -> B1+)
//   3. Idioms, 3 Tenses & B1 Discourse Connectors (A2 -> B1+)
//   4. Active Sentence Production (2 open narrative/opinion prompts graded via Gemini rubric or deterministic analyzer)

import { readScopedStorage, writeScopedStorage } from '../storage/profileScope';
import {
  ALL_CATEGORIES,
  PracticeBufferStore,
} from '../storage/practiceBufferStore';
import {
  normalizeRomanianDiacritics,
  type PocCategoryCode,
  type PocDifficultyTier,
} from './pocPracticeEngine';

export type CefrBand = 'A1+' | 'A2' | 'A2+' | 'B1' | 'B1+';

export type CefrSkillDimension =
  | 'comprehension'
  | 'grammar'
  | 'discourse_tenses'
  | 'production';

export const CEFR_BAND_NUMERIC: Record<CefrBand, number> = {
  'A1+': 1,
  A2: 2,
  'A2+': 3,
  B1: 4,
  'B1+': 5,
};

export const NUMERIC_TO_CEFR_BAND: Record<number, CefrBand> = {
  1: 'A1+',
  2: 'A2',
  3: 'A2+',
  4: 'B1',
  5: 'B1+',
};

export const CEFR_BAND_META: Record<
  CefrBand,
  {
    badgeRo: string;
    titleEn: string;
    summaryRo: string;
    summaryEn: string;
    color: string;
    recommendedTier: PocDifficultyTier;
    recommendedCompletedPractices: number;
  }
> = {
  'A1+': {
    badgeRo: 'CEFR A1+ · Început de Drum',
    titleEn: 'CEFR A1+ · Heritage Foundation',
    summaryRo: 'Înțelegi cuvinte familiare de acasă și construiești propoziții scurte cu sprijin.',
    summaryEn: 'Understands familiar home expressions and builds short simple phrases; ready to master core gender and endings.',
    color: '#2E7D32',
    recommendedTier: 1,
    recommendedCompletedPractices: 0,
  },
  A2: {
    badgeRo: 'CEFR A2 · Călător de Bază',
    titleEn: 'CEFR A2 · Everyday Home Speaker',
    summaryRo: 'Comunici natural despre familie, școală și jocuri, dar structurile englezești încă apar la cazuri și acord.',
    summaryEn: 'Communicates comfortably on everyday home topics, with common English interference on cases, articles, and calques.',
    color: '#2E7D32',
    recommendedTier: 1,
    recommendedCompletedPractices: 15,
  },
  'A2+': {
    badgeRo: 'CEFR A2+ · În Pragul lui B1',
    titleEn: 'CEFR A2+ · Strong Heritage / Approaching B1',
    summaryRo: 'Înțelegere foarte bună și vocabular bogat! Mai sunt câteva detalii fine (genitiv, pronume-ecou, conectori) până la B1.',
    summaryEn: 'Classic heritage profile: comprehension is near B1, with a few targeted grammar patterns needed to lock in full B1!',
    color: '#2F5D8A',
    recommendedTier: 2,
    recommendedCompletedPractices: 35,
  },
  B1: {
    badgeRo: 'CEFR B1 · Vorbitor Independent Confirmat',
    titleEn: 'CEFR B1 · Confirmed Independent Young Speaker',
    summaryRo: 'Nivelul B1 este confirmat! Înțelegi povești cu mai multe idei, folosești trecut/prezent/viitor și eviți capcanele din engleză.',
    summaryEn: 'Confirmed CEFR B1! Connects multi-clause ideas (because, so that, even though), switches tenses, and controls Romanian grammar.',
    color: '#B2720E',
    recommendedTier: 3,
    recommendedCompletedPractices: 65,
  },
  'B1+': {
    badgeRo: 'CEFR B1+ · Meșter al Limbii Române',
    titleEn: 'CEFR B1+ · Advanced Heritage Mastery',
    summaryRo: 'Depășești nivelul B1! Stăpânești nuanțele fine ale articolului, dublării clitice și expresiilor idiomatice românești.',
    summaryEn: 'Exceeds Youth B1! Controls subtle Romanian contrasts (preposition definiteness, clitic doubling, idioms, and fluent production).',
    color: '#8C4A27',
    recommendedTier: 4,
    recommendedCompletedPractices: 90,
  },
};

export const SKILL_LABELS: Record<
  CefrSkillDimension,
  { ro: string; en: string; icon: string }
> = {
  comprehension: {
    ro: 'Înțelegere & Poveste',
    en: 'Story & Listening Comprehension',
    icon: '🎧',
  },
  grammar: {
    ro: 'Gramatică & Structură',
    en: 'Grammar & Interference Control',
    icon: '🧩',
  },
  discourse_tenses: {
    ro: 'Timpuri, Conectori & Expresii',
    en: 'Tenses, Connectors & Natural Idioms',
    icon: '⏳',
  },
  production: {
    ro: 'Exprimare Activă',
    en: 'Active Spoken / Written Production',
    icon: '✍️',
  },
};

export interface CefrChoiceQuestion {
  id: string;
  kind: 'choice';
  dimension: 'comprehension' | 'grammar' | 'discourse_tenses';
  targetBand: CefrBand;
  category?: PocCategoryCode;
  storyRo?: string;          // For comprehension micro-stories (playable with 🔊 audio!)
  instructionRo: string;
  instructionEn: string;
  questionRo: string;
  options: string[];
  correctIndex: number;
  diagnosticNoteEn: string;
}

export interface CefrProductionPrompt {
  id: string;
  kind: 'production';
  dimension: 'production';
  targetBand: 'B1';
  titleRo: string;
  instructionRo: string;
  instructionEn: string;
  starterHintEn: string;
  expectedMarkers: ('past' | 'future' | 'reason')[];
}

export type CefrAssessmentStep = CefrChoiceQuestion | CefrProductionPrompt;

export interface ProductionRubricEvaluation {
  band: CefrBand;
  numericScore: number; // 1..5
  feedbackRo: string;
  feedbackEn: string;
  strengthsEn: string[];
  nextStepEn: string;
  source: 'gemini' | 'deterministic';
}

export interface CefrAssessmentResult {
  assessmentId: string;
  completedAt: string;
  overallBand: CefrBand;
  b1Confirmed: boolean;
  overallScoreNumeric: number;
  dimensionBands: Record<CefrSkillDimension, CefrBand>;
  dimensionNumeric: Record<CefrSkillDimension, number>;
  missedCategories: PocCategoryCode[];
  productionEvaluations: Array<{
    promptId: string;
    responseRo: string;
    evaluation: ProductionRubricEvaluation;
  }>;
  summaryRo: string;
  summaryEn: string;
}

// ============================================================================
// Curated Multi-Variant CEFR Assessment Item Pools (Rotating so retakes stay fresh)
// ============================================================================

export const COMPREHENSION_POOL: CefrChoiceQuestion[] = [
  {
    id: 'cefr-comp-a2-1',
    kind: 'choice',
    dimension: 'comprehension',
    targetBand: 'A2',
    storyRo:
      'Sâmbătă dimineața, Matei a mers cu bunicul în parc ca să joace fotbal. După o oră le-a fost sete, așa că s-au oprit la fântână și au băut apă rece.',
    instructionRo: 'Citește sau ascultă povestea scurtă și răspunde la întrebare:',
    instructionEn: 'Read or listen to the short story and choose the right answer:',
    questionRo: 'De ce s-au oprit Matei și bunicul lângă fântână?',
    options: [
      'Pentru că le-a fost sete după fotbal.',
      'Pentru că a început să plouă tare.',
      'Pentru că și-au pierdut mingea în iarbă.',
      'Pentru că trebuiau să meargă la școală.',
    ],
    correctIndex: 0,
    diagnosticNoteEn: 'A2 literal & causal story comprehension',
  },
  {
    id: 'cefr-comp-a2-2',
    kind: 'choice',
    dimension: 'comprehension',
    targetBand: 'A2',
    storyRo:
      'Ana își caută ghiozdanul albastru înainte să plece la școală. Mama îi spune că l-a văzut în bucătărie, chiar lângă masa mare.',
    instructionRo: 'Citește sau ascultă povestea scurtă și răspunde la întrebare:',
    instructionEn: 'Read or listen to the short story and choose the right answer:',
    questionRo: 'Unde se află ghiozdanul Anei?',
    options: [
      'În bucătărie, lângă masa mare.',
      'În mașina tatălui.',
      'Sub patul din dormitor.',
      'În curtea școlii.',
    ],
    correctIndex: 0,
    diagnosticNoteEn: 'A2 everyday detail comprehension',
  },
  {
    id: 'cefr-comp-b1-1',
    kind: 'choice',
    dimension: 'comprehension',
    targetBand: 'B1',
    storyRo:
      'Deși afară bătea vântul și îi era puțin frig, Radu nu a vrut să rămână în cabană. Și-a luat geaca groasă și a urcat pe cărare ca să vadă cascada împreună cu sora lui.',
    instructionRo: 'Ascultă sau citește textul de nivel B1 și alege răspunsul corect:',
    instructionEn: 'Read or listen to this B1 passage and answer the comprehension question:',
    questionRo: 'Ce a ales să facă Radu, chiar dacă afară era frig?',
    options: [
      'S-a îmbrăcat gros și a urcat să vadă cascada cu sora lui.',
      'A rămas în cabană lângă foc până a doua zi.',
      'S-a întors acasă fiindcă și-a uitat geaca.',
      'A așteptat să se oprească vântul înainte să iasă.',
    ],
    correctIndex: 0,
    diagnosticNoteEn: 'B1 concession ("deși") and purpose ("ca să") comprehension',
  },
  {
    id: 'cefr-comp-b1-2',
    kind: 'choice',
    dimension: 'comprehension',
    targetBand: 'B1',
    storyRo:
      'Elena voia să construiască un castel în Minecraft, dar și-a dat seama că nu mai avea destule blocuri de piatră. Atunci l-a rugat pe fratele ei să o ajute în mină timp de douăzeci de minute.',
    instructionRo: 'Ascultă sau citește textul de nivel B1 și alege răspunsul corect:',
    instructionEn: 'Read or listen to this B1 passage and answer the comprehension question:',
    questionRo: 'De ce a avut Elena nevoie de ajutorul fratelui ei?',
    options: [
      'Nu avea suficiente blocuri de piatră pentru castel.',
      'Nu știa cum să deschidă jocul pe tabletă.',
      'Castelul ei fusese deja terminat ieri.',
      'Fratele ei voia să joace fotbal în grădină.',
    ],
    correctIndex: 0,
    diagnosticNoteEn: 'B1 idiomatic realization ("și-a dat seama") & multi-clause comprehension',
  },
  {
    id: 'cefr-comp-b1p-1',
    kind: 'choice',
    dimension: 'comprehension',
    targetBand: 'B1+',
    storyRo:
      'Bunicul le-a promis nepoților că, dacă își termină temele până la prânz, o să-i ducă la atelierul de ceramică din Horezu. Copiii s-au apucat imediat de scris, fiindcă abia așteptau să modeleze câte o cană din lut.',
    instructionRo: 'Citește sau ascultă textul și alege concluzia potrivită:',
    instructionEn: 'Read or listen carefully and infer why the children acted right away:',
    questionRo: 'De ce s-au apucat copiii imediat de teme?',
    options: [
      'Erau nerăbdători să meargă la atelier și să modeleze lutul.',
      'Se temeau că atelierul s-a închis deja la prânz.',
      'Bunicul le ceruse să cumpere două căni din piață.',
      'Nu aveau voie să iasă din cameră toată săptămâna.',
    ],
    correctIndex: 0,
    diagnosticNoteEn: 'B1+ reported promise, conditional ("dacă"), and idiom ("abia așteptau")',
  },
];

export const GRAMMAR_STAIRCASE_POOL: CefrChoiceQuestion[] = [
  // A1+ items
  {
    id: 'cefr-gr-a1p-1',
    kind: 'choice',
    dimension: 'grammar',
    targetBand: 'A1+',
    category: 'GEN',
    instructionRo: 'Alege varianta corectă:',
    instructionEn: 'Choose the grammatically accurate Romanian sentence:',
    questionRo: 'În gară am văzut ___ și o bicicletă nouă.',
    options: ['două trenuri', 'doi trenuri', 'două tren', 'un trenuri'],
    correctIndex: 0,
    diagnosticNoteEn: 'Neuter plural counting with "două"',
  },
  {
    id: 'cefr-gr-a1p-2',
    kind: 'choice',
    dimension: 'grammar',
    targetBand: 'A1+',
    category: 'ART',
    instructionRo: 'Alege varianta corectă:',
    instructionEn: 'Choose the sentence with the right definite noun form:',
    questionRo: '___ aleargă vesel prin curte după minge.',
    options: ['Câinele', 'The câine', 'Câineul', 'Câinea'],
    correctIndex: 0,
    diagnosticNoteEn: 'Postposed definite article "-le"',
  },
  // A2 items
  {
    id: 'cefr-gr-a2-1',
    kind: 'choice',
    dimension: 'grammar',
    targetBand: 'A2',
    category: 'CAS',
    instructionRo: 'Completează propoziția în română naturală:',
    instructionEn: 'Complete the sentence with the natural Romanian possessive form:',
    questionRo: 'Weekendul acesta mergem în vizită la ___.',
    options: ['casa bunicii', 'casa la bunica', 'bunica casă', 'casa bunica'],
    correctIndex: 0,
    diagnosticNoteEn: 'Feminine genitive "-ii" vs English "la" interference',
  },
  {
    id: 'cefr-gr-a2-2',
    kind: 'choice',
    dimension: 'grammar',
    targetBand: 'A2',
    category: 'SUB',
    instructionRo: 'Completează propoziția:',
    instructionEn: 'Choose the natural verb connection:',
    questionRo: 'După ce mâncăm, ___ în parc cu trotineta.',
    options: ['vreau să merg', 'vreau merg', 'vreau la mers', 'vreau să merge'],
    correctIndex: 0,
    diagnosticNoteEn: '1st-person subjunctive "să" bridge',
  },
  {
    id: 'cefr-gr-a2-3',
    kind: 'choice',
    dimension: 'grammar',
    targetBand: 'A2',
    category: 'ORD',
    instructionRo: 'Alege ordinea și acordul natural:',
    instructionEn: 'Pick the natural word order and adjective agreement:',
    questionRo: 'Pe stradă a trecut repede ___.',
    options: ['o mașină roșie', 'o roșie mașină', 'o mașină roșu', 'un mașină roșie'],
    correctIndex: 0,
    diagnosticNoteEn: 'Noun-first word order + feminine adjective agreement',
  },
  // A2+ items
  {
    id: 'cefr-gr-a2p-1',
    kind: 'choice',
    dimension: 'grammar',
    targetBand: 'A2+',
    category: 'NUM',
    instructionRo: 'Completează propoziția:',
    instructionEn: 'Select the accurate Romanian number + noun structure:',
    questionRo: 'În coșul de la piață bunica a numărat ___.',
    options: ['douăzeci și cinci de mere', 'douăzeci și cinci mere', 'douăzeci și cinci a mere', 'douăzeci cinci mere'],
    correctIndex: 0,
    diagnosticNoteEn: 'Numeral >= 20 requiring "de" connector',
  },
  {
    id: 'cefr-gr-a2p-2',
    kind: 'choice',
    dimension: 'grammar',
    targetBand: 'A2+',
    category: 'POS',
    instructionRo: 'Completează spațiul liber:',
    instructionEn: 'Choose the matching possessive article:',
    questionRo: 'La petrecere au venit doi colegi ___ de la clubul de înot.',
    options: ['ai mei', 'al meu', 'ale mele', 'a mea'],
    correctIndex: 0,
    diagnosticNoteEn: 'Masculine plural possessive agreement ("ai mei")',
  },
  {
    id: 'cefr-gr-a2p-3',
    kind: 'choice',
    dimension: 'grammar',
    targetBand: 'A2+',
    category: 'CLI',
    instructionRo: 'Completează propoziția:',
    instructionEn: 'Pick the natural Romanian form when referring to a specific person:',
    questionRo: 'La poarta școlii ___ în fiecare după-amiază.',
    options: ['îl aștept pe tata', 'aștept tata', 'aștept pentru tata', 'o aștept pe tata'],
    correctIndex: 0,
    diagnosticNoteEn: 'Present-tense masculine clitic doubling + "pe"',
  },
  // B1 items
  {
    id: 'cefr-gr-b1-1',
    kind: 'choice',
    dimension: 'grammar',
    targetBand: 'B1',
    category: 'CLI',
    instructionRo: 'Alege forma corectă la timpul trecut:',
    instructionEn: 'Choose the accurate B1 past-tense structure:',
    questionRo: 'Ieri după-amiază ___ ca să-i arăt desenul meu.',
    options: [
      'am chemat-o pe Maria',
      'am chemat Maria',
      'o am chemat pe Maria',
      'l-am chemat pe Maria',
    ],
    correctIndex: 0,
    diagnosticNoteEn: 'B1 past-tense feminine enclitic "-o" + "pe"',
  },
  {
    id: 'cefr-gr-b1-2',
    kind: 'choice',
    dimension: 'grammar',
    targetBand: 'B1',
    category: 'SUB',
    instructionRo: 'Alege forma corectă după „să” la persoana a III-a:',
    instructionEn: 'Choose the accurate 3rd-person subjunctive verb form:',
    questionRo: 'Colegul meu de bancă vrea ___ la concursul de șah.',
    options: [
      'să participe și să câștige',
      'să participă și să câștigă',
      'participă și câștigă',
      'pentru a participă și câștigă',
    ],
    correctIndex: 0,
    diagnosticNoteEn: 'B1 3rd-person subjunctive morphology (-ă -> -e)',
  },
  {
    id: 'cefr-gr-b1-3',
    kind: 'choice',
    dimension: 'grammar',
    targetBand: 'B1',
    category: 'CAS',
    instructionRo: 'Alege varianta corectă (cazul dativ „Cui?”):',
    instructionEn: 'Select the accurate dative + clitic structure:',
    questionRo: 'De ziua ei, ___ o felicitare desenată de mine.',
    options: [
      'i-am dăruit mamei',
      'am dăruit la mama',
      'i-am dăruit la mamei',
      'am dăruit mama',
    ],
    correctIndex: 0,
    diagnosticNoteEn: 'B1 dative inflection + dative clitic ("i-am dăruit mamei")',
  },
  // B1+ items
  {
    id: 'cefr-gr-b1p-1',
    kind: 'choice',
    dimension: 'grammar',
    targetBand: 'B1+',
    category: 'ART',
    instructionRo: 'Alege varianta care respectă regula prepozițiilor cu și fără adjectiv:',
    instructionEn: 'Choose the sentence with exact definite-article control after prepositions:',
    questionRo: 'Am intrat ___ și am așezat farfuriile ___.',
    options: [
      'în casă ... pe masa mare',
      'în casa ... pe masă mare',
      'în casa ... pe masa',
      'în casă ... pe masă mare',
    ],
    correctIndex: 0,
    diagnosticNoteEn: 'B1+ contrast: bare "în casă" vs modified "pe masa mare"',
  },
  {
    id: 'cefr-gr-b1p-2',
    kind: 'choice',
    dimension: 'grammar',
    targetBand: 'B1+',
    category: 'POS',
    instructionRo: 'Alege acordul complet corect în frază:',
    instructionEn: 'Pick the sentence with exact plural possessive and genitive agreement:',
    questionRo: 'Toate ___ sunt păstrate în dulapul surorii mele.',
    options: [
      'jucăriile noi ale copiilor',
      'jucăriile noi ai copiilor',
      'jucării noi al copiilor',
      'jucăriile nouă a copiilor',
    ],
    correctIndex: 0,
    diagnosticNoteEn: 'B1+ feminine plural possessive article "ale" + plural genitive "-lor"',
  },
];

export const DISCOURSE_TENSES_POOL: CefrChoiceQuestion[] = [
  {
    id: 'cefr-dt-a2-1',
    kind: 'choice',
    dimension: 'discourse_tenses',
    targetBand: 'A2',
    category: 'CLQ',
    instructionRo: 'Alege expresia românească firească:',
    instructionEn: 'Choose the natural everyday Romanian phrasing:',
    questionRo: 'Când ajung acasă de la antrenament, îi spun tatălui: „___!”',
    options: [
      'Mi-e o foame de lup și vreau să fac un duș',
      'Sunt foarte foame și vreau să iau un duș',
      'Am foame mare și iau o baie de duș',
      'Sunt flămândă de lup și fac o luare de duș',
    ],
    correctIndex: 0,
    diagnosticNoteEn: 'A2 idiom control ("mi-e foame", "fac un duș")',
  },
  {
    id: 'cefr-dt-a2p-1',
    kind: 'choice',
    dimension: 'discourse_tenses',
    targetBand: 'A2+',
    category: 'CLQ',
    instructionRo: 'Cum exprimăm durata unei acțiuni care continuă și azi?',
    instructionEn: 'Choose the natural Romanian way to express ongoing duration ("for 4 years"):',
    questionRo: 'Familia noastră locuiește în acest oraș ___ și avem mulți prieteni.',
    options: ['de patru ani', 'pentru patru ani', 'din patru ani', 'în patru ani'],
    correctIndex: 0,
    diagnosticNoteEn: 'A2+ ongoing duration with "de" vs English "for" calque',
  },
  {
    id: 'cefr-dt-b1-1',
    kind: 'choice',
    dimension: 'discourse_tenses',
    targetBand: 'B1',
    category: 'SUB',
    instructionRo: 'Alege conectorul și timpul verbal potrivit (trecut + scop):',
    instructionEn: 'Select the natural B1 purpose connector and verb form:',
    questionRo: 'Ieri mi-am luat umbrela ___ nu mă ude ploaia pe drum.',
    options: ['ca să', 'pentru ca', 'pentru să', 'deoarece să'],
    correctIndex: 0,
    diagnosticNoteEn: 'B1 negative purpose clause ("ca să nu mă ude")',
  },
  {
    id: 'cefr-dt-b1-2',
    kind: 'choice',
    dimension: 'discourse_tenses',
    targetBand: 'B1',
    category: 'SUB',
    instructionRo: 'Alege forma naturală la timpul viitor vorbit:',
    instructionEn: 'Pick the accurate spoken future tense form for next weekend:',
    questionRo: 'Weekendul viitor vărul meu ___ la noi și ___ împreună în pădure.',
    options: [
      'o să vină ... o să mergem',
      'o să vine ... o să mergem',
      'va să vină ... o să merge',
      'este venind ... mergem să',
    ],
    correctIndex: 0,
    diagnosticNoteEn: 'B1 spoken future ("o să vină / o să mergem")',
  },
  {
    id: 'cefr-dt-b1p-1',
    kind: 'choice',
    dimension: 'discourse_tenses',
    targetBand: 'B1+',
    category: 'CLQ',
    instructionRo: 'Alege expresia idiomatică de nivel B1+:',
    instructionEn: 'Pick the natural idiomatic B1+ sentence:',
    questionRo: 'La început voiam să aleg tricoul verde, dar până la urmă ___ și l-am luat pe cel albastru.',
    options: [
      'm-am răzgândit',
      'mi-am schimbat mintea',
      'am întors gândul meu',
      'am făcut altă minte',
    ],
    correctIndex: 0,
    diagnosticNoteEn: 'B1+ reflexive idiom ("m-am răzgândit" vs calque "mi-am schimbat mintea")',
  },
];

export const PRODUCTION_PROMPTS: [CefrProductionPrompt, CefrProductionPrompt] = [
  {
    id: 'cefr-prod-1-tenses',
    kind: 'production',
    dimension: 'production',
    targetBand: 'B1',
    titleRo: 'Exprimare Activă 1/2 · Ieri și Mâine',
    instructionRo:
      'Povestește în 1–2 propoziții în română: Ce ai făcut weekendul trecut și ce o să faci weekendul viitor?',
    instructionEn:
      'In 1–2 Romanian sentences, tell us one thing you did last weekend (past) and one thing you will do next weekend (future). You can speak with 🎤 or type!',
    starterHintEn: 'Example ideas: playing football, visiting grandparents, building in Minecraft, going to the park...',
    expectedMarkers: ['past', 'future'],
  },
  {
    id: 'cefr-prod-2-opinion',
    kind: 'production',
    dimension: 'production',
    targetBand: 'B1',
    titleRo: 'Exprimare Activă 2/2 · Opinie și Argument (B1)',
    instructionRo:
      'Care este jocul, cartea sau sportul tău preferat și DE CE îți place? (Folosește „pentru că...” sau „fiindcă...”)',
    instructionEn:
      'What is your favorite game, book, or sport, and WHY do you like it? Try linking your reason with "pentru că..." (because)!',
    starterHintEn: 'Tip: At CEFR B1, connecting an opinion with a clear reason ("îmi place ... pentru că ...") shows independent fluency!',
    expectedMarkers: ['reason'],
  },
];

// ============================================================================
// Deterministic Linguistic Rubric Analyzer (Offline / Fallback & Hybrid Sanity Check)
// ============================================================================

export function evaluateProductionDeterministically(
  responseRo: string,
  expectedMarkers: ('past' | 'future' | 'reason')[]
): ProductionRubricEvaluation {
  const clean = normalizeRomanianDiacritics(responseRo);
  const lower = clean.toLowerCase();
  const words = lower
    .replace(/[.,!?;:„”"()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (words.length < 3) {
    return {
      band: 'A1+',
      numericScore: 1,
      feedbackRo: 'Ai scris un răspuns foarte scurt. La nivelul B1 încercăm să legăm 1–2 propoziții complete!',
      feedbackEn: 'Very short phrase so far — for CEFR B1, aim for 1–2 complete linked sentences (8+ words).',
      strengthsEn: ['Attempted active Romanian output'],
      nextStepEn: 'Expand short answers into full sentences with a verb and reason ("pentru că...").',
      source: 'deterministic',
    };
  }

  const hasPast = /\b(am|ai|a|ați|au)\s+[a-zăâîșț]+|\b(eram|era|fost|jucat|mers|văzut|făcut|vizitat|construit|citit)\b/i.test(
    lower
  );
  const hasFuture = /\b(o\s+să|voi|vei|va|vom|veți|vor|mâine|viitor)\b/i.test(lower);
  const hasB1Connector =
    /\b(pentru\s+că|fiindcă|deoarece|ca\s+să|deși|dacă|când|dar|însă|așa\s+că)\b/i.test(lower);
  const hasSubjunctiveSa = /\bsă(-[a-zăâîșț]+)?\s+[a-zăâîșț]+/i.test(lower);
  const hasCalque =
    /\b(sunt\s+\d+\s+ani|sunt\s+rece|face\s+sens|casa\s+la\s+|pentru\s+\d+\s+ani|luat\s+un\s+duș|luat\s+o\s+poză|schimbat\s+mintea)\b/i.test(
      lower
    );

  let score = 2; // Start at A2 for a complete sentence >= 3 words
  const strengths: string[] = [];

  if (words.length >= 8) {
    score += 0.8;
    strengths.push('Built an extended multi-word Romanian response');
  }
  if (words.length >= 14) {
    score += 0.5;
  }

  if (expectedMarkers.includes('past') && hasPast) {
    score += 0.6;
    strengths.push('Used past tense accurately');
  }
  if (expectedMarkers.includes('future') && hasFuture) {
    score += 0.7;
    strengths.push('Used future time framing ("o să / mâine / viitor")');
  }
  if (hasB1Connector) {
    score += 0.9;
    strengths.push('Connected clauses with B1 discourse connector ("pentru că / dar / când / ca să")');
  }
  if (hasSubjunctiveSa) {
    score += 0.4;
    strengths.push('Used subjunctive "să" verb bridge');
  }
  if (hasCalque) {
    score -= 0.8;
  }

  const clamped = Math.max(1, Math.min(5, Math.round(score)));
  const band = NUMERIC_TO_CEFR_BAND[clamped] || 'A2';

  const nextStepEn = hasCalque
    ? 'Watch out for literal English translations (calques) when speaking freely.'
    : !hasB1Connector
      ? 'Add connectors like "pentru că" (because), "dar" (but), or "ca să" (so that) to reach solid B1.'
      : 'Keep combining multiple tenses and rich adjectives!';

  const feedbackRo =
    clamped >= 4
      ? 'Exprimare clară și legată, la nivel B1! Ai combinat natural acțiunile și cuvintele de legătură.'
      : clamped === 3
        ? 'Foarte aproape de B1! Propoziția are sens clar; adaugă conectori ca „pentru că” sau „ca să” pentru fraze mai bogate.'
        : 'Un început bun! Continuă să lungești propozițiile și să folosești timpurile trecut și viitor („am mers”, „o să merg”).';

  const feedbackEn =
    clamped >= 4
      ? 'Strong B1-level active production with natural clause linking and verb control!'
      : clamped === 3
        ? 'Solid A2+ sentence! Adding explicit B1 connectors ("pentru că", "ca să") and both tenses locks in B1.'
        : 'Good A2 foundation — expanding into two linked clauses with past/future verbs will move production toward B1.';

  return {
    band,
    numericScore: clamped,
    feedbackRo,
    feedbackEn,
    strengthsEn: strengths.length > 0 ? strengths : ['Clear communicative meaning in Romanian'],
    nextStepEn,
    source: 'deterministic',
  };
}

// ============================================================================
// Assessment History Storage & Auto-Calibration to `Lecția de azi`
// ============================================================================

const ASSESSMENT_STORAGE_KEY = 'miorita_cefr_assessments_v1';

export class CefrAssessorStore {
  static getHistory(profileId?: string): CefrAssessmentResult[] {
    try {
      const raw = readScopedStorage(ASSESSMENT_STORAGE_KEY, profileId);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Fallback
    }
    return [];
  }

  static getLatestResult(profileId?: string): CefrAssessmentResult | null {
    const list = this.getHistory(profileId);
    return list[0] || null;
  }

  static saveResult(result: CefrAssessmentResult, profileId?: string): void {
    const existing = this.getHistory(profileId);
    const updated = [result, ...existing].slice(0, 15);
    writeScopedStorage(ASSESSMENT_STORAGE_KEY, JSON.stringify(updated), profileId);
  }

  /**
   * Computes the final 4-Dimension CEFR Scorecard using the Conservative B1 Confirmation Rule:
   * - B1 requires weighted average >= 3.6 AND every dimension >= A2+ (numeric >= 2.5)
   *   so passive comprehension alone cannot mask A1+/A2 grammar gaps.
   */
  static computeFinalResult(params: {
    comprehensionScores: number[];
    grammarScores: number[];
    discourseScores: number[];
    missedCategories: PocCategoryCode[];
    productionResults: Array<{
      promptId: string;
      responseRo: string;
      evaluation: ProductionRubricEvaluation;
    }>;
  }): CefrAssessmentResult {
    const avg = (arr: number[], fallback = 2): number =>
      arr.length === 0 ? fallback : arr.reduce((a, b) => a + b, 0) / arr.length;

    const compNum = avg(params.comprehensionScores, 3);
    const gramNum = avg(params.grammarScores, 2);
    const discNum = avg(params.discourseScores, 2.5);
    const prodNum = avg(
      params.productionResults.map((p) => p.evaluation.numericScore),
      2.5
    );

    const toBand = (val: number): CefrBand =>
      NUMERIC_TO_CEFR_BAND[Math.max(1, Math.min(5, Math.round(val)))] || 'A2';

    const dimensionNumeric: Record<CefrSkillDimension, number> = {
      comprehension: Number(compNum.toFixed(2)),
      grammar: Number(gramNum.toFixed(2)),
      discourse_tenses: Number(discNum.toFixed(2)),
      production: Number(prodNum.toFixed(2)),
    };

    const dimensionBands: Record<CefrSkillDimension, CefrBand> = {
      comprehension: toBand(compNum),
      grammar: toBand(gramNum),
      discourse_tenses: toBand(discNum),
      production: toBand(prodNum),
    };

    // Weighted heritage score (Grammar 35%, Production 25%, Discourse/Tenses 20%, Comprehension 20%)
    const weighted =
      gramNum * 0.35 + prodNum * 0.25 + discNum * 0.2 + compNum * 0.2;
    const minDim = Math.min(compNum, gramNum, discNum, prodNum);

    let overallBand: CefrBand;
    if (weighted >= 4.45 && minDim >= 3.5) {
      overallBand = 'B1+';
    } else if (weighted >= 3.55 && minDim >= 2.5) {
      overallBand = 'B1';
    } else if (weighted >= 2.65) {
      overallBand = 'A2+';
    } else if (weighted >= 1.75) {
      overallBand = 'A2';
    } else {
      overallBand = 'A1+';
    }

    const b1Confirmed = overallBand === 'B1' || overallBand === 'B1+';
    const meta = CEFR_BAND_META[overallBand];

    return {
      assessmentId: `CEFR-${Date.now()}`,
      completedAt: new Date().toISOString().split('T')[0],
      overallBand,
      b1Confirmed,
      overallScoreNumeric: Number(weighted.toFixed(2)),
      dimensionBands,
      dimensionNumeric,
      missedCategories: Array.from(new Set(params.missedCategories)),
      productionEvaluations: params.productionResults,
      summaryRo: meta.summaryRo,
      summaryEn: meta.summaryEn,
    };
  }

  /**
   * 1-Click Calibration: aligns `Lecția de azi` Unit & per-category Tiers (1..4)
   * with the verified CEFR assessment profile!
   */
  static calibratePracticeToAssessment(result: CefrAssessmentResult, profileId?: string): void {
    const meta = CEFR_BAND_META[result.overallBand];
    const state = PracticeBufferStore.getState(profileId);

    state.completedPractices = Math.max(
      state.completedPractices,
      meta.recommendedCompletedPractices
    );

    const missedSet = new Set(result.missedCategories);
    for (const cat of ALL_CATEGORIES) {
      const targetTier = missedSet.has(cat)
        ? (Math.max(1, meta.recommendedTier - 1) as PocDifficultyTier)
        : meta.recommendedTier;
      state.categoryMastery[cat] = {
        ...state.categoryMastery[cat],
        tier: targetTier,
        recentOutcomes: [],
      };
    }

    // Clear buffered packs so next practice generates/composes at the newly calibrated tier
    state.prefetchedPacks = [];
    PracticeBufferStore.saveState(state, profileId);
  }
}
