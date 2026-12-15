# Miorița: Technical Design

> **Version**: 0.4.0 · **Date**: 2026-12-13 · **Status**: ACTIVE (v0.4 — Duolingo-Style Mixed `Lecția de azi`, Bilingual Subtitles & Hybrid On-the-Fly Agentic Session Engine)
> **Traces to**: [requirements.md](requirements.md) · [backlog.md](backlog.md) · [progress-tracker.md](progress-tracker.md)

---

## 1. System Architecture (v0.4 — Hybrid Agentic Session Engine + PWA)

```mermaid
flowchart TB
  subgraph UI["Miorița Main UI ('Lecția de azi' + Village Hub)"]
    START["Practice Start Card<br/>(Unit # · Tier 1–4 · Weekly 🔥 · Today's Mix)"]
    STEP["Active Challenge Stage (Steps 1..8)<br/>(Segmented Progress Bar · Calm Single Task · EN Subtitles)"]
    REPLAY["Mistake Replay Queue<br/>('Runda de revanșă' until 100% solved)"]
    END["Practice Complete Celebration<br/>(Ochiuri de Aur · Weekly 🔥 · Parola de Cină)"]
  end

  subgraph COMPOSER["Client-Side Session Composer (0ms Latency)"]
    MIXER["SessionComposer & Adaptive Difficulty (Tiers 1–4)<br/>(40% Unit Frontier · 40% All-Concept SRS · 20% Caiet Weak Spots)"]
    BUFFER["Pre-Fetched Agent Pack Buffer<br/>(IndexedDB / Scoped LocalStorage)"]
    UNIFIED["Unified Curated Exercise Adapter<br/>(400+ Verified Items across all 10 Categories + EN Subtitles)"]
    VALIDATOR["Deterministic Exercise Validator<br/>(Tile join == Sentence · Unique Options · Bilingual Fields · Diacritics)"]
  end

  subgraph EDGE["Cloudflare Pages Functions & Gemini Agent"]
    PACK_API["POST /api/tutor/generate-pack<br/>(Batch 8-Item Mixed Pack · Rate-Limited · Local Dev + Cloud Auth)"]
    GEMINI["Gemini Structured JSON Agent<br/>(gemini-2.5-flash primary + strict schema)"]
    SYNC["Cloudflare D1 Delta Sync<br/>(/api/sync/push & /api/sync/pull)"]
  end

  START -->|"0ms launch"| MIXER
  MIXER -->|"1. Pull ready AI items"| BUFFER
  MIXER -->|"2. Fill / offline fallback"| UNIFIED
  MIXER --> STEP --> REPLAY --> END
  START & END -.->|"Background async prefetch"| PACK_API
  PACK_API --> GEMINI --> VALIDATOR --> BUFFER
  END -->|"Persist SRS, Tier, Stitches & Seen Hashes"| SYNC
```

---

## 2. Root-Cause Analysis of v0.3 Issues & v0.4 Architectural Fixes

| Observed Problem in v0.3 | Root Cause in Code | v0.4 Architectural Solution |
|---|---|---|
| **1. No beginning and no end** | `tutoreAgentic.ts` rendered an unbounded single-card loop where clicking *Continuă* loaded another card indefinitely without a progress bar or finish screen. | **4-Stage Bounded Practice Lifecycle:** `intro` (Start Card) ➔ `active_step` (Steps `1 / 8`..`8 / 8` with top segmented progress bar) ➔ `mistake_replay` (re-queues first-try misses) ➔ `complete` (Celebration & XP/Stitch summary). |
| **2. Repeats the exact same cards after ~7–10 asks** | `CUMULATIVE_NUGGET_LADDER` only had 10 static starter cards (`1..10` wrapping back to `1`). When `POST /api/tutor/chat` returned `401` (local/guest mode) or failed, `catch` silently called `selectNugget(idx + 1)`, cycling through those 10 hardcoded cards forever—ignoring the 400+ items in `src/content/*Bank.ts`. | **Unified 400+ Multi-Bank Pool + Background Batch AI Agent + Anti-Repeat History (`seenHashes`):** Unifies all 10 website banks into Duolingo-style drills AND pre-fetches fresh 8-item AI packs in batches, tracking the last 200+ seen sentence hashes so prompts never repeat prematurely. |
| **3. Nonsensical cards (*"Doi câini albi \| văd \| două trenuri \| trei mere verzi"*)** | Starter lessons in `grammarProficiencyStore.ts` (Nuggets 1, 3, 7, 10) crammed 3 studio-audio clips into one contrived sentence and **dropped the conjunction `"și"`** from `colorCodedWords[]`! Also `LECȚIA #1` and `Nugget #7` were two unsynchronized counters. | **Natural Sentence Policy + Deterministic Validator:** Remove the prompt rule that forces multiple studio-audio words into one sentence; repair all curated cards; validate that `tokens.join(' ') === sentenceRo` before any card can ever render; unify unit/practice numbering. |
| **4. Busy visual layout & missing English subtitles** | Every word had a thick colored box, uppercase grammar jargon (`NUMERAL + SUBSTANTIV + ADJECTIV`), glowing yellow halos, `🔊` corner pills, nested borders, and bottom drawers—with zero English subtitles on explanations. | **Calm Single-Task Layout + Mandatory Bilingual Subtitles (`Ro` + `En`):** Clean card with generous whitespace, zero nested technical boxes during play, and a calm muted English subtitle directly below every Romanian explanation, prompt, and hint. |

