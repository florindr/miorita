# Miorița: Product Backlog

> **Version**: 0.4.0 · **Date**: 2026-12-13 · **Status**: ACTIVE (Phases 0–13 Completed ✅ · Phase 14 v0.4 Duolingo-Style Mixed Practice & On-the-Fly Agent Planned 📋)
> **Estimation**: Fibonacci (1, 2, 3, 5, 8, 13)
> **Traceability**: [requirements.md](requirements.md) · [design.md](design.md) · [art-direction.md](art-direction.md) · [progress-tracker.md](progress-tracker.md)

## Definition of Done
1. ✅ `tsc --noEmit` (app + functions) strict, `npm test` (`tsx --test tests/*.test.ts`) green
2. ✅ `npm run content:lint` green (comma-below ș/ț, natural sentences, complete tokens, valid schemas)
3. ✅ **100% Bilingual Subtitles:** Every explanation, prompt, tip, and hint in `Lecția de azi` includes a clear English subtitle
4. ✅ **Bounded Duolingo-Style Loop:** Clear Start Card ➔ 8-Step Progress Bar ➔ Mistake Replay ➔ Celebration End Screen (zero endless/10-card loops)
5. ✅ Touch targets ≥48px; <100ms step transitions via pre-fetched agent pack buffer + 400+ item unified bank

## Roadmap at a Glance

```mermaid
flowchart LR
  subgraph V1_V3["v0.1–v0.3 Foundation (Completed ✅)"]
    P0_8["Phases 0–8 · Map, 9 Stations, Casa Gramaticii, Rug, Caiet & Sync ✅"]
    P9_12["Phases 9–12 · 7-Box SRS, Widgets, Voice & Gemini Proxy ✅"]
    P13["Phase 13 · Calm 3-Room Nav & Folk Watercolor UI ✅"]
    P0_8 --> P9_12 --> P13
  end

  subgraph V4["v0.4 Duolingo-Style Mixed 'Lecția de azi' & Agentic Pack Engine"]
    P13 --> P14_1["14.1 · Schema, Validator & 400+ Unified Bilingual Bank"]
    P14_1 --> P14_2["14.2 · 1-Year 4-Tier Adaptive Mixer (All 10 Concepts)"]
    P14_2 --> P14_3["14.3 · On-the-Fly Gemini Batch Agent & Pre-Fetch Buffer"]
    P14_3 --> P14_4["14.4 · Calm Bounded 8-Step UI + EN Subtitles + Mistake Replay"]
  end
```

---

# Completed Baseline: Phases 0–13 (v0.1–v0.3 ✅)

| Phase | Summary of Delivered Components | Pts | Status |
|---|---|---|---|
| **Phases 0–8 (v0.1)** | Vite vanilla-TS PWA, `RomaniaMap`, `SidebarNav`, all 9 taxonomy mini-game stations (`GEN..ORD`), `CasaGramaticiiModal`, `AntrenamentulZileiStation`, `StanaMioriteiStation` (*Covorul meu*), `FamilyAuth` + Google sign-in + PBKDF2 PIN, `CaietulLuiTataModal`, IndexedDB + Cloudflare D1 delta sync. | 186 | ✅ Done |
| **Phases 9–12 (v0.2)** | 7-Box 1-year SRS (`srs.ts`), `TutorProgressManager` (*Focul de la Stână*), 6 interactive JS tutor widgets, `VoiceRecognizer`, serverless Gemini proxy (`mioritaTutorProxy.ts`, `functions/api/tutor/chat.ts`). | 80 | ✅ Done |
| **Phase 13 (v0.3)** | Streamlined kid navigation, folk watercolor & SVG icon pack, honest non-false-praise feedback, shared `@atelier/kids-learning-core` integration, PWA cache v6 hardening. | 21 | ✅ Done |

---

# Phase 14: Duolingo-Style Mixed `Lecția de azi`, Bilingual Subtitles & On-the-Fly Agentic Packs *(v0.4)*

### Story 14.1: Unified Bilingual Exercise Model, Validator & Curated Content Repair
| Task | Description | Pts | Traces | Status |
|---|---|---|---|---|
| **T-14.1** | Define `src/types/practiceTypes.ts` (`PracticeExercise`: `multiple_choice`, `word_bank`, `spot_the_trap`, `match_pairs`, `concept_tip` with mandatory `Ro` + `En` subtitle fields and `DifficultyTier 1..4`) and implement deterministic `src/content/exerciseValidator.ts` (enforcing `correctTokens.join === targetSentenceRo`, unique options, comma-below diacritics, and zero false praise). | 3 | FR-LEC-003/006, FR-AGT-003 | ✅ Done |
| **T-14.2** | Fix broken/nonsensical sentences and missing `"și"` tokens in `STARTER_CONVERSATIONAL_LESSONS` (`src/storage/grammarProficiencyStore.ts`), and build `src/content/unifiedBankAdapter.ts` converting all 9 existing verified station banks + `questSets.ts` (**400+ curated items** across all 10 categories) into bilingual Duolingo-style exercises (`word_bank`, `multiple_choice`, `spot_the_trap`, `match_pairs`) with complete English subtitles. | 5 | FR-LEC-006, FR-BIL-001, FR-AGT-004 | ✅ Done |

