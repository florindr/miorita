# NORTH STAR: Miorița (Romanian for heritage kids, "Satul Mioriței")

- **Learner:** Tudor (8, Year 4, ADHD). Speaks Romanian at home but **thinks in English**. Gets the meaning across, then trips on the parts of Romanian that English doesn't have.
- **Mission:** Find Tudor's *own* English-interference errors (*casa la bunica*, *un casă*, *sunt 8 ani*, *vreau merg*) and repair them through short, Duolingo-paced mixed practices until authentic Romanian feels natural.
- **Heritage-Focused, Duolingo-Paced (Not From-Zero Vocab):** He doesn't need to learn *"apple = măr"* from zero. Instead, **`Lecția de azi`** works like a **Duolingo practice loop built specifically for heritage grammar & phrasing**: a clear start, an 8-challenge progress bar mixing **all 10 concepts on the website**, mistake replay at the end, and a rewarding finish screen—getting progressively more challenging across a **1-year horizon** (2–4 practices/week, ~120–150 practices/year).
- **Calm UI + English Subtitles Everywhere:** One clean task on screen at a time (no nested boxes or noisy grammar jargon). Every Romanian explanation, rule, prompt, and hint carries a **calm English subtitle underneath** so Tudor immediately understands *why* a form works without struggling through Romanian meta-grammar terms.
- **Hybrid On-the-Fly Agentic Content + Verified Banks:**
  - **Gemini Lesson Agent (`/api/tutor/generate-pack`):** Dynamically generates fresh, age-appropriate mixed exercise packs tailored to Tudor's current difficulty tier (Levels 1–4), 7-box SRS due concepts, and real home errors from *Caietul lui Tata*.
  - **Pre-Fetched & Validated (Zero Wait, Zero Nonsense):** Agent packs are generated in batches, checked by a strict deterministic validator (verifying natural sentence structure, complete word-bank tiles, and bilingual subtitles), and pre-fetched into local storage so transitions are instant (<100ms).
  - **400+ Curated Multi-Station Fallback Pool:** All 9 village station banks and *Cartea gramaticii* feed the same unified exercise engine so Tudor never hits a 10-card repeat loop—even offline.
- **Mascot & Companion:** **Miorița**, a warm, playful ewe-lamb with an embroidered collar and a tiny brass bell (*talangă*). Never punitive: zero lost hearts, zero red error buzzers, zero streak resets. Missed questions simply return at the end of the 8-step practice so Tudor finishes with mastery.
- **Hardware:** Samsung Galaxy Tab A9+ (1920×1200, 16:10) and Desktop Browser. Touch targets ≥48px, crisp 60fps UI.
- **Aesthetic:** **Rustic Romanian, light touch.** Unbleached linen, red-and-black *ie* cross-stitch accents, Maramureș walnut wood, Horezu earth tones, Voroneț blue, generous whitespace.
- **Stack:** Vite + vanilla TypeScript PWA on Cloudflare Pages, local-first IndexedDB with Cloudflare D1 delta sync, and Cloudflare Pages Functions proxying Gemini structured JSON generation.

## The Core Loop (v0.4)

```
 Home & Session Slips       10-Category Mastery        Bounded 8-Step Practice        1-Year Progression
 (Caietul lui Tata &  ──▶   Vector + 7-Box SRS   ──▶   "Lecția de azi" (Mixed   ──▶   (Levels 1→4, Weekly 🔥
  missed items)             + Pre-Fetched Agent        Duolingo-style drills +        Goal & Covorul meu)
        ▲                   Exercise Pack              English subtitles)                    │
        └────────────────────────────────────────────────────────────────────────────────────┘
```

## Spec Set

| Doc | Purpose |
|---|---|
| [requirements.md](.kiro/specs/requirements.md) | EARS requirements (MoSCoW) — v0.4 Bounded Mixed-Concept Practice, English Subtitles & On-the-Fly Agent |
| [design.md](.kiro/specs/design.md) | Technical architecture: Hybrid Agentic Session Composer, Exercise Validator, 4-Tier Difficulty & Calm UI |
| [art-direction.md](.kiro/specs/art-direction.md) | AI imagery, SVG motifs and visual tokens |
| [backlog.md](.kiro/specs/backlog.md) | Phased epics, completed v0.1–v0.3 baseline & Phase 14 (v0.4) implementation backlog |
| [progress-tracker.md](.kiro/specs/progress-tracker.md) | Engineering tracker & Tudor's 1-year learning horizon |