---

## 3. `Lecția de azi` Session Mechanics & Calm Bilingual UI

### 3.1 Session State Machine

```mermaid
stateDiagram-v2
  [*] --> IntroCard: Open 'Lecția de azi'
  IntroCard: Practice Start Card (Unit · Practice # · Tier 1–4 · 🔥 Weekly Goal · 'Începe practica')
  ActiveStep: Step 1..8 (Top Progress Bar · 1 Focused Exercise · Instant Bilingual Feedback Tray)
  MistakeReplay: 'Runda de revanșă' (Re-ask any missed step until solved)
  SummaryScreen: Practice Complete! (+Ochiuri de Aur · Accuracy · 🔥 Weekly Progress · Parola de Cină)

  IntroCard --> ActiveStep: Tap 'Începe practica (8 pași)' (0ms from Buffer/Pool)
  ActiveStep --> ActiveStep: Next Step (1 -> 8)
  ActiveStep --> MistakeReplay: Step 8 done & missedQueue.length > 0
  ActiveStep --> SummaryScreen: Step 8 done & missedQueue.length == 0
  MistakeReplay --> MistakeReplay: Until missedQueue empty
  MistakeReplay --> SummaryScreen: All re-queued items solved!
  SummaryScreen --> IntroCard: 'Încă o practică bonus ⚡' (triggers next pre-fetched pack)
```

### 3.2 The 5 Duolingo-Style Exercise Mechanics

Every 8-step practice mixes **all 10 website concepts** (`GEN`, `ART`, `AGR`, `ORD`, `CAS`, `POS`, `SUB`, `NUM`, `CLI`, `CLQ`) using varied, low-clutter exercise formats:

