# Miorița — EARS Requirements Specification

> **Version**: 0.5.0 · **Date**: 2026-12-15 · **Status**: ACTIVE (v0.5 — CEFR Youth B1 Calibration, Discourse/Tense Drills & Dedicated `Nivelul meu (CEFR)` Assessor)
> **Methodology**: EARS (Easy Approach to Requirements Syntax)
> **Priority Scheme**: MoSCoW (Must / Should / Could / Won't this release)

---

## 1. Glossary

| Term | Definition |
|---|---|
| **Tudor** | Learner persona. 8 years old, Year 4 (London), ADHD, Romanian heritage speaker who is English-dominant |
| **Florin** | Parent persona. Native Romanian speaker who logs home errors, reviews progress, and guides 2–4 practices/week |
| **Miorița** | Warm ewe-lamb companion guiding Tudor with short, encouraging bilingual feedback |
| **`Lecția de azi`** | The primary daily/weekly practice experience: a bounded, Duolingo-style 8-challenge session mixing all concepts across the website with progressive difficulty (Levels 1–4) over a 1-year horizon |
| **Practice Pack** | A validated batch of 8 mixed exercises (generated on the fly by the Gemini Lesson Agent or composed from the 400+ curated multi-station pool) pre-fetched locally for zero-latency play |
| **English Subtitle (`en`)** | A concise, natural English translation/explanation shown directly underneath every Romanian explanation, rule, prompt, and hint |
| **Difficulty Tier (`1..4`)** | Progressive 1-year mastery levels: **1 · Ucenic** (Months 1–3), **2 · Călător** (Months 4–6), **3 · Meșter** (Months 7–9), **4 · Mare Meșter** (Months 10–12+) |
| **Error Taxonomy** | The 10 canonical heritage interference categories (§2.1) plus core parts of speech from *Cartea gramaticii* (§2.2) |
| **`Caietul lui Tata`** | PIN-gated parent area for 10-second home error logging, caught session slips, weekly recast tips, and curriculum inspection |

---

## 2. Domain Model: All Website Concepts Mixed in `Lecția de azi`

### 2.1 Interference Error Categories (10 Canonical IDs)

| ID | Category | Typical English-Shaped Trap | Authentic Romanian Target | Dedicated Mini-Game (`Jocuri`) |
|---|---|---|---|---|
| `GEN` | Grammatical gender (*un/o*, *doi/două*) | *un casă*, *doi trenuri* | *o casă*, *două trenuri* | Grădina cu Genuri (`gradinaCuGenuri.ts`) |
| `AGR` | Adjective agreement | *mașina frumos*, *scaune albi* | *mașina frumoasă*, *scaune albe* | Atelierul de Culori (`atelierulDeCulori.ts`) |
| `ART` | Postposed definite article & prepositions | *am văzut câine*, *pe masa* | *am văzut câinele*, *pe masă* | Moara cu Articole (`moaraCuArticole.ts`) |
| `POS` | Possessive article *al/a/ai/ale* | *un prieten a meu*, *cărți al meu* | *un prieten al meu*, *cărți ale mele* | Fântâna „al, a, ai, ale” (`fantanaPosesivelor.ts`) |
| `CAS` | Genitive / dative cases (vs. *la*) | *casa la bunica*, *i-am dat la mama* | *casa bunicii*, *i-am dat mamei* | Podul „A cui? Cui?” (`podulCui.ts`) |
| `CLI` | Clitic doubling and *pe* for people | *am văzut Ion*, *ajut bunica* | *l-am văzut pe Ion*, *o ajut pe bunica* | Ecoul din Munte (`ecoulDinMunte.ts`) |
| `SUB` | Subjunctive bridge *să* | *vreau merg*, *el vrea să merge* | *vreau să merg*, *el vrea să meargă* | Poteca lui „să” (`potecaLuiSa.ts`) |
| `NUM` | Numerals ≥20 + *de* | *douăzeci mașini*, *cinci de mere* | *douăzeci de mașini*, *cinci mere* | Târgul de Numere (`targulDeNumere.ts`) |
| `CLQ` | English calques & idioms | *sunt 8 ani*, *sunt rece*, *face sens* | *am 8 ani*, *mi-e frig*, *are sens* | Spune pe românește (`vanatorulDeEnglezisme.ts`) |
| `ORD` | Word order (noun before adjective) | *roșie mașină*, *albastru creion* | *mașină roșie*, *creionul albastru* | Atelierul de Culori (`atelierulDeCulori.ts`) |

### 2.2 Grammar Pillars (*Cartea gramaticii*)

| Pillar | Romanian Concept | UK Year 4 SPaG Bridge |
|---|---|---|
| 🔵 `substantiv` | Substantivul (ființe, lucruri, gen, număr, articol) | Noun & Determiners |
| 🟢 `adjectiv` | Adjectivul (acord în gen/număr și poziția după substantiv) | Adjective |
| 🔴 `verb` | Verbul (acțiunea, prezent/trecut, legătura cu *să*) | Verb & Tense |
| 🟡 `pronume` | Pronumele (personal și pronumele-ecou *îl, o, l-, -o*) | Pronoun |
| 🟣 `numeral` | Numeralul (*un/o, doi/două*, regula *≥20 + de*) | Number / Quantifier |
| 🧭 `propozitie` | Propoziția (Subiectul *Cine?* și Predicatul *Ce face?*) | Subject & Predicate |

---

## 3. Functional Requirements

### 3.1 Bounded Duolingo-Style Session Lifecycle (`Lecția de azi`) (🆕 v0.4)

> **Core Fix:** `Lecția de azi` must never be an endless, repeating card stream. Every practice has a clear **Beginning**, a **Segmented 8-Step Progress Bar**, **Mistake Replay**, and a **Celebratory End Screen**.

| ID | EARS Statement | Priority | Status |
|---|---|---|---|
| **FR-LEC-001** | **When** Tudor opens `Lecția de azi`, **the system shall** display a clean **Practice Start Card** showing his current unit & practice number (e.g., *Unitatea 1 · Practica #4*), current difficulty badge (*Nivelul 1–4*), weekly presence progress (**🔥 Focul săptămânii: X / 3 practici**), the 3–4 concept tags mixed in today's session, and a primary **"Începe practica (8 pași) ➔"** (*"Start practice · ~5 min"*) button. | Must | 🆕 v0.4 |
| **FR-LEC-002** | **While** a practice session is active, **the system shall** display a **segmented 8-step progress bar (`1 / 8` to `8 / 8`)** at the top of the card alongside a calm `✕` exit button, presenting **exactly one focused challenge per step**. | Must | 🆕 v0.4 |
| **FR-LEC-003** | **Within** each 8-step practice, **the system shall** vary interaction mechanics across at least 3 Duolingo-style exercise types so consecutive steps stay engaging:<br>1. **`multiple_choice` (*Alege varianta corectă*):** Fill-in-the-blank or pick the authentic Romanian sentence (2–4 options depending on tier).<br>2. **`word_bank` (*Construiește propoziția*):** Given an English prompt, tap shuffled Romanian word tiles to build the sentence (with 1–3 interference distractor tiles at higher levels).<br>3. **`spot_the_trap` (*Repară capcana*):** Tap or fix the English-interference mistake inside a sentence (*Profesorul Tudor* role-reversal).<br>4. **`match_pairs` (*Potrivește perechile*):** Match 3–4 English ↔ Romanian phrases or noun ↔ plural/article pairs.<br>5. **`concept_tip` (*Ideea nouă — max 1 per session, only on new concept unlock*):** A 15-second bilingual mini-card introducing a brand-new pattern before testing it. | Must | 🆕 v0.4 |
| **FR-LEC-004** | **When** Tudor answers any challenge incorrectly on the first attempt, **the system shall** show a calm bilingual explanation without deducting hearts or points, let him see/complete the right form, and **re-queue that challenge at the end of the 8 steps** (*"Runda de revanșă / Let's fix the ones we missed"*) until every challenge in the session is solved cleanly. | Must | 🆕 v0.4 |
| **FR-LEC-005** | **When** Tudor completes Step 8 (including any re-queued missed items), **the system shall** transition to a **Practice Complete Screen** displaying: Golden Stitches (*Ochiuri de Aur*) added to *Covorul meu*, first-try accuracy, concepts practiced/leveled up, updated weekly goal (**🔥 X / 3**), today's *Parola de Cină* (with English subtitle), and two clear actions: **"Gata pe azi ✓"** (*"Done for today"*) and **"Încă o practică bonus ⚡"** (*"Start another practice"*). | Must | 🆕 v0.4 |
| **FR-LEC-006** | **The system shall** ensure every generated or curated sentence is **100% semantically natural and grammatically complete** (eliminating contrived multi-clip mashups such as *"Doi câini albi văd două trenuri trei mere verzi"* or missing conjunctions like *"și"*). | Must | 🆕 v0.4 |

---

### 3.2 Mandatory English Subtitles & Calm Decluttered UI (`FR-BIL` & `FR-UI`) (🆕 v0.4)

| ID | EARS Statement | Priority | Status |
|---|---|---|---|
| **FR-BIL-001** | **The system shall** display a clear, concise **English subtitle (`en`)** directly underneath **every** Romanian grammar explanation, concept tip, exercise instruction, hint, and post-answer feedback message in `Lecția de azi`. | Must | 🆕 v0.4 |
| **FR-BIL-002** | **The system shall** style Romanian as the primary visual voice (`17–21px`, high contrast) and the English subtitle as a calm secondary line (`13–14px`, muted warm slate `#6C5B4F`) so Tudor gets instant comprehension support without English overpowering the Romanian target words. | Must | 🆕 v0.4 |
| **FR-BIL-003** | **When** a word-bank or sentence challenge presents a Romanian sentence, **the system shall** show its natural English meaning (either as the translation prompt or in the feedback banner) so Tudor always connects structure to meaning. | Must | 🆕 v0.4 |
| **FR-UI-001** | **While** Tudor is inside an active 8-step `Lecția de azi` practice, **the system shall** hide secondary drawers and distractions (`Mini-joc`, `Întreab-o pe Miorița`, multi-line uppercase grammar role badges on every word, and multiple glowing yellow halos) so only **one clean prompt, one interaction zone, and one primary action button** appear on screen. | Must | 🆕 v0.4 |
| **FR-UI-002** | **When** optional grammar role inspection is helpful (e.g., on a `concept_tip` card or after answering), **the system shall** keep word pills clean (word text only, optional subtle color underline/dot, tap-to-hear + bilingual tooltip) rather than stacking multi-word uppercase technical labels under every box. | Must | 🆕 v0.4 |

---

### 3.3 Mixed-Concept Interleaving & 1-Year Progressive Difficulty (`FR-MIX`) (🆕 v0.4)

> **1-Year Horizon Target:** At **2–4 practices per week** across 52 weeks (~120–160 practices/year, ~1,000–1,300 challenges), Tudor is continuously challenged on a **mix of all website concepts** that grows steadily harder as his mastery rises.

| ID | EARS Statement | Priority | Status |
|---|---|---|---|
| **FR-MIX-001** | **When** composing each 8-step `Lecția de azi` session, **the system shall** interleave concepts across the whole website using a weighted mix:<br>• **3–4 steps (Frontier / Active Unit Focus):** Concepts from Tudor's current curriculum unit at his active difficulty tier.<br>• **3 steps (Cross-Website SRS Review):** Due or lowest-mastery concepts sampled across **all 10 taxonomy categories** (`GEN`, `ART`, `AGR`, `ORD`, `CAS`, `POS`, `SUB`, `NUM`, `CLI`, `CLQ`) and *Cartea gramaticii* pillars.<br>• **1–2 steps (Personal Weak Spots):** Recent errors from `Caietul lui Tata` or past missed challenges, re-skinned into fresh contexts. | Must | 🆕 v0.4 |
| **FR-MIX-002** | **The system shall** scale exercise complexity across **4 Progressive Difficulty Levels** over the 1-year curriculum (12 Units, ~10 practices per Unit = 120 core practices + unlimited adaptive mastery practices):<br>• **Level 1 (`🌱 Ucenic` · Units 1–3):** Short 3–5 word sentences, single concept per item, 2–3 multiple-choice options or 4–5 word-bank tiles (0–1 distractor).<br>• **Level 2 (`🌿 Călător` · Units 4–6):** 5–7 word sentences combining 2 concepts (e.g. `CAS` + `AGR`), 3–4 choices or 5–6 word-bank tiles with 1–2 realistic English-trap distractors.<br>• **Level 3 (`⭐ Meșter` · Units 7–9):** All 10 concepts interleaved; 6–9 word sentences combining 2–3 concepts (`SUB` + `CLI` + `CAS`), 7–8 word-bank tiles with 2–3 distractors, unhinted `spot_the_trap`.<br>• **Level 4 (`👑 Mare Meșter` · Units 10–12+):** Full heritage fluency mixing subtle contrasts (*pe masă* vs *pe masa mare*, *al/a/ai/ale* plural agreement, past clitic *am văzut-o pe...*, idioms & diacritics). | Must | 🆕 v0.4 |
| **FR-MIX-003** | **The system shall** adapt per-category difficulty dynamically: ≥80% first-try accuracy over the last 5 attempts in a category promotes that category's tier (`1 ➔ 2 ➔ 3 ➔ 4`), while repeated slips gently add scaffolded review without resetting overall unit progress. | Must | 🆕 v0.4 |
| **FR-MIX-004** | **The system shall** record a rolling history of seen exercise IDs and normalized sentence hashes (`seenHashes`, minimum last 160 challenges) and **shall never** repeat the same prompt within at least 20 practices unless it is an explicit SRS lapse review. | Must | 🆕 v0.4 |

---

### 3.4 On-the-Fly Agentic Content Generation & Hybrid Offline Pool (`FR-AGT`) (🆕 v0.4)

| ID | EARS Statement | Priority | Status |
|---|---|---|---|
| **FR-AGT-001** | **The system shall** provide a batch **Gemini Lesson Agent endpoint (`/api/tutor/generate-pack`)** that generates an 8-exercise mixed `PracticePack` on the fly using structured JSON output (`gemini-2.5-flash` primary with fallback), conditioned on Tudor's 10-category mastery levels (`1..4`), due SRS categories, recent `Caietul lui Tata` errors, rotating kid-friendly themes (football, Minecraft, pets, school, family, Carpathians, space), and recent `seenHashes` to avoid repeats. | Must | 🆕 v0.4 |
| **FR-AGT-002** | **To eliminate mid-lesson spinner delays**, **the client shall** maintain a **Pre-Fetched Practice Buffer** in `localStorage` / IndexedDB (storing 1–2 ready-to-play validated `PracticePack`s): `Lecția de azi` launches immediately (<100ms) from the buffer or unified seed bank while triggering a background agent pre-fetch for the *next* practice session. | Must | 🆕 v0.4 |
| **FR-AGT-003** | **Before** any AI-generated exercise is admitted into the practice buffer, **the system shall** pass it through a **Deterministic Exercise Validator (`validatePracticeExercise`)** that enforces:<br>1. Non-empty Romanian & English subtitle fields (`promptRo`, `promptEn`, `explanationRo`, `explanationEn`) with comma-below diacritics (`ș, ț`) and zero markdown asterisks or leading false praise.<br>2. For `word_bank`: joining `correctTokens` matches `targetSentenceRo` word-for-word (no dropped conjunctions like *"și"*), and `tilePool` contains all `correctTokens` plus valid distractors.<br>3. For `multiple_choice` & `spot_the_trap`: `correctIndex` points to a unique, non-empty option distinct from all distractors.<br>4. Rejection/replacement of any invalid item without crashing the pack. | Must | 🆕 v0.4 |
| **FR-AGT-004** | **The system shall** unify all 9 existing verified content banks (`dictionary.ts`, `articleBank.ts`, `caseBank.ts`, `calqueBank.ts`, `numberBank.ts`, `subjunctiveBank.ts`, `questSets.ts`, plus `POS`, `CLI`, `AGR`/`ORD` — **400+ curated items**) into a **Unified Exercise Adapter** with complete English subtitles, providing instant zero-repeat mixed sessions whenever offline, unauthenticated, or awaiting the first background AI pre-fetch. | Must | 🆕 v0.4 |
| **FR-AGT-005** | **The system shall** support agent generation both in production Cloudflare Pages (via family session auth, including automatic anonymous/local family session bootstrap or configured API proxy) and in local `vite` development (when `GEMINI_API_KEY` is present in `.env` / `.dev.vars`) so `/api/tutor/generate-pack` does not silently 401 into a 10-card loop. | Must | 🆕 v0.4 |

---

### 3.5 Navigation, Audio, Village Games & Parent Area (Preserved & Refined from v0.1–v0.3)

| ID | EARS Statement | Priority | Status |
|---|---|---|---|
| **FR-NAV-001** | **The system shall** keep **`Lecția de azi`** as the #1 primary destination in `SidebarNav` and default home view, alongside a dedicated **`Nivelul meu (CEFR)`** (`evaluare_cefr`) primary menu item, `Harta satului`, `Cartea gramaticii`, `Covorul meu`, the collapsible `Jocuri (10)` stations, and PIN-gated `Caietul lui Tata`. | Must | 🔄 Upgrading in v0.5 |
| **FR-AUD-001** | **The system shall** provide clean Romanian audio playback (`🔊`) for every target sentence in `Lecția de azi` (using studio-recorded clips where exact phrase matches exist and natural `ro-RO` TTS for dynamically generated sentences, never playing mismatched substring clips). | Must | 🔄 Refining for full dynamic sentences in v0.4 |
| **FR-FB-001** | **The system shall never** display false praise (*"Bravo!"*, *"Corect!"*) on wrong answers, and **shall** log recurring slips to `Caietul lui Tata` and the 7-box SRS scheduler (`1, 3, 7, 14, 30, 60, 120` days). | Must | ✅ Implemented |
| **FR-REW-001** | **When** Tudor finishes an 8-step `Lecția de azi` practice or a village mini-game, **the system shall** award Golden Stitches (*Ochiuri de Aur*) to *Covorul meu* and update weekly non-punitive presence (**🔥 Focul de la Stână**). | Must | ✅ Implemented |
| **FR-CAIET-001** | **When** Florin opens `Caietul lui Tata`, **the system shall** show logged home errors, AI-caught slips, per-category mastery tiers (`1..4`), CEFR assessment history (`A1 ➔ B1+`), and the 1-Year Unit progression overview. | Must | 🔄 Extending in v0.5 |

---

### 3.6 Dedicated CEFR Youth B1 Assessor (`Nivelul meu · A1–B1+`) (🆕 v0.5)

> **1-Year Pedagogical Benchmark:** Calibrated to the **CEFR Companion Volume for Young Learners (ages 7–10)** targeting **balanced Youth B1** for an 8-year-old heritage speaker—capturing the "spiky" heritage profile (where comprehension is often already B1 while morphosyntax starts at A1+/A2) and testing multi-clause B1 connectors (*pentru că, ca să, deși, când, dacă*) and past/present/spoken-future tenses (*am mers / merg / o să merg*).

| ID | EARS Statement | Priority | Status |
|---|---|---|---|
| **FR-CEFR-001** | **The system shall** expose a dedicated primary sidebar navigation item **`Nivelul meu (CEFR)`** (`evaluare_cefr`) with badge `A1–B1` that opens the full-stage CEFR Heritage Assessor (`src/components/cefrAssessorView.ts`). | Must | 🆕 v0.5 |
| **FR-CEFR-002** | **When** an assessment runs, **the system shall** evaluate 14 steps across **4 CEFR dimensions** using rotating parallel item pools so repeat assessments remain fresh:<br>1. **Listening & Reading Story Comprehension (`3 steps`, `A2 ➔ B1+`):** 3–4 sentence spoken/written micro-stories with cause/contrast/inference questions.<br>2. **Adaptive Morphosyntax Staircase (`5 steps`, `A1+ ➔ B1+`):** CAT-adaptive branching stepping up on correct answers and down on slips across the 10 interference categories.<br>3. **Natural Idioms, Connectors & 3 Tenses (`4 steps`, `A2 ➔ B1+`):** Spoken future (*o să + subjunctive*), past/present switching, B1 connectors (*pentru că, ca să, deși, dacă*), and calque avoidance.<br>4. **Active Sentence Production (`2 steps`, `A2 ➔ B1+`):** Open narrative (past + future) and opinion (*pentru că...*) prompts supporting both Walkie-Talkie `ro-RO` voice input (`🎤`) and typing. | Must | 🆕 v0.5 |
| **FR-CEFR-003** | **When** evaluating active sentence production, **the system shall** grade responses via a **Gemini CEFR Rubric Endpoint (`POST /api/tutor/assess-cefr`)** against official Youth A1–B1+ descriptors (with a deterministic linguistic rubric analyzer fallback offline/unauthenticated), returning constructive bilingual feedback (`Ro` + `En`). | Must | 🆕 v0.5 |
| **FR-CEFR-004** | **Upon** completing the 14 steps, **the system shall** display a **Spiky Heritage CEFR Scorecard** showing overall verified band (`A1+` / `A2` / `A2+` / `B1` / `B1+`), explicit **B1 Confirmation Status**, separate sub-bands for each of the 4 dimensions, prioritized focus areas, assessment history over time, and a 1-click **"Calibrează `Lecția de azi` la acest nivel"** action that synchronizes `PracticeBufferStore` tiers and starting unit. | Must | 🆕 v0.5 |
| **FR-CEFR-005** | **The system shall** include B1 discourse connectors (*pentru că, ca să, deși, dacă*) and past/present/spoken-future (*o să + subjunctive*) exercises inside Tiers 3–4 of `Lecția de azi` so daily practice builds complete CEFR B1 proficiency. | Must | 🆕 v0.5 |

---

## 4. Non-Functional Requirements

| ID | EARS Statement | Priority |
|---|---|---|
| **NFR-UX-001** | **The system shall** keep every `Lecția de azi` step to a single uncluttered card (`max-width: 680px`), with ≤2 short sentences of explanation + 1 concise English subtitle. | Must |
| **NFR-UX-002** | **The system shall** maintain ≥48×48px touch targets across all options and word-bank tiles on Galaxy Tab A9+ (1920×1200) and desktop. | Must |
| **NFR-PERF-001** | **Step-to-step transitions** inside an active 8-step practice **shall** execute in **<100ms** with zero network blocking (all AI generation occurs asynchronously via background pack pre-fetching). | Must |
| **NFR-TYPE-001** | **The system shall** enforce proper comma-below Romanian diacritics (**ș, ț, ă, â, î**) across all curated and agent-generated content. | Must |

---

## 5. Constraints

| ID | Constraint |
|---|---|
| **CON-001** | TypeScript strict mode, Vite, vanilla TS (no heavy frontend framework), `@atelier/kids-learning-core` shared primitives |
| **CON-002** | Cloudflare Pages + Pages Functions + D1 for hosting, auth, rate limiting, and cross-device delta sync |
| **CON-003** | Live agentic pack generation uses Gemini API (`GEMINI_API_KEY`, `gemini-2.5-flash` primary for reliable Romanian grammar + JSON schema compliance) |