### Story 14.2: 1-Year 4-Tier Mixed-Concept Session Composer
| Task | Description | Pts | Traces | Status |
|---|---|---|---|---|
| **T-14.3** | Implement `src/content/practiceComposer.ts`: 12-Unit / 1-Year progression (120 core practices + unlimited adaptive practices for 2–4×/week cadence), 4-tier per-category difficulty (`Ucenic` ➔ `Călător` ➔ `Meșter` ➔ `Mare Meșter`), 40/40/20 interleaving across **all 10 website categories** + 7-box SRS + `Caietul lui Tata`, mechanic rotation, and rolling 200-item `seenHashes` anti-repeat guard. | 5 | FR-MIX-001..004 | ✅ Done |

### Story 14.3: On-the-Fly Gemini Batch Pack Agent & Background Pre-Fetcher
| Task | Description | Pts | Traces | Status |
|---|---|---|---|---|
| **T-14.4** | Implement `MioritaTutorProxy.generatePracticePack()` + Cloudflare Pages Function `functions/api/tutor/generate-pack.ts` (plus Vite local-dev middleware when `.env` / `.dev.vars` `GEMINI_API_KEY` is set): generates a mixed 8-exercise bilingual JSON pack via `gemini-2.5-flash` conditioned on Tudor's 10-category mastery tiers, SRS due items, *Caiet* errors, rotating kid themes, and `avoidSentences`. | 5 | FR-AGT-001/005 | ✅ Done |
| **T-14.5** | Implement client-side `src/storage/practiceBufferStore.ts`: caches 1–2 validated AI `PracticePack`s in profile-scoped storage/IndexedDB and triggers silent background replenishment on session start/finish so step transitions stay <100ms. | 3 | FR-AGT-002, NFR-PERF-001 | ✅ Done |

### Story 14.4: Bounded Calm `Lecția de azi` UI with English Subtitles & Mistake Replay
| Task | Description | Pts | Traces | Status |
|---|---|---|---|---|
| **T-14.6** | Redesign `src/stations/tutoreAgentic.ts` (`Lecția de azi`) into a calm, decluttered Duolingo-style 4-stage flow:<br>1. **Practice Start Card** (Unit #, Practice #, Tier badge, Weekly 🔥 goal, Today's mixed concept pills, *"Începe practica (8 pași)"*).<br>2. **Clean 8-Step Challenge Stage** (top segmented progress bar `1/8..8/8`, `✕` exit, interactive renderers for `word_bank`, `multiple_choice`, `spot_the_trap`, `match_pairs`, `concept_tip`, clean `🔊` sentence audio, and slide-up bilingual feedback tray with **English subtitles everywhere**; zero nested jargon boxes or bottom clutter drawers).<br>3. **Mistake Replay Queue** (*"Runda de revanșă"* at end of session for any missed items).<br>4. **Practice Complete Screen** (+Ochiuri de Aur, accuracy, leveled-up skills, Weekly 🔥 update, *Parola de Cină* + EN subtitle, *"Gata pe azi"* & *"Încă o practică bonus"*). | 8 | FR-LEC-001..005, FR-BIL-001..003, FR-UI-001..002 | ✅ Done |
| **T-14.7** | Update `CaietulLuiTataModal` parent inspector to show 4-tier mastery across all 10 categories & 12 Units, and add comprehensive automated tests (`tests/practiceValidatorAndComposer.test.ts`, `tests/lectiaDeAziFlow.test.ts`, plus 50-session zero-repeat simulation). | 5 | FR-CAIET-001, Design §6 | ✅ Done |

**Phase 14 Total: 34 pts**

---

# Phase 15: Dedicated CEFR Youth B1 Assessor & B1 Discourse/Tense Expansion *(v0.5)*

| Task | Description | Pts | Traces | Status |
|---|---|---|---|---|
| **T-15.1** | Expand `src/content/unifiedBankAdapter.ts` with 16 CEFR B1 discourse-connector (*pentru că, ca să, deși, dacă*) and 3-tense (*trecut / prezent / viitor cu „o să”*) exercises in Tiers 3–4 | 3 | FR-CEFR-005 | ✅ Done |
| **T-15.2** | Build `src/content/cefrAssessorEngine.ts`: 4-dimension CAT-adaptive CEFR-YL assessment bank (`A1+` ➔ `B1+`, multiple parallel pools), deterministic linguistic production rubric, assessment history persistence, and 1-click `PracticeBufferStore` auto-calibrator | 8 | FR-CEFR-002..004 | ✅ Done |
| **T-15.3** | Add Gemini CEFR Production Rubric grader (`MioritaTutorProxy.assessCefrProduction`, `functions/api/tutor/assess-cefr.ts`, and Vite dev middleware) | 5 | FR-CEFR-003 | ✅ Done |
| **T-15.4** | Build calm bilingual `src/components/cefrAssessorView.ts` (with `🎤` voice dictation + typing + audio stories + Spiky 4-Skill B1 Report), add custom `compass` folk icon, wire dedicated **`Nivelul meu (CEFR)`** item in `SidebarNav` & `main.ts`, and display CEFR history in `CaietulLuiTataModal` | 8 | FR-CEFR-001/004, FR-NAV-001 | ✅ Done |
| **T-15.5** | Add `tests/cefrAssessor.test.ts` verifying CAT staircase, B1 confirmation threshold, production rubric, calibration, and edge security invariants; deploy to Cloudflare Pages | 3 | Design §7 | ✅ Done |

**Phase 15 Total: 27 pts**
