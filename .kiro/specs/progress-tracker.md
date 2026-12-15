# Miorița — Progress Tracker (Engineering & 1-Year Learning Horizon)

> **Last Updated**: 2026-12-15 · **Spec Version**: v0.5.0 · **Learner**: Tudor (8, Year 4, ADHD · 1-Year Target: CEFR Youth B1)
> **Canonical State File**: [`content/tutor/tudor-progress.json`](../../content/tutor/tudor-progress.json)
> **1-Year Curriculum Map**: [`content/tutor/year-plan.json`](../../content/tutor/year-plan.json)

---

## Part 1: Engineering Implementation Tracker

### v0.1–v0.3 Baseline (Phases 0–13) — ✅ Completed (287 pts)
- [x] **Phases 0–8 (Foundation, Map, 9 Mini-Games, Grammar Book, Rug & Parent Auth/Sync):** Vite vanilla-TS PWA, `RomaniaMap`, `SidebarNav`, all 9 taxonomy stations (`GEN`, `CAS`, `CLQ`, `ART`, `SUB`, `POS`, `NUM`, `CLI`, `AGR`/`ORD`), `CasaGramaticiiModal`, `AntrenamentulZileiStation`, `StanaMioriteiStation`, Google GIS + PBKDF2 PIN `FamilyAuth`, `CaietulLuiTataModal`, IndexedDB + D1 delta sync.
- [x] **Phases 9–12 (1-Year Horizon Data, 7-Box SRS, Widgets, Voice & Serverless Gemini Proxy):** `TutorProgressManager`, 7-box SRS (`srs.ts`), 6 interactive widgets, `VoiceRecognizer`, `/api/tutor/chat` (`MioritaTutorProxy`).
- [x] **Phase 13 (Navigation Streamlining, Folk Watercolor Pack & `@atelier/kids-learning-core`):** Clean kid navigation, SVG folk icons, non-false-praise feedback, shared core delegation, PWA SW v6.

---

### v0.4 Duolingo-Style Mixed `Lecția de azi`, Bilingual Subtitles & On-the-Fly Agentic Packs (Phase 14 — 34 pts) — ✅ 100% Complete

- [x] **T-14.1** Define bilingual `PracticeExercise` types (`src/content/pocPracticeEngine.ts`) & deterministic validator (`validateAndNormalizePocExercise`) preventing dropped tokens (e.g. `"și"`), duplicate options, and missing English subtitles
- [x] **T-14.2** Repair broken curated cards in `grammarProficiencyStore.ts` (Nuggets 1, 3, 7, 10) & build `src/content/unifiedBankAdapter.ts` turning all 9 verified station banks + `questSets.ts` (**400+ items**) into bilingual Duolingo-style drills
- [x] **T-14.3** Build 1-Year / 12-Unit **4-Tier Mixed-Concept Session Composer** (`src/content/practiceComposer.ts`) interleaving all 10 website categories (`40%` Unit frontier · `40%` cross-website 7-box SRS · `20%` *Caiet* weak spots) with rolling 220-item anti-repeat history
- [x] **T-14.4** Build batch **Gemini Pack Agent** (`MioritaTutorProxy.generatePracticePack` + `POST /api/tutor/generate-pack` + `GET /api/audio/tts` + local Vite dev support) generating fresh 8-exercise mixed packs on the fly
- [x] **T-14.5** Build client-side **Pre-Fetched Practice Buffer** (`src/storage/practiceBufferStore.ts`) for <100ms instant session launch & background replenishment
- [x] **T-14.6** Redesign `Lecția de azi` (`src/components/lectiaDeAziPoc.ts` & `src/stations/tutoreAgentic.ts`) into a calm, uncluttered **Bounded 8-Step Flow** (Start Card ➔ Progress Bar `1/8..8/8` ➔ `word_bank` / `multiple_choice` / `spot_the_trap` / `match_pairs` / `concept_tip` with **English subtitles everywhere** ➔ Mistake Replay ➔ Practice Complete celebration)
- [x] **T-14.7** Update `Caietul lui Tata` 4-tier mastery inspector & add 50-session zero-repeat + lifecycle test suites (`tests/pocPracticeEngine.test.ts`)

---

### v0.5 Dedicated CEFR Youth B1 Assessor & B1 Discourse/Tense Expansion (Phase 15 — 27 pts) — ✅ 100% Complete

- [x] **T-15.1** Add CEFR B1 discourse connectors (*pentru că, ca să, deși, dacă*) and 3-tense (*trecut / prezent / viitor cu „o să”*) exercises into `src/content/unifiedBankAdapter.ts`
- [x] **T-15.2** Build 4-dimension CAT-adaptive CEFR-YL Assessor Engine (`src/content/cefrAssessorEngine.ts`: `A1+ ➔ B1+`, Conservative B1 Confirmation Rule, deterministic linguistic rubric, & 1-click `PracticeBufferStore` calibration)
- [x] **T-15.3** Add Gemini CEFR Production Rubric grader (`MioritaTutorProxy.assessCefrProduction`, `POST /api/tutor/assess-cefr`, and Vite dev middleware)
- [x] **T-15.4** Build dedicated **`Nivelul meu (CEFR)`** view (`src/components/cefrAssessorView.ts` with `🎤` voice dictation, audio stories & 4-Skill Spiky Scorecard), add `compass` SVG icon, wire primary `SidebarNav` item, and show CEFR history in `Caietul Părintelui`
- [x] **T-15.5** Add `tests/cefrAssessor.test.ts` and deploy `miorita-cache-v8` to Cloudflare Pages

---

## Part 2: Tudor's 1-Year Learning Horizon ("12 Unități · Nivelul 1 ➔ 4")

> **Cadence:** **2–4 practices/week** (~5–7 min / 8 challenges each) = **~120–160 practices/year** (~1,000–1,300 mixed challenges). Zero penalties for missed days.

| Unit | Months | Tier Target | New Concepts Unlocked | Mixed Review Pool |
|---|---|---|---|---|
| **U1–U3** | M1–M3 | **🌱 Tier 1 (Ucenic)** | `GEN` (*un/o, doi/două*), `CLQ` (*am 8 ani, mi-e frig*), `ART` (*-ul, -le, -a*) | Progressive mix across `GEN`, `CLQ`, `ART` + Noun/Verb basics |
| **U4–U6** | M4–M6 | **🌿 Tier 2 (Călător)** | `CAS` (*casa bunicii, mingea băiatului*), `SUB` (*vreau să merg*), `AGR` + `ORD` (*mașină roșie*) | 2-concept sentences mixing 7 categories + *Caiet* home slips |
| **U7–U9** | M7–M9 | **⭐ Tier 3 (Meșter)** | `NUM` (*douăzeci de...*), `POS` (*al, a, ai, ale*), `CLI` (*l-am văzut pe..., o ajut pe...*) | **All 10 website categories interleaved** + 7–8 tile Word Banks |
| **U10–U12** | M10–M12 | **👑 Tier 4 (Mare Meșter)** | *pe masă* vs *pe masa mare*, 3rd-person *să meargă*, idioms, diacritics (**ș, ț, ă, â, î**), multi-trap repair | **Full-website adaptive spiral** + on-the-fly Gemini Agent packs |