| Exercise Type | What Tudor Sees on the Clean Card | What It Challenges | Difficulty Scaling (Tier 1 ➔ Tier 4) |
|---|---|---|---|
| **1. `word_bank`**<br>*(Construiește propoziția)* | • Instruction: *"Construiește propoziția în română"* + EN subtitle *"Tap the words to translate into Romanian"*<br>• Prompt phrase in English (e.g. *"Grandma's house has two white dogs."*)<br>• Clean answer tray + shuffled tap-tiles below (`Casa`, `bunicii`, `are`, `doi`, `câini`, `albi` + distractors `la`, `bunica`, `două`, `alb`) | Active production of word order (`ORD`), endings (`CAS`, `ART`, `AGR`), connectors (`SUB` *să*, `NUM` *de*, `CLI` *pe + clitic*) | **T1:** 4–5 tiles, 0–1 distractor<br>**T2:** 6–7 tiles, 2 distractors<br>**T3:** 7–9 tiles, 3 interference distractors (2–3 mixed rules)<br>**T4:** 8–10 tiles, subtle double-trap distractors |
| **2. `multiple_choice`**<br>*(Alege forma naturală)* | • Context sentence with gap or English meaning subtitle (e.g. *"Eu ___ la fotbal în parc."* / *"🇬🇧 I want to go to football in the park."*)<br>• 2–4 clean large option buttons (`vreau să merg`, `vreau merg`, `vreau să merge`) | Rapid discrimination of interference traps across `GEN`, `CAS`, `ART`, `POS`, `SUB`, `NUM`, `CLI`, `CLQ` | **T1:** 2 options, 1 rule<br>**T2:** 3 options, sentence context<br>**T3:** 4 options, 2 combined rules<br>**T4:** 4 options with subtle morphological contrasts |
| **3. `spot_the_trap`**<br>*(Repară greșeala Mioriței)* | • Miorița speech card containing 1 English-interference slip (*"Afară bate vântul și eu sunt rece!"* / *"🇬🇧 Outside the wind is blowing and I am cold!"*)<br>• Tudor taps the faulty chunk or picks the natural fix (*"mi-e frig"*) | Metalinguistic awareness & role-reversal confidence (*Profesorul Tudor*), especially strong for `CLQ`, `CAS`, `CLI`, `ORD` | **T1:** 2 highlighted candidate chunks<br>**T2:** 3 candidate chunks<br>**T3:** Tap any word/chunk in sentence + pick repair<br>**T4:** Multi-concept sentence where only 1 subtle trap is wrong |
| **4. `match_pairs`**<br>*(Potrivește perechile)* | • Two clean columns of 3–4 pills (e.g., English ↔ Romanian idioms: *I am 8* ↔ *Am 8 ani*, *Grandma's house* ↔ *Casa bunicii*, *20 apples* ↔ *Douăzeci de mere*) | Fast multi-category fluency & pattern recognition across mixed categories | **T1:** 3 simple noun/gender pairs<br>**T2:** 4 interference phrase pairs<br>**T3–T4:** 4 close-contrast grammar pairs (*pe masă* vs *pe masa mare*, *al meu* vs *a mea*) |
| **5. `concept_tip`**<br>*(Ideea nouă — max 1 card)* | • Shown **only** at Step 1 when unlocking a new Unit/Tier rule.<br>• 1 clean example sentence (subtle color underline on the key ending/bridge) + 1-sentence RO rule + **EN subtitle** + *"Am înțeles · Hai să exersăm! ➔"* | Introduces a new concept in ≤15 seconds without walls of text | Concise bilingual micro-tip tailored to the newly unlocked level |

### 3.3 Bilingual Feedback Tray Specification (`FR-BIL-001..003`)

Whenever Tudor checks/submits an answer, a clean bottom banner appears inside the card:
- **On Correct Answer (`#E8F6EE` sage tint):**
  - `✓ Foarte bine! „Casa bunicii are doi câini albi.”` *(+ `🔊` replay button)*
  - **English Subtitle:** `🇬🇧 Nice! We add "-ii" to "bunica" for possession (grandma's house) and use "doi" + "-i" for masculine plural.`
  - Primary CTA: **`Continuă ➔`**
- **On Gentle Retry / First Miss (`#FFF6E5` warm ochre tint — zero red crosses):**
  - `🤔 Aproape! Forma naturală este: „Casa bunicii” (nu „casa la bunica”).`
  - **English Subtitle:** `🇬🇧 In Romanian we show possession by changing the ending ("bunica" ➔ "bunicii"), never with "la". We'll practice this one again at the end!`
  - Primary CTA: **`Am înțeles · Continuă ➔`** *(queues item into `mistakeReplayQueue`)*

---

## 4. 1-Year Curriculum & 4-Tier Progressive Difficulty Engine

### 4.1 1-Year Practice Cadence (2–4 Practices / Week = ~120–160 Practices)
The 1-year journey is organized into **12 Thematic Units** (10 core mixed practices per Unit = **120 structured practices**, plus unlimited adaptive Mastery Practices whenever Tudor plays 3–4+ times a week):

| Quarter / Tier | Units | Core Focus Introduced | Interleaved Mix Rule |
|---|---|---|---|
| **Months 1–3 · Tier 1 (`🌱 Ucenic`)** | **Units 1–3** (Practices 1–30) | `GEN` (*un/o, doi/două*), `CLQ` (*am 8 ani, mi-e frig/foame*), `ART` (*-ul, -le, -a*) + Nouns & Adjectives basics | Starts 70% Unit focus + 30% early mix; reaches 5 categories mixed by Unit 3 |
| **Months 4–6 · Tier 2 (`🌿 Călător`)** | **Units 4–6** (Practices 31–60) | `CAS` (*casa bunicii, mingea băiatului, mamei*), `SUB` (*vreau/pot/trebuie să*), `AGR` + `ORD` (*mașină roșie*) | Mixes 7–8 categories in every session; sentences combine 2 grammar rules |
| **Months 7–9 · Tier 3 (`⭐ Meșter`)** | **Units 7–9** (Practices 61–90) | `NUM` (*20 de...*), `POS` (*al, a, ai, ale*), `CLI` (*îl/o/l-am/am...-o + pe*) + Subject/Predicate | **All 10 website categories interleaved** in every week; 2–3 rules per sentence |
| **Months 10–12 · Tier 4 (`👑 Mare Meșter`)** | **Units 10–12** (Practices 91–120+) | Preposition article rule (*pe masă* vs *pe masa mare*), 3rd-person subjunctive (*vrea să meargă*), idioms, diacritics (**ș, ț, ă, â, î**), multi-trap sentences | **Full-website mastery spiral** dynamically targeting Tudor's lowest-scoring categories & live *Caiet* entries |

### 4.2 Smart 8-Step Session Mixer Algorithm (`src/content/practiceComposer.ts`)

For every 8-step practice, `PracticeComposer.buildSession(profileId)` selects 8 non-repeating exercises:
1. **Slots 1–3 (Unit Frontier · ~40%):** Exercises matching the active Unit's primary categories at the category's current adaptive tier (`1..4`). (Slot 1 can be a 15-sec `concept_tip` on the first practice of a new Unit.)
2. **Slots 4–6 (All-Website Interleaved SRS · ~40%):** Sampled across **all 10 taxonomy categories**, prioritizing due 7-box SRS cards (`srs.ts`) and categories not practiced in the last 2 sessions.
3. **Slots 7–8 (Personal Repair · ~20%):** Built from `Caietul lui Tata` logged errors and Tudor's recent `mistakeHistory`—preferring agent-generated re-skinned sentences so he practices the *rule*, not a memorized flashcard.
4. **Mechanic Rotation Constraint:** Consecutive steps cannot repeat the exact same mechanic more than twice in a row; every session includes at least 2 `word_bank`, 3 `multiple_choice`, 2 `spot_the_trap`, and 1 `match_pairs` (or `concept_tip`).

---

## 5. Hybrid On-the-Fly Agentic Content Engine

### 5.1 Why Batch Pre-Fetch Beats Per-Click LLM Generation
1. **Zero UI Latency:** Generating 8 exercises in one background JSON call and storing them in `miorita_prefetched_packs:<profileId>` means every click during Tudor's lesson responds in **<16ms**.
2. **Higher Pedagogical Quality:** Prompting `gemini-2.5-flash` once for a coherent 8-item mixed pack allows the model to vary themes (Minecraft, football, animals, family, Carpathians), rotate exercise types cleanly, and avoid repeating words across the 8 items.
3. **Resilient Offline & Auth Fallback:** If offline, rate-limited, or before the first cloud pre-fetch completes, `UnifiedBankAdapter` composes the exact same `PracticeExercise[]` schema from the 400+ verified items in `src/content/*Bank.ts` + `questSets.ts`—never falling into a 10-card loop.

### 5.2 Data Schemas (`src/types/practiceTypes.ts`)

```ts
export type DifficultyTier = 1 | 2 | 3 | 4;

export type PracticeExerciseType =
  | 'concept_tip'
  | 'multiple_choice'
  | 'word_bank'
  | 'spot_the_trap'
  | 'match_pairs';

export interface BasePracticeExercise {
  id: string;
  hash: string;                    // normalized target sentence hash for anti-repeat
  type: PracticeExerciseType;
  category: TaxonomyId;            // 'GEN' | 'ART' | 'AGR' | 'ORD' | 'CAS' | 'POS' | 'SUB' | 'NUM' | 'CLI' | 'CLQ'
  secondaryCategory?: TaxonomyId;
  tier: DifficultyTier;            // 1..4
  source: 'agent' | 'curated-bank' | 'caiet';
  theme?: string;
  instructionRo: string;           // e.g. "Alege forma românească naturală:"
  instructionEn: string;           // e.g. "Choose the natural Romanian form:"
  targetSentenceRo: string;        // Complete, natural Romanian sentence for 🔊 audio
  meaningEn: string;               // Natural English translation/meaning
  explanationRo: string;           // 1-2 short sentences (no leading praise)
  explanationEn: string;           // Mandatory English subtitle explaining the rule!
}

export interface MultipleChoiceExercise extends BasePracticeExercise {
  type: 'multiple_choice';
  sentenceWithGapRo?: string;      // e.g. "Mergem în vizită la ___."
  options: string[];               // 2..4 distinct options
  correctIndex: number;
}

export interface WordBankExercise extends BasePracticeExercise {
  type: 'word_bank';
  promptEn: string;                // English sentence to build in Romanian
  correctTokens: string[];         // Exact ordered tokens that join to targetSentenceRo
  distractorTokens: string[];      // 1..3 English-interference distractor tiles
}

export interface SpotTheTrapExercise extends BasePracticeExercise {
  type: 'spot_the_trap';
  flawedSentenceRo: string;        // Sentence containing 1 English-interference trap
  trapChunkRo: string;             // e.g. "casa la bunica"
  correctChunkRo: string;          // e.g. "casa bunicii"
  options: string[];               // Repair choices including correctChunkRo
  correctIndex: number;
}

export interface MatchPairsExercise extends BasePracticeExercise {
  type: 'match_pairs';
  pairs: Array<{
    leftEn: string;
    rightRo: string;
  }>;
}

export interface ConceptTipExercise extends BasePracticeExercise {
  type: 'concept_tip';
  titleRo: string;
  titleEn: string;
  trapExampleRo: string;
  correctExampleRo: string;
}

export type PracticeExercise =
  | MultipleChoiceExercise
  | WordBankExercise
  | SpotTheTrapExercise
  | MatchPairsExercise
  | ConceptTipExercise;
```

### 5.3 Batch Agent Endpoint (`POST /api/tutor/generate-pack`) & Local Dev Support
- **Request Payload (`AgentPackRequest`):**
  - `childName`, `age` (8), `unitNumber` (1–12), `practiceNumber` (1–120+)
  - `targetSlots`: array of 8 slot specs `[{ category: 'CAS', secondaryCategory: 'AGR', tier: 2, preferredType: 'word_bank' }, ...]` computed by `PracticeComposer`
  - `caietErrors`: up to 4 recent `{ said, correct, category }` entries from *Caietul lui Tata*
  - `avoidSentences`: up to 30 recent target sentences so Gemini never repeats recent examples
  - `themes`: 2–3 rotating kid themes (`fotbal`, `Minecraft`, `animale`, `familie`, `școală`, `munte`)
- **Gemini System Prompt Guardrails:**
  1. Write **natural, everyday Romanian** a native Romanian parent in London speaks with an 8-year-old. **Never** mash unrelated nouns together just to hit a word list.
  2. Every single item **must** include crystal-clear UK Year 4 friendly **English subtitles** (`instructionEn`, `meaningEn`, `explanationEn`).
  3. For `word_bank`, `correctTokens` joined with spaces must equal `targetSentenceRo` (punctuation stripped), and `distractorTokens` must represent realistic English-to-Romanian interference traps (`la`, `sunt`, `doi`/`două`, unarticulated nouns).
- **Deterministic Validator (`src/content/exerciseValidator.ts`):**
  - Runs both server-side in `MioritaTutorProxy.generatePracticePack()` and client-side before caching.
  - Verifies diacritics (`ș, ț` comma-below normalization), non-empty `Ro` + `En` fields, exact token reconstruction on `word_bank`, unique options with valid `correctIndex`, and strips any markdown asterisks or leading false praise. Any item failing validation is discarded and seamlessly filled by `UnifiedBankAdapter`.
- **Auth & Local Dev Ergonomics:**
  - Production `/api/tutor/generate-pack` uses `requireSession` + durable rate limiting (`20 packs/hour/family`, enough for 160 exercises/hour).
  - When a user is in guest/local mode without a cloud Google token, the client uses the 400+ item `UnifiedBankAdapter` offline AND, in Vite local dev (`vite.config.ts` dev middleware reading `.env` / `.dev.vars` `GEMINI_API_KEY`), proxies `/api/tutor/generate-pack` directly so local development exercises live agentic generation out of the box.

---

## 6. Testing & Verification Strategy (v0.4)
- **`tests/practiceValidatorAndComposer.test.ts`:**
  - Verifies `validatePracticeExercise` catches missing conjunctions (like the `"și"` bug), mismatched `word_bank` tokens, duplicate options, and missing English subtitles.
  - Simulates **50 consecutive 8-step sessions (400 exercises)** across Units 1–12 verifying:
    1. All 10 taxonomy categories are mixed and represented,
    2. Difficulty scales monotonically from Tier 1 (`Ucenic`) to Tier 4 (`Mare Meșter`),
    3. Zero duplicate prompts appear within the anti-repeat window,
    4. Every exercise has non-empty English subtitles (`instructionEn`, `meaningEn`, `explanationEn`).
- **`tests/lectiaDeAziFlow.test.ts`:**
  - Verifies the bounded Duolingo-style lifecycle: Start Card ➔ Steps 1..8 progress bar ➔ Mistake Re-Queue on wrong answer ➔ Practice Complete screen + Golden Stitches & SRS persistence.
- **Audit of Existing Curated Content (`npm run content:lint`):**
  - Repairs Nuggets 1, 3, 7, and 10 in `grammarProficiencyStore.ts` so every curated card has 100% grammatical & semantic integrity and complete token coverage.

---

## 7. Dedicated CEFR Youth B1 Heritage Assessor (`v0.5`)

### 7.1 Pedagogical Model ("Spiky" Heritage CEFR-YL Profile)
Heritage 8-year-olds (UK Year 4, Romanian spoken at home) exhibit asymmetric sub-skills compared to L2 learners. The Assessor (`src/content/cefrAssessorEngine.ts` + `src/components/cefrAssessorView.ts`) measures **4 independent CEFR dimensions** on a 5-band scale (`A1+` = 1, `A2` = 2, `A2+` = 3, `B1` = 4, `B1+` = 5) across 14 calm steps:
1. **Comprehension (`3 items`, `A2 ➔ B1+`):** Multi-sentence spoken/written stories testing cause (*pentru că*), concession (*deși*), and inference.
2. **Morphosyntax Adaptive Staircase (`5 items`, `A1+ ➔ B1+`):** CAT staircase starting at `A2`; steps `+1` band on correct answers and `-1` band on errors across rotating variant pools (`GEN/ART`, `CAS/POS`, `SUB/NUM`, `CLI/AGR`).
3. **Discourse Connectors, 3 Tenses & Idioms (`4 items`, `A2 ➔ B1+`):** Spoken future (*o să + subjunctive*), past/present contrast, B1 connectors (*ca să, deși, dacă*), and calque resistance (*de 3 ani*, *mi-am dat seama*).
4. **Active B1 Production (`2 open prompts`, voice `🎤` or text):**
   - Prompt 1: Past + Future personal narrative (*weekendul trecut + weekendul viitor*).
   - Prompt 2: Opinion + Reason clause (*jocul/sportul preferat + pentru că...*).
   - Graded by `MioritaTutorProxy.assessCefrProduction()` (`POST /api/tutor/assess-cefr`) using Gemini rubric scoring, with `evaluateProductionDeterministically()` as an offline/guest linguistic analyzer checking clause count, B1 connectors, past/future markers, and interference calques.

### 7.2 Overall Band Rule & `Lecția de azi` Auto-Calibration
- **Conservative B1 Confirmation Rule:** Overall **`B1`** is confirmed when the weighted average across the 4 dimensions reaches `>= 3.6` (`B1` threshold) **AND** no single dimension falls below `A2+` (`>= 2.5`)—ensuring B1 is never over-claimed from passive comprehension alone if productive grammar is still A1+/A2.
- **1-Click Calibration (`applyAssessmentCalibration`):** Maps assessed CEFR bands directly into `PracticeBufferStore` (`A1+/A2` ➔ Tier 1 / Unit 1–3; `A2+` ➔ Tier 2 / Unit 4; `B1` ➔ Tier 3 / Unit 7; `B1+` ➔ Tier 4 / Unit 10) and penalizes specific missed categories by `-1` tier for targeted repair.
