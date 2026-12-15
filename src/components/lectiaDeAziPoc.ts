// src/components/lectiaDeAziPoc.ts — v0.4 Bounded 8-Step Bilingual Duolingo-Style Mixed Practice Engine
// Features:
// - Clear Beginning (Unit & Practice Start Card) -> 8-Step Segmented Progress Bar -> Mistake Replay -> Celebratory End
// - Calm, uncluttered single-task layout with mandatory English subtitles underneath every explanation & prompt
// - Interleaves all 10 website categories across a 1-Year (12-Unit / 120+ Practice) 4-Tier Adaptive Curriculum
// - Pre-fetches Gemini Agent packs in the background (<100ms launch) + 400+ item Unified Bilingual Bank
// - Plays studio neural MP3 clips when matched + on-the-fly Romanian TTS snippets for dynamic sentences

import { folkIcon } from './folkIcons';
import { sound } from '../audio/synth';
import {
  CATEGORY_LABELS,
  type MatchPairsPocExercise,
  type MultipleChoicePocExercise,
  type PocCategoryCode,
  type PocDifficultyTier,
  type PocExercise,
  type PocPracticePack,
  type SpotTheTrapPocExercise,
  type WordBankPocExercise,
} from '../content/pocPracticeEngine';
import {
  PracticeComposer,
  SESSION_STEP_COUNT,
  getUnitForPracticeCount,
} from '../content/practiceComposer';
import {
  PracticeBufferStore,
  TIER_BADGES,
} from '../storage/practiceBufferStore';
import { TutorProgressManager } from '../storage/tutorProgress';
import { recordSrsAttempt } from '../storage/srs';
import { MioritaDB } from '../storage/db';
import { getCaietEntries, saveCaietEntry } from './caietulLuiTata';
import { FamilyAuth } from '../auth/familyAuth';
import { escapeHtml } from '../utils/html';
import { shuffleArray } from '../utils/shuffle';

type PracticeStage = 'intro' | 'generating' | 'active' | 'complete';

interface FeedbackState {
  isCorrect: boolean;
  headlineRo: string;
  headlineEn: string;
  explanationRo: string;
  explanationEn: string;
  audioPhraseRo: string;
}

interface WordTileItem {
  tileId: string;
  text: string;
}

export interface LectiaDeAziPocCallbacks {
  lessonNumber: number;
  onExitToMap?: () => void;
  onProgressSaved?: () => void;
}

export class LectiaDeAziPoc {
  private root: HTMLElement;
  private lessonNumber: number;
  private onExitToMap?: () => void;
  private onProgressSaved?: () => void;

  private stage: PracticeStage = 'intro';
  private tierOverride: PocDifficultyTier | null = null;
  private previewPack: PocPracticePack;
  private activePack: PocPracticePack;
  private mainQueue: PocExercise[] = [];
  private replayQueue: PocExercise[] = [];
  private isInReplayMode = false;
  private stepIndex = 0;

  // Per-step interactive state
  private feedback: FeedbackState | null = null;
  private selectedOptionIdx: number | null = null;
  private wordBankPool: WordTileItem[] = [];
  private wordBankSelectedIds: string[] = [];
  private pairRightOrder: Array<{ id: string; rightRo: string }> = [];
  private selectedLeftPairId: string | null = null;
  private matchedPairIds = new Set<string>();
  private mismatchedPairFlash: { leftId?: string; rightId?: string } | null = null;

  // Session metrics & level-up highlights
  private firstTryCorrectCount = 0;
  private totalPrimarySteps = SESSION_STEP_COUNT;
  private stitchesEarned = 0;
  private leveledUpCategories: Array<{ category: PocCategoryCode; newTier: PocDifficultyTier }> = [];
  private generatorNoticeEn = '';
  private sessionPersisted = false;
  private pendingTimers = new Set<ReturnType<typeof setTimeout>>();

  constructor(root: HTMLElement, callbacks: LectiaDeAziPocCallbacks) {
    this.root = root;
    this.lessonNumber = callbacks.lessonNumber;
    this.onExitToMap = callbacks.onExitToMap;
    this.onProgressSaved = callbacks.onProgressSaved;

    this.previewPack = PracticeComposer.composeNextSession({ preferCuratedOnly: true });
    this.activePack = this.previewPack;

    // Silently pre-fetch next live Gemini pack in the background if online/authorized
    void PracticeBufferStore.prefetchNextPackInBackground();

    this.render();
  }

  public destroy(): void {
    for (const t of this.pendingTimers) clearTimeout(t);
    this.pendingTimers.clear();
  }

  private getActiveExercise(): PocExercise | undefined {
    return this.isInReplayMode ? this.replayQueue[0] : this.mainQueue[this.stepIndex];
  }

  private getEffectiveTier(): PocDifficultyTier {
    if (this.tierOverride) return this.tierOverride;
    const prog = PracticeBufferStore.getState();
    const { unit } = getUnitForPracticeCount(prog.completedPractices);
    return Math.max(unit.baseTier, PracticeBufferStore.getOverallTier()) as PocDifficultyTier;
  }

  private refreshPreviewPack(): void {
    this.previewPack = PracticeComposer.composeNextSession({
      overrideTier: this.tierOverride || undefined,
      preferCuratedOnly: true,
    });
  }

  public startNextComposedSession(): void {
    const pack = PracticeComposer.composeNextSession({
      overrideTier: this.tierOverride || undefined,
    });
    this.startPack(pack);
    // Replenish background AI buffer asynchronously while child plays
    void PracticeBufferStore.prefetchNextPackInBackground(this.tierOverride || undefined);
  }

  private startPack(pack: PocPracticePack): void {
    this.activePack = pack;
    this.mainQueue = [...pack.exercises];
    this.replayQueue = [];
    this.isInReplayMode = false;
    this.stepIndex = 0;
    this.firstTryCorrectCount = 0;
    this.totalPrimarySteps = this.mainQueue.length;
    this.stitchesEarned = 0;
    this.leveledUpCategories = [];
    this.sessionPersisted = false;
    this.stage = 'active';

    PracticeBufferStore.markExercisesSeen(this.mainQueue);
    this.prepareStepState();
    sound.playWoodenTap();
    this.render();
  }

  private prepareStepState(): void {
    this.feedback = null;
    this.selectedOptionIdx = null;
    this.wordBankPool = [];
    this.wordBankSelectedIds = [];
    this.pairRightOrder = [];
    this.selectedLeftPairId = null;
    this.matchedPairIds.clear();
    this.mismatchedPairFlash = null;

    const ex = this.getActiveExercise();
    if (!ex) return;

    if (ex.type === 'word_bank') {
      const allWords = [...ex.correctTokens, ...ex.distractorTokens];
      this.wordBankPool = shuffleArray(
        allWords.map((text, i) => ({
          tileId: `tile-${i}-${text}`,
          text,
        }))
      );
    } else if (ex.type === 'match_pairs') {
      this.pairRightOrder = shuffleArray(
        ex.pairs.map((p) => ({
          id: p.id,
          rightRo: p.rightRo,
        }))
      );
    }
  }

  public async generateAndStartLiveAgentPack(): Promise<void> {
    if (this.stage === 'generating') return;
    this.stage = 'generating';
    this.generatorNoticeEn = '';
    sound.playWoodenTap();
    this.render();

    const activeProfile = FamilyAuth.getActiveProfile();
    const prog = PracticeBufferStore.getState(activeProfile.id);
    const tier = this.getEffectiveTier();
    const caietMistakes = getCaietEntries()
      .slice(0, 4)
      .map((e) => `${e.said} -> ${e.correct}`);
    const avoidSentences = prog.seenHashes
      .filter((h) => h.startsWith('s:'))
      .slice(0, 20)
      .map((h) => h.slice(2));

    try {
      const res = await fetch('/api/tutor/generate-pack', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...FamilyAuth.getAuthHeaders(),
        },
        body: JSON.stringify({
          childName: activeProfile.name || 'Copil',
          tier,
          practiceNumber: prog.completedPractices + 1,
          recentMistakes: caietMistakes,
          avoidSentences,
        }),
      });

      if (res.ok) {
        const pack = (await res.json()) as PocPracticePack;
        if (pack && Array.isArray(pack.exercises) && pack.exercises.length >= 6) {
          this.startPack(pack);
          return;
        }
      } else if (res.status === 401) {
        this.generatorNoticeEn =
          'Loaded a fresh 8-step practice from the 400+ verified bank (sign in with Google in Family Menu to enable live cloud AI generation).';
      } else {
        this.generatorNoticeEn =
          'Live AI temporarily busy — loaded a fresh unseen 8-step practice from the verified bank.';
      }
    } catch {
      this.generatorNoticeEn =
        'Offline mode — loaded a fresh unseen 8-step practice from the 400+ verified bank.';
    }

    const composed = PracticeComposer.composeNextSession({
      overrideTier: this.tierOverride || undefined,
      preferCuratedOnly: true,
    });
    this.startPack(composed);
  }

  private recordCategoryProgress(ex: PocExercise, isCorrect: boolean): void {
    const beforeTier = PracticeBufferStore.getState().categoryMastery[ex.category]?.tier || 1;
    const updated = PracticeBufferStore.recordExerciseOutcome(ex, isCorrect);
    if (
      updated.tier > beforeTier &&
      !this.leveledUpCategories.some((c) => c.category === ex.category)
    ) {
      this.leveledUpCategories.push({ category: ex.category, newTier: updated.tier });
    }
  }

  private recordOutcome(ex: PocExercise, isCorrect: boolean, wrongAttemptText?: string): void {
    if (!this.isInReplayMode) {
      this.recordCategoryProgress(ex, isCorrect);
      recordSrsAttempt(ex.id, ex.category, isCorrect);
      void MioritaDB.recordAttempt({
        itemId: ex.id,
        category: ex.category,
        correct: isCorrect,
      });
    }

    if (isCorrect) {
      if (!this.isInReplayMode) {
        this.firstTryCorrectCount += 1;
        this.stitchesEarned += 3;
      } else {
        this.stitchesEarned += 1;
      }
      sound.playBrassBell();
      sound.speakRomanian(ex.targetSentenceRo);
      this.feedback = {
        isCorrect: true,
        headlineRo: `✓ Foarte bine! „${ex.targetSentenceRo}”`,
        headlineEn: `Nice! "${ex.meaningEn}"`,
        explanationRo: ex.explanationRo,
        explanationEn: ex.explanationEn,
        audioPhraseRo: ex.targetSentenceRo,
      };
    } else {
      sound.playGentleNudge();
      sound.speakRomanian(ex.targetSentenceRo);
      if (wrongAttemptText && !this.isInReplayMode) {
        saveCaietEntry({
          said: wrongAttemptText,
          correct: ex.targetSentenceRo,
          category: ex.category as any,
          source: 'tutor',
        });
      }
      this.replayQueue.push(ex);
      this.feedback = {
        isCorrect: false,
        headlineRo: `🤔 Aproape! Varianta naturală este: „${ex.targetSentenceRo}”`,
        headlineEn: `Almost! Natural meaning: "${ex.meaningEn}" — we'll revisit this at the end.`,
        explanationRo: ex.explanationRo,
        explanationEn: ex.explanationEn,
        audioPhraseRo: ex.targetSentenceRo,
      };
    }
    this.render();
  }

  private advanceStep(): void {
    sound.playWoodenTap();
    if (this.isInReplayMode) {
      this.replayQueue.shift();
      if (this.replayQueue.length === 0) {
        this.finishPractice();
        return;
      }
      this.prepareStepState();
      this.render();
      return;
    }

    const current = this.getActiveExercise();
    if (current?.type === 'concept_tip') {
      this.firstTryCorrectCount += 1;
      this.stitchesEarned += 2;
      PracticeBufferStore.markExercisesSeen([current]);
    }

    if (this.stepIndex + 1 < this.mainQueue.length) {
      this.stepIndex += 1;
      this.prepareStepState();
      this.render();
      return;
    }

    if (this.replayQueue.length > 0) {
      this.isInReplayMode = true;
      this.prepareStepState();
      this.render();
      return;
    }

    this.finishPractice();
  }

  private finishPractice(): void {
    this.stage = 'complete';
    if (!this.sessionPersisted) {
      this.sessionPersisted = true;
      PracticeBufferStore.recordPracticeCompleted();
      TutorProgressManager.recordCompletedSession({
        theme: 'mixed_practice',
        focusCategory: this.activePack.exercises[0]?.category || 'CAS',
        secondaryCategory: this.activePack.exercises[1]?.category || 'CLQ',
        widgetsUsed: ['DuolingoMixedPracticeV4'],
        goldenStitchesEarned: Math.max(10, this.stitchesEarned),
        correctCount: Math.max(1, this.firstTryCorrectCount),
        attemptCount: Math.max(1, this.totalPrimarySteps),
        caughtErrors: [],
        wins: [this.activePack.titleRo],
        parolaDeCina: this.activePack.parolaDeCinaRo,
        completedCheckpointQuest: false,
      });
      sound.playBrassBell();
      if (this.onProgressSaved) this.onProgressSaved();
      void PracticeBufferStore.prefetchNextPackInBackground();
    }
    this.render();
  }

  // ============================================================================
  // Renderers (Calm, Spacious, Bilingual Subtitles Everywhere)
  // ============================================================================

  public render(): void {
    if (this.stage === 'intro') {
      this.renderIntroCard();
      return;
    }
    if (this.stage === 'generating') {
      this.renderGeneratingCard();
      return;
    }
    if (this.stage === 'complete') {
      this.renderCompleteCard();
      return;
    }
    this.renderActiveChallengeCard();
  }

  private renderAudioBadge(phraseRo: string): string {
    const isStudio = sound.hasRecordedAudio(phraseRo);
    return `<span style="font-size: 11px; font-weight: 700; color: #7C6A58; background: var(--linen-pure); border: 1px solid var(--linen-dark); border-radius: 999px; padding: 2px 8px;">${
      isStudio ? '🔊 Voce Studio' : '🔊 Voce'
    }</span>`;
  }

  private renderIntroCard(): void {
    const childName = escapeHtml(FamilyAuth.getActiveProfile().name || 'Copil');
    const presence = TutorProgressManager.getState().presence;
    const prog = PracticeBufferStore.getState();
    const { unit, practiceInUnit } = getUnitForPracticeCount(prog.completedPractices);
    const effectiveTier = this.getEffectiveTier();
    const tierMeta = TIER_BADGES[effectiveTier];
    const hasPrefetchedAi = prog.prefetchedPacks.length > 0;

    const uniqueCategories = Array.from(
      new Set(
        this.previewPack.exercises.flatMap((e) =>
          e.secondaryCategory ? [e.category, e.secondaryCategory] : [e.category]
        )
      )
    ).slice(0, 6);

    const unitTrailDots = Array.from({ length: 10 })
      .map((_, idx) => {
        const isDone = idx + 1 < practiceInUnit;
        const isCurrent = idx + 1 === practiceInUnit;
        const bg = isDone ? '#2E7D32' : isCurrent ? '#D4A017' : '#E5DCD0';
        return `<span style="flex: 1; height: 7px; border-radius: 999px; background: ${bg};"></span>`;
      })
      .join('');

    this.root.innerHTML = `
      <div class="tutore-agentic-stage" data-station="tutore_agentic" style="background: #FFFDF9; border: 2px solid var(--linen-dark); border-radius: 22px; padding: 30px 32px; box-shadow: 0 10px 30px rgba(62, 42, 30, 0.06); display: flex; flex-direction: column; gap: 22px;">
        
        <!-- Quiet Top Meta Row -->
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; border-bottom: 1px solid var(--linen-dark); padding-bottom: 14px;">
          <span style="font-size: 12px; font-weight: 800; color: #7C6A58; text-transform: uppercase; letter-spacing: 0.05em;">
            Lecția #${this.lessonNumber} · ${escapeHtml(unit.titleRo)}
          </span>
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span style="font-size: 12px; font-weight: 800; color: ${tierMeta.color}; background: #FFFFFF; border: 1.5px solid ${tierMeta.color}; border-radius: 999px; padding: 3px 10px;">
              ${tierMeta.icon} ${escapeHtml(tierMeta.labelRo)}
            </span>
            <span style="font-size: 12px; font-weight: 800; color: #8A5A00; background: #FFF8E7; border: 1px solid #EBD39A; border-radius: 999px; padding: 4px 12px;">
              🔥 ${presence.sessionsThisWeek} / ${prog.weeklyTarget} săptămâna asta
            </span>
          </div>
        </div>

        <!-- Calm Bilingual Hero Title -->
        <div style="display: flex; flex-direction: column; gap: 6px;">
          <h2 style="font-family: var(--font-serif); font-size: 27px; color: var(--walnut); margin: 0;">
            Bună, ${childName}! Gata pentru practica de azi?
          </h2>
          <p style="font-size: 15px; color: #6C5B4F; margin: 0; line-height: 1.5;">
            8 provocări scurte care amestecă toate conceptele din sat și cresc treptat în dificultate.
          </p>
          <p style="font-size: 13.5px; color: #8A7968; margin: 0;">
            🇬🇧 ${escapeHtml(unit.titleEn)} · Practice ${practiceInUnit} of 10 (~5 min, with English subtitles throughout).
          </p>
        </div>

        <!-- 10-Practice Unit Progress Trail -->
        <div style="display: flex; flex-direction: column; gap: 6px;">
          <div style="display: flex; justify-content: space-between; font-size: 11.5px; font-weight: 700; color: #7C6A58;">
            <span>Progres în Unitatea ${unit.unitNumber} din 12 · Unit ${unit.unitNumber}/12 progress</span>
            <span>Practica ${practiceInUnit} / 10</span>
          </div>
          <div style="display: flex; gap: 5px;">
            ${unitTrailDots}
          </div>
        </div>

        <!-- Clean Concept Pills Mixed in Today's 8 Steps -->
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <div style="font-size: 11.5px; font-weight: 800; color: #7C6A58; text-transform: uppercase; letter-spacing: 0.04em;">
            Amestecul de azi · Concepts mixed in today's 8 steps
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 8px;">
            ${uniqueCategories
              .map((cat) => {
                const meta = CATEGORY_LABELS[cat];
                return `<span style="background: var(--linen-card); border: 1px solid var(--linen-dark); border-radius: 999px; padding: 5px 12px; font-size: 12.5px; font-weight: 700; color: var(--walnut);">
                  ${escapeHtml(meta.ro)} <span style="color: #8A7968; font-weight: 600;">· ${escapeHtml(meta.en)}</span>
                </span>`;
              })
              .join('')}
          </div>
        </div>

        <!-- Compact Difficulty Selector (Auto Adaptive vs Manual Level 1-4) -->
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; background: var(--linen-card); border-radius: 14px; padding: 10px 14px;">
          <span style="font-size: 12.5px; font-weight: 700; color: #5C4E43;">
            Dificultate · Difficulty:
          </span>
          <div style="display: flex; flex-wrap: wrap; gap: 6px;">
            <button
              type="button"
              class="poc-tier-btn"
              data-tier="0"
              style="background: ${this.tierOverride === null ? 'var(--walnut)' : '#FFFFFF'}; color: ${this.tierOverride === null ? '#FFFFFF' : 'var(--walnut)'}; border: 1.5px solid var(--walnut-light); border-radius: 999px; padding: 8px 14px; font-size: 12px; font-weight: 800; cursor: pointer;"
            >
              Adaptiv (${tierMeta.icon})
            </button>
            ${([1, 2, 3, 4] as PocDifficultyTier[])
              .map(
                (t) => `
              <button
                type="button"
                class="poc-tier-btn"
                data-tier="${t}"
                style="background: ${this.tierOverride === t ? 'var(--walnut)' : '#FFFFFF'}; color: ${this.tierOverride === t ? '#FFFFFF' : 'var(--walnut)'}; border: 1.5px solid var(--linen-dark); border-radius: 999px; padding: 8px 12px; font-size: 12px; font-weight: 700; cursor: pointer;"
              >
                ${TIER_BADGES[t].icon} N${t}
              </button>
            `
              )
              .join('')}
          </div>
        </div>

        <!-- Primary & Live-Agent Launch Actions -->
        <div style="display: flex; flex-wrap: wrap; gap: 12px; padding-top: 2px;">
          <button
            type="button"
            id="btnPocStartSession"
            style="flex: 2 1 250px; background: var(--walnut); color: #FFFFFF; border: none; border-radius: 999px; padding: 15px 26px; font-size: 16px; font-weight: 800; cursor: pointer; box-shadow: 0 6px 16px rgba(62, 42, 30, 0.16);"
          >
            Începe practica (8 pași) ${hasPrefetchedAi ? '✨' : ''} ➔
          </button>
          <button
            type="button"
            id="btnPocGenerateAgent"
            title="Generează pe loc 8 exerciții noi cu Gemini · Generate 8 fresh AI challenges now"
            style="flex: 1 1 200px; background: #FFFDF4; color: var(--walnut); border: 2px solid #D4A017; border-radius: 999px; padding: 14px 20px; font-size: 14px; font-weight: 800; cursor: pointer;"
          >
            ✨ Compune cu Agentul
          </button>
        </div>
      </div>
    `;

    this.root.querySelectorAll('.poc-tier-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const raw = Number((btn as HTMLElement).getAttribute('data-tier'));
        this.tierOverride =
          raw === 1 || raw === 2 || raw === 3 || raw === 4 ? raw : null;
        this.refreshPreviewPack();
        sound.playWoodenTap();
        this.render();
      });
    });

    this.root.querySelector('#btnPocStartSession')?.addEventListener('click', () => {
      this.startNextComposedSession();
    });

    this.root.querySelector('#btnPocGenerateAgent')?.addEventListener('click', () => {
      void this.generateAndStartLiveAgentPack();
    });
  }

  private renderGeneratingCard(): void {
    const tier = this.getEffectiveTier();
    this.root.innerHTML = `
      <div class="tutore-agentic-stage" data-station="tutore_agentic" style="background: #FFFDF9; border: 2px solid var(--linen-dark); border-radius: 22px; padding: 48px 32px; box-shadow: 0 10px 30px rgba(62, 42, 30, 0.06); text-align: center; display: flex; flex-direction: column; align-items: center; gap: 14px;">
        <div style="font-size: 42px;">🐑✨</div>
        <h3 style="font-family: var(--font-serif); font-size: 22px; color: var(--walnut); margin: 0;">
          Miorița compune o practică nouă...
        </h3>
        <p style="font-size: 14px; color: #6C5B4F; margin: 0; max-width: 450px; line-height: 1.5;">
          🇬🇧 Generating 8 fresh mixed-concept challenges at Level ${tier} with validated word tiles, English subtitles, and Romanian audio...
        </p>
      </div>
    `;
  }

  private renderActiveChallengeCard(): void {
    const ex = this.getActiveExercise();
    if (!ex) {
      this.finishPractice();
      return;
    }

    const total = this.mainQueue.length || SESSION_STEP_COUNT;
    const completedSteps = this.isInReplayMode
      ? total
      : this.stepIndex + (this.feedback ? 1 : 0);
    const catMeta = CATEGORY_LABELS[ex.category];

    const segmentsHtml = Array.from({ length: total })
      .map((_, i) => {
        const isDone = i < completedSteps;
        const isCurrent = !this.isInReplayMode && i === this.stepIndex;
        const bg = isDone ? '#2E7D32' : isCurrent ? '#D4A017' : '#E6DDD0';
        return `<span style="flex: 1; height: 8px; border-radius: 999px; background: ${bg}; transition: background 0.25s ease;"></span>`;
      })
      .join('');

    this.root.innerHTML = `
      <div class="tutore-agentic-stage" data-station="tutore_agentic" style="background: #FFFDF9; border: 2px solid var(--linen-dark); border-radius: 22px; padding: 26px 30px; box-shadow: 0 10px 30px rgba(62, 42, 30, 0.06); display: flex; flex-direction: column; gap: 20px;">
        
        <!-- Top Duolingo-Style Progress Header -->
        <div style="display: flex; align-items: center; gap: 14px;">
          <button
            type="button"
            id="btnPocExitToIntro"
            title="Înapoi la rezumat · Back to start"
            style="background: transparent; border: 1.5px solid var(--linen-dark); border-radius: 999px; padding: 8px 14px; font-size: 14px; font-weight: 800; color: #7C6A58; cursor: pointer;"
          >
            ✕
          </button>

          <div style="flex: 1; display: flex; gap: 5px; align-items: center;">
            ${segmentsHtml}
          </div>

          <span style="font-size: 12.5px; font-weight: 800; color: #6C5B4F; white-space: nowrap;">
            ${
              this.isInReplayMode
                ? `🔄 Revanșă (${this.replayQueue.length})`
                : `${this.stepIndex + 1} / ${total}`
            }
          </span>
        </div>

        <!-- Subtle Topic Tag + Source Pill -->
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
          <span style="font-size: 12px; font-weight: 800; color: #7C6A58; text-transform: uppercase; letter-spacing: 0.04em;">
            Lecția #${this.lessonNumber} · ${escapeHtml(catMeta.ro)} <span style="font-weight: 600; text-transform: none;">(${escapeHtml(catMeta.en)})</span>
          </span>
          <div style="display: flex; align-items: center; gap: 6px;">
            ${
              ex.source === 'agent' || this.activePack.source === 'agent'
                ? `<span style="font-size: 11px; font-weight: 800; color: #8A5A00; background: #FFF8E6; border: 1px solid #EBD39A; border-radius: 999px; padding: 2px 9px;">✨ Agent</span>`
                : ''
            }
            ${this.renderAudioBadge(ex.targetSentenceRo)}
          </div>
        </div>

        ${
          this.generatorNoticeEn && this.stepIndex === 0
            ? `<div style="font-size: 12px; color: #7C6A58; background: var(--linen-card); border-radius: 10px; padding: 8px 12px;">ℹ️ ${escapeHtml(this.generatorNoticeEn)}</div>`
            : ''
        }

        <!-- Bilingual Instruction Header -->
        <div style="display: flex; flex-direction: column; gap: 4px;">
          <h3 style="font-family: var(--font-serif); font-size: 21px; color: var(--ink-charcoal); margin: 0; line-height: 1.35;">
            ${escapeHtml(ex.instructionRo)}
          </h3>
          <p style="font-size: 14px; color: #6C5B4F; margin: 0; line-height: 1.45;">
            🇬🇧 ${escapeHtml(ex.instructionEn)}
          </p>
        </div>

        <!-- Single Focused Exercise Body -->
        ${this.renderExerciseBody(ex)}

        <!-- Bottom Action or Bilingual Feedback Tray -->
        ${this.renderBottomTray(ex)}
      </div>
    `;

    this.bindChallengeEvents(ex);
  }

  private renderExerciseBody(ex: PocExercise): string {
    if (ex.type === 'concept_tip') {
      return `
        <div style="display: flex; flex-direction: column; gap: 16px;">
          <div style="background: #FFFFFF; border: 1.5px solid var(--linen-dark); border-radius: 16px; padding: 20px 22px; display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;">
            <div style="display: flex; flex-direction: column; gap: 4px;">
              <div style="font-family: var(--font-serif); font-size: 22px; font-weight: 800; color: var(--walnut);">
                „${escapeHtml(ex.targetSentenceRo)}”
              </div>
              <div style="font-size: 14px; color: #6C5B4F;">
                🇬🇧 "${escapeHtml(ex.meaningEn)}"
              </div>
            </div>
            <div style="display: flex; gap: 8px;">
              <button
                type="button"
                class="poc-speak-btn"
                data-phrase="${escapeHtml(ex.targetSentenceRo)}"
                style="background: #FFFDF4; border: 1.5px solid #D4A017; border-radius: 999px; padding: 10px 16px; font-size: 13px; font-weight: 800; color: var(--walnut); cursor: pointer; display: inline-flex; align-items: center; gap: 6px;"
              >
                ${folkIcon('speaker', 16)} Ascultă
              </button>
              <button
                type="button"
                class="poc-speak-slow-btn"
                data-phrase="${escapeHtml(ex.targetSentenceRo)}"
                title="Ascultă mai rar · Slow replay"
                style="background: var(--linen-card); border: 1.5px solid var(--linen-dark); border-radius: 999px; padding: 10px 14px; font-size: 13px; font-weight: 700; color: var(--walnut); cursor: pointer;"
              >
                🐢 Rar
              </button>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 12px;">
            ${ex.contrastChips
              .map(
                (chip) => `
              <button
                type="button"
                class="poc-speak-btn"
                data-phrase="${escapeHtml(chip.phraseRo)}"
                style="background: #FFFFFF; border: 2px solid ${chip.accentColor}; border-radius: 14px; padding: 14px 16px; text-align: left; cursor: pointer; display: flex; flex-direction: column; gap: 4px;"
              >
                <div style="display: flex; align-items: center; justify-content: space-between; width: 100%;">
                  <span style="font-size: 11px; font-weight: 800; color: ${chip.accentColor}; text-transform: uppercase;">
                    ${escapeHtml(chip.badgeRo)}
                  </span>
                  <span style="font-size: 13px;">🔊</span>
                </div>
                <span style="font-family: var(--font-serif); font-size: 20px; font-weight: 800; color: var(--ink-charcoal);">
                  ${escapeHtml(chip.phraseRo)}
                </span>
                <span style="font-size: 12.5px; color: #6C5B4F;">
                  🇬🇧 ${escapeHtml(chip.noteEn)}
                </span>
              </button>
            `
              )
              .join('')}
          </div>

          <div style="background: var(--linen-card); border-radius: 14px; padding: 14px 18px; display: flex; flex-direction: column; gap: 5px;">
            <div style="font-size: 15.5px; color: var(--ink-charcoal); line-height: 1.5;">
              ${escapeHtml(ex.explanationRo)}
            </div>
            <div style="font-size: 13.5px; color: #6C5B4F; line-height: 1.45;">
              🇬🇧 ${escapeHtml(ex.explanationEn)}
            </div>
          </div>
        </div>
      `;
    }

    if (ex.type === 'multiple_choice') return this.renderMultipleChoiceBody(ex);
    if (ex.type === 'word_bank') return this.renderWordBankBody(ex);
    if (ex.type === 'spot_the_trap') return this.renderSpotTheTrapBody(ex);
    return this.renderMatchPairsBody(ex);
  }

  private renderMultipleChoiceBody(ex: MultipleChoicePocExercise): string {
    const filledGap =
      this.selectedOptionIdx !== null
        ? ex.options[this.selectedOptionIdx] || '___'
        : '  ___  ';
    const gapColor = !this.feedback
      ? 'var(--walnut)'
      : this.feedback.isCorrect
        ? '#1E6F3D'
        : '#9A5700';

    return `
      <div style="display: flex; flex-direction: column; gap: 16px;">
        <div style="background: #FFFFFF; border: 1.5px solid var(--linen-dark); border-radius: 16px; padding: 22px; text-align: center; display: flex; flex-direction: column; gap: 8px;">
          <div style="font-family: var(--font-serif); font-size: 23px; font-weight: 700; color: var(--ink-charcoal); line-height: 1.45;">
            ${escapeHtml(ex.sentenceBeforeGapRo)}
            <span style="display: inline-block; min-width: 72px; border-bottom: 2.5px dashed ${gapColor}; color: ${gapColor}; padding: 0 8px; margin: 0 4px; font-weight: 800;">
              ${escapeHtml(filledGap)}
            </span>
            ${escapeHtml(ex.sentenceAfterGapRo)}
          </div>
          <div style="font-size: 13.5px; color: #6C5B4F;">
            🇬🇧 Meaning: "${escapeHtml(ex.meaningEn)}"
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px;">
          ${ex.options
            .map((opt, idx) => {
              const isChosen = this.selectedOptionIdx === idx;
              const isCorrectOpt = idx === ex.correctIndex;
              let bg = '#FFFFFF';
              let border = 'var(--walnut-light)';
              if (this.feedback) {
                if (isCorrectOpt) {
                  bg = '#EBF7F0';
                  border = '#2E7D32';
                } else if (isChosen) {
                  bg = '#FFF7E6';
                  border = '#D9822B';
                }
              }
              return `
                <button
                  type="button"
                  class="poc-mc-option"
                  data-opt-idx="${idx}"
                  ${this.feedback ? 'disabled' : ''}
                  style="background: ${bg}; border: 2px solid ${border}; border-radius: 14px; padding: 14px 18px; font-family: var(--font-serif); font-size: 19px; font-weight: 800; color: var(--ink-charcoal); cursor: ${this.feedback ? 'default' : 'pointer'}; text-align: center;"
                >
                  ${escapeHtml(opt)}
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  private renderWordBankBody(ex: WordBankPocExercise): string {
    const selectedTiles = this.wordBankSelectedIds
      .map((id) => this.wordBankPool.find((t) => t.tileId === id))
      .filter((t): t is WordTileItem => Boolean(t));

    return `
      <div style="display: flex; flex-direction: column; gap: 16px;">
        <div style="background: var(--linen-card); border: 1.5px solid var(--linen-dark); border-radius: 16px; padding: 18px 20px; display: flex; align-items: center; justify-content: space-between; gap: 12px;">
          <div>
            <div style="font-size: 11.5px; font-weight: 800; color: #7C6A58; text-transform: uppercase; margin-bottom: 3px;">
              🇬🇧 Translate this sentence
            </div>
            <div style="font-size: 19px; font-weight: 800; color: var(--walnut);">
              “${escapeHtml(ex.promptEn)}”
            </div>
          </div>
          <button
            type="button"
            class="poc-speak-btn"
            data-phrase="${escapeHtml(ex.targetSentenceRo)}"
            title="Ascultă pronunția · Hear pronunciation"
            style="background: #FFFFFF; border: 1.5px solid var(--linen-dark); border-radius: 999px; padding: 10px 14px; font-size: 13px; font-weight: 700; color: var(--walnut); cursor: pointer; white-space: nowrap;"
          >
            🔊 Ascultă
          </button>
        </div>

        <div style="min-height: 68px; background: #FFFFFF; border: 2px dashed var(--walnut-light); border-radius: 16px; padding: 12px 16px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px;">
          ${
            selectedTiles.length === 0
              ? `<span style="font-size: 14px; color: #9A8B7A;">Atinge cuvintele de mai jos în ordinea corectă · Tap words below to build your sentence...</span>`
              : selectedTiles
                  .map(
                    (tile) => `
                <button
                  type="button"
                  class="poc-wb-remove"
                  data-tile-id="${escapeHtml(tile.tileId)}"
                  ${this.feedback ? 'disabled' : ''}
                  style="background: #F5EFE4; border: 2px solid var(--walnut); border-radius: 12px; padding: 10px 16px; font-family: var(--font-serif); font-size: 18px; font-weight: 800; color: var(--walnut); cursor: ${this.feedback ? 'default' : 'pointer'};"
                >
                  ${escapeHtml(tile.text)}
                </button>
              `
                  )
                  .join('')
          }
        </div>

        <div style="display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; padding: 4px 0;">
          ${this.wordBankPool
            .map((tile) => {
              const isUsed = this.wordBankSelectedIds.includes(tile.tileId);
              return `
                <button
                  type="button"
                  class="poc-wb-add"
                  data-tile-id="${escapeHtml(tile.tileId)}"
                  data-word="${escapeHtml(tile.text)}"
                  ${isUsed || this.feedback ? 'disabled' : ''}
                  style="background: ${isUsed ? 'var(--linen-pure)' : '#FFFFFF'}; border: 2px solid ${isUsed ? 'var(--linen-dark)' : 'var(--walnut-light)'}; border-radius: 12px; padding: 10px 16px; font-family: var(--font-serif); font-size: 18px; font-weight: 800; color: ${isUsed ? 'transparent' : 'var(--ink-charcoal)'}; cursor: ${isUsed || this.feedback ? 'default' : 'pointer'}; box-shadow: ${isUsed ? 'none' : '0 2px 0 rgba(62,42,30,0.12)'};"
                >
                  ${escapeHtml(tile.text)}
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  private renderSpotTheTrapBody(ex: SpotTheTrapPocExercise): string {
    return `
      <div style="display: flex; flex-direction: column; gap: 16px;">
        <div style="background: #FFF9EE; border: 1.5px solid #E5C384; border-radius: 16px; padding: 18px 20px; display: flex; flex-direction: column; gap: 5px;">
          <div style="font-size: 11.5px; font-weight: 800; color: #8A5A00; text-transform: uppercase;">
            🐑 Capcana gândită în engleză · Literal English trap:
          </div>
          <div style="font-family: var(--font-serif); font-size: 20px; font-weight: 800; color: #7A4B00;">
            „${escapeHtml(ex.flawedQuoteRo)}”
          </div>
          <div style="font-size: 13px; color: #7C6A58;">
            🇬🇧 ${escapeHtml(ex.flawedLiteralEn)}
          </div>
        </div>

        <div style="display: flex; flex-direction: column; gap: 10px;">
          ${ex.options
            .map((opt, idx) => {
              const isChosen = this.selectedOptionIdx === idx;
              const isCorrectOpt = idx === ex.correctIndex;
              let bg = '#FFFFFF';
              let border = 'var(--walnut-light)';
              if (this.feedback) {
                if (isCorrectOpt) {
                  bg = '#EBF7F0';
                  border = '#2E7D32';
                } else if (isChosen) {
                  bg = '#FFF7E6';
                  border = '#D9822B';
                }
              }
              return `
                <button
                  type="button"
                  class="poc-mc-option"
                  data-opt-idx="${idx}"
                  ${this.feedback ? 'disabled' : ''}
                  style="background: ${bg}; border: 2px solid ${border}; border-radius: 14px; padding: 14px 18px; font-family: var(--font-serif); font-size: 18px; font-weight: 800; color: var(--ink-charcoal); cursor: ${this.feedback ? 'default' : 'pointer'}; text-align: left;"
                >
                  ${escapeHtml(opt)}
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  private renderMatchPairsBody(ex: MatchPairsPocExercise): string {
    return `
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px;">
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <div style="font-size: 11.5px; font-weight: 800; color: #7C6A58; text-transform: uppercase; text-align: center;">
            🇬🇧 English
          </div>
          ${ex.pairs
            .map((p) => {
              const isMatched = this.matchedPairIds.has(p.id);
              const isSelected = this.selectedLeftPairId === p.id;
              const isFlash = this.mismatchedPairFlash?.leftId === p.id;
              const bg = isMatched
                ? '#EBF7F0'
                : isFlash
                  ? '#FFF7E6'
                  : isSelected
                    ? '#F5EFE4'
                    : '#FFFFFF';
              const border = isMatched
                ? '#2E7D32'
                : isFlash
                  ? '#D9822B'
                  : isSelected
                    ? 'var(--walnut)'
                    : 'var(--linen-dark)';
              return `
                <button
                  type="button"
                  class="poc-pair-left"
                  data-pair-id="${escapeHtml(p.id)}"
                  ${isMatched ? 'disabled' : ''}
                  style="background: ${bg}; border: 2px solid ${border}; border-radius: 14px; padding: 13px 14px; font-size: 15px; font-weight: 700; color: var(--ink-charcoal); opacity: ${isMatched ? '0.65' : '1'}; cursor: ${isMatched ? 'default' : 'pointer'}; text-align: center;"
                >
                  ${isMatched ? '✓ ' : ''}${escapeHtml(p.leftEn)}
                </button>
              `;
            })
            .join('')}
        </div>

        <div style="display: flex; flex-direction: column; gap: 10px;">
          <div style="font-size: 11.5px; font-weight: 800; color: #7C6A58; text-transform: uppercase; text-align: center;">
            🇷🇴 Română (cu voce 🔊)
          </div>
          ${this.pairRightOrder
            .map((p) => {
              const isMatched = this.matchedPairIds.has(p.id);
              const isFlash = this.mismatchedPairFlash?.rightId === p.id;
              const bg = isMatched
                ? '#EBF7F0'
                : isFlash
                  ? '#FFF7E6'
                  : '#FFFFFF';
              const border = isMatched
                ? '#2E7D32'
                : isFlash
                  ? '#D9822B'
                  : 'var(--walnut-light)';
              return `
                <button
                  type="button"
                  class="poc-pair-right"
                  data-pair-id="${escapeHtml(p.id)}"
                  data-ro="${escapeHtml(p.rightRo)}"
                  ${isMatched ? 'disabled' : ''}
                  style="background: ${bg}; border: 2px solid ${border}; border-radius: 14px; padding: 13px 14px; font-family: var(--font-serif); font-size: 16.5px; font-weight: 800; color: var(--walnut); opacity: ${isMatched ? '0.7' : '1'}; cursor: ${isMatched ? 'default' : 'pointer'}; text-align: center;"
                >
                  ${escapeHtml(p.rightRo)}
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  private renderBottomTray(ex: PocExercise): string {
    if (ex.type === 'concept_tip') {
      return `
        <div style="display: flex; justify-content: flex-end; padding-top: 4px;">
          <button
            type="button"
            id="btnPocNextStep"
            style="background: var(--walnut); color: #FFFFFF; border: none; border-radius: 999px; padding: 13px 26px; font-size: 15px; font-weight: 800; cursor: pointer;"
          >
            Am înțeles · Continuă ➔
          </button>
        </div>
      `;
    }

    if (!this.feedback) {
      if (ex.type === 'word_bank') {
        const canCheck = this.wordBankSelectedIds.length > 0;
        return `
          <div style="display: flex; justify-content: flex-end; padding-top: 4px;">
            <button
              type="button"
              id="btnPocCheckWordBank"
              ${canCheck ? '' : 'disabled'}
              style="background: ${canCheck ? 'var(--walnut)' : '#D6CCC0'}; color: #FFFFFF; border: none; border-radius: 999px; padding: 13px 28px; font-size: 15px; font-weight: 800; cursor: ${canCheck ? 'pointer' : 'default'};"
            >
              Verifică · Check
            </button>
          </div>
        `;
      }
      return '';
    }

    const trayBg = this.feedback.isCorrect ? '#EBF7F0' : '#FFF7E6';
    const trayBorder = this.feedback.isCorrect ? '#2E7D32' : '#D9822B';
    const titleColor = this.feedback.isCorrect ? '#1E6F3D' : '#8A4B00';

    return `
      <div style="background: ${trayBg}; border: 2px solid ${trayBorder}; border-radius: 16px; padding: 16px 20px; display: flex; flex-direction: column; gap: 12px;">
        <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
          <div style="display: flex; flex-direction: column; gap: 3px; flex: 1;">
            <div style="font-size: 16px; font-weight: 800; color: ${titleColor};">
              ${escapeHtml(this.feedback.headlineRo)}
            </div>
            <div style="font-size: 13.5px; color: #5C4E43; font-weight: 600;">
              🇬🇧 ${escapeHtml(this.feedback.headlineEn)}
            </div>
          </div>

          <div style="display: flex; gap: 6px;">
            <button
              type="button"
              class="poc-speak-btn"
              data-phrase="${escapeHtml(this.feedback.audioPhraseRo)}"
              style="background: #FFFFFF; border: 1.5px solid ${trayBorder}; border-radius: 999px; padding: 8px 14px; font-size: 12.5px; font-weight: 800; color: var(--walnut); cursor: pointer;"
            >
              🔊 Ascultă
            </button>
            <button
              type="button"
              class="poc-speak-slow-btn"
              data-phrase="${escapeHtml(this.feedback.audioPhraseRo)}"
              style="background: #FFFFFF; border: 1.5px solid var(--linen-dark); border-radius: 999px; padding: 8px 12px; font-size: 12.5px; font-weight: 700; color: var(--walnut); cursor: pointer;"
            >
              🐢 Rar
            </button>
          </div>
        </div>

        <div style="border-top: 1px solid rgba(62, 42, 30, 0.1); padding-top: 10px; display: flex; flex-direction: column; gap: 4px;">
          <div style="font-size: 14.5px; color: var(--ink-charcoal); line-height: 1.45;">
            ${escapeHtml(this.feedback.explanationRo)}
          </div>
          <div style="font-size: 13.5px; color: #5C4E43; line-height: 1.45;">
            🇬🇧 ${escapeHtml(this.feedback.explanationEn)}
          </div>
        </div>

        <div style="display: flex; justify-content: flex-end;">
          <button
            type="button"
            id="btnPocNextStep"
            style="background: var(--walnut); color: #FFFFFF; border: none; border-radius: 999px; padding: 12px 26px; font-size: 15px; font-weight: 800; cursor: pointer;"
          >
            Continuă ➔
          </button>
        </div>
      </div>
    `;
  }

  private renderCompleteCard(): void {
    const childName = escapeHtml(FamilyAuth.getActiveProfile().name || 'Copil');
    const presence = TutorProgressManager.getState().presence;
    const prog = PracticeBufferStore.getState();
    const accuracyPct = Math.round(
      (this.firstTryCorrectCount / Math.max(1, this.totalPrimarySteps)) * 100
    );

    const levelUpBanner =
      this.leveledUpCategories.length > 0
        ? `
      <div style="background: #EBF7F0; border: 1.5px solid #2E7D32; border-radius: 14px; padding: 12px 16px; font-size: 14px; font-weight: 700; color: #1E6F3D;">
        🌟 Nivel nou deblocat: ${this.leveledUpCategories
          .map(
            (item) =>
              `${escapeHtml(CATEGORY_LABELS[item.category].ro)} ➔ ${TIER_BADGES[item.newTier].icon} Nivelul ${item.newTier}`
          )
          .join(', ')}!
      </div>
    `
        : '';

    this.root.innerHTML = `
      <div class="tutore-agentic-stage" data-station="tutore_agentic" style="background: #FFFDF9; border: 2px solid #D4A017; border-radius: 22px; padding: 34px 32px; box-shadow: 0 12px 32px rgba(62, 42, 30, 0.08); text-align: center; display: flex; flex-direction: column; gap: 22px;">
        
        <div style="display: flex; flex-direction: column; gap: 6px;">
          <div style="font-size: 46px;">🏆🧵</div>
          <h2 style="font-family: var(--font-serif); font-size: 28px; color: var(--walnut); margin: 0;">
            Practică încheiată, ${childName}!
          </h2>
          <p style="font-size: 14.5px; color: #6C5B4F; margin: 0;">
            🇬🇧 Practice #${prog.completedPractices} complete! Every challenge is solved — including any tricky ones.
          </p>
        </div>

        ${levelUpBanner}

        <!-- 3 Clean Summary Metrics -->
        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px;">
          <div style="background: var(--linen-card); border: 1.5px solid var(--linen-dark); border-radius: 16px; padding: 14px 10px;">
            <div style="font-family: var(--font-serif); font-size: 26px; font-weight: 800; color: #B2720E;">
              +${Math.max(10, this.stitchesEarned)}
            </div>
            <div style="font-size: 12px; font-weight: 700; color: var(--walnut);">Cusături pe covor</div>
            <div style="font-size: 11px; color: #7C6A58;">Golden stitches</div>
          </div>

          <div style="background: var(--linen-card); border: 1.5px solid var(--linen-dark); border-radius: 16px; padding: 14px 10px;">
            <div style="font-family: var(--font-serif); font-size: 26px; font-weight: 800; color: #1E6F3D;">
              ${accuracyPct}%
            </div>
            <div style="font-size: 12px; font-weight: 700; color: var(--walnut);">Din prima încercare</div>
            <div style="font-size: 11px; color: #7C6A58;">First-try score</div>
          </div>

          <div style="background: var(--linen-card); border: 1.5px solid var(--linen-dark); border-radius: 16px; padding: 14px 10px;">
            <div style="font-family: var(--font-serif); font-size: 26px; font-weight: 800; color: #8A5A00;">
              🔥 ${presence.sessionsThisWeek}/${prog.weeklyTarget}
            </div>
            <div style="font-size: 12px; font-weight: 700; color: var(--walnut);">Ritmul săptămânii</div>
            <div style="font-size: 11px; color: #7C6A58;">Weekly practice goal</div>
          </div>
        </div>

        <!-- Parola de Cină (Bilingual + Audio!) -->
        <div style="background: #FFFFFF; border: 1.5px solid var(--linen-dark); border-radius: 16px; padding: 18px 20px; text-align: left; display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;">
          <div style="display: flex; flex-direction: column; gap: 4px;">
            <span style="font-size: 11.5px; font-weight: 800; color: #8A5A00; text-transform: uppercase;">
              🍽️ Parola de cină · Secret phrase for dinner
            </span>
            <span style="font-family: var(--font-serif); font-size: 20px; font-weight: 800; color: var(--walnut);">
              „${escapeHtml(this.activePack.parolaDeCinaRo)}”
            </span>
            <span style="font-size: 13.5px; color: #6C5B4F;">
              🇬🇧 "${escapeHtml(this.activePack.parolaDeCinaEn)}"
            </span>
          </div>
          <button
            type="button"
            class="poc-speak-btn"
            data-phrase="${escapeHtml(this.activePack.parolaDeCinaRo)}"
            style="background: #FFFDF4; border: 1.5px solid #D4A017; border-radius: 999px; padding: 10px 16px; font-size: 13px; font-weight: 800; color: var(--walnut); cursor: pointer;"
          >
            🔊 Ascultă
          </button>
        </div>

        <!-- End Actions -->
        <div style="display: flex; flex-wrap: wrap; gap: 12px; justify-content: center;">
          <button
            type="button"
            id="btnPocNextPractice"
            style="background: var(--walnut); color: #FFFFFF; border: none; border-radius: 999px; padding: 14px 26px; font-size: 15px; font-weight: 800; cursor: pointer;"
          >
            Încă o practică bonus (8 pași) ➔
          </button>
          <button
            type="button"
            id="btnPocDoneToMap"
            style="background: var(--linen-card); color: var(--walnut); border: 1.5px solid var(--walnut-light); border-radius: 999px; padding: 14px 24px; font-size: 15px; font-weight: 800; cursor: pointer;"
          >
            Gata pe azi · Harta satului 🗺️
          </button>
        </div>
      </div>
    `;

    this.bindAudioButtons();

    this.root.querySelector('#btnPocNextPractice')?.addEventListener('click', () => {
      this.lessonNumber += 1;
      this.refreshPreviewPack();
      this.startNextComposedSession();
    });

    this.root.querySelector('#btnPocDoneToMap')?.addEventListener('click', () => {
      sound.playWoodenTap();
      if (this.onExitToMap) {
        this.onExitToMap();
      } else {
        this.lessonNumber += 1;
        this.refreshPreviewPack();
        this.stage = 'intro';
        this.render();
      }
    });
  }

  // ============================================================================
  // Event Binding
  // ============================================================================

  private bindAudioButtons(): void {
    this.root.querySelectorAll('.poc-speak-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const phrase = (btn as HTMLElement).getAttribute('data-phrase');
        if (phrase) sound.speakRomanian(phrase);
      });
    });

    this.root.querySelectorAll('.poc-speak-slow-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const phrase = (btn as HTMLElement).getAttribute('data-phrase');
        if (phrase) sound.speakRomanianSlow(phrase);
      });
    });
  }

  private bindChallengeEvents(ex: PocExercise): void {
    this.bindAudioButtons();

    this.root.querySelector('#btnPocExitToIntro')?.addEventListener('click', () => {
      sound.playWoodenTap();
      this.refreshPreviewPack();
      this.stage = 'intro';
      this.render();
    });

    this.root.querySelector('#btnPocNextStep')?.addEventListener('click', () => {
      this.advanceStep();
    });

    this.root.querySelectorAll('.poc-mc-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.feedback) return;
        const idx = Number((btn as HTMLElement).getAttribute('data-opt-idx'));
        this.selectedOptionIdx = idx;
        if (ex.type === 'multiple_choice' || ex.type === 'spot_the_trap') {
          const isCorrect = idx === ex.correctIndex;
          const chosenText = ex.options[idx] || '';
          this.recordOutcome(ex, isCorrect, isCorrect ? undefined : chosenText);
        }
      });
    });

    this.root.querySelectorAll('.poc-wb-add').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.feedback) return;
        const tileId = (btn as HTMLElement).getAttribute('data-tile-id');
        const word = (btn as HTMLElement).getAttribute('data-word');
        if (!tileId || this.wordBankSelectedIds.includes(tileId)) return;
        this.wordBankSelectedIds.push(tileId);
        sound.playWoodenTap();
        if (word && sound.hasRecordedAudio(word)) {
          sound.speakRomanian(word);
        }
        this.render();
      });
    });

    this.root.querySelectorAll('.poc-wb-remove').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.feedback) return;
        const tileId = (btn as HTMLElement).getAttribute('data-tile-id');
        if (!tileId) return;
        this.wordBankSelectedIds = this.wordBankSelectedIds.filter((id) => id !== tileId);
        sound.playWoodenTap();
        this.render();
      });
    });

    this.root.querySelector('#btnPocCheckWordBank')?.addEventListener('click', () => {
      if (this.feedback || ex.type !== 'word_bank') return;
      const assembled = this.wordBankSelectedIds
        .map((id) => this.wordBankPool.find((t) => t.tileId === id)?.text || '')
        .filter(Boolean)
        .join(' ');
      const expected = ex.correctTokens.join(' ');
      const normAssembled = assembled.toLowerCase().replace(/[.,!?]/g, '').trim();
      const normExpected = expected.toLowerCase().replace(/[.,!?]/g, '').trim();
      const isCorrect = normAssembled === normExpected;
      this.recordOutcome(ex, isCorrect, isCorrect ? undefined : assembled);
    });

    this.root.querySelectorAll('.poc-pair-left').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.feedback) return;
        const pairId = (btn as HTMLElement).getAttribute('data-pair-id');
        if (!pairId || this.matchedPairIds.has(pairId)) return;
        this.selectedLeftPairId = pairId;
        this.mismatchedPairFlash = null;
        sound.playWoodenTap();
        this.render();
      });
    });

    this.root.querySelectorAll('.poc-pair-right').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.feedback || ex.type !== 'match_pairs') return;
        const rightPairId = (btn as HTMLElement).getAttribute('data-pair-id');
        const roPhrase = (btn as HTMLElement).getAttribute('data-ro') || '';
        if (!rightPairId || this.matchedPairIds.has(rightPairId)) return;

        if (!this.selectedLeftPairId) {
          if (roPhrase) sound.speakRomanian(roPhrase);
          return;
        }

        if (this.selectedLeftPairId === rightPairId) {
          this.matchedPairIds.add(rightPairId);
          this.selectedLeftPairId = null;
          this.mismatchedPairFlash = null;
          sound.playBrassBell();
          if (roPhrase) sound.speakRomanian(roPhrase);

          if (this.matchedPairIds.size >= ex.pairs.length) {
            this.feedback = {
              isCorrect: true,
              headlineRo: `✓ Toate cele ${ex.pairs.length} perechi sunt potrivite!`,
              headlineEn: `All ${ex.pairs.length} pairs matched!`,
              explanationRo: ex.explanationRo,
              explanationEn: ex.explanationEn,
              audioPhraseRo: roPhrase || ex.targetSentenceRo,
            };
            if (!this.isInReplayMode) {
              this.firstTryCorrectCount += 1;
              this.stitchesEarned += 4;
              this.recordCategoryProgress(ex, true);
              recordSrsAttempt(ex.id, ex.category, true);
              void MioritaDB.recordAttempt({
                itemId: ex.id,
                category: ex.category,
                correct: true,
              });
            }
          }
          this.render();
        } else {
          sound.playGentleNudge();
          const wrongLeft = this.selectedLeftPairId;
          this.selectedLeftPairId = null;
          this.mismatchedPairFlash = { leftId: wrongLeft, rightId: rightPairId };
          this.render();
          const t = setTimeout(() => {
            this.pendingTimers.delete(t);
            this.mismatchedPairFlash = null;
            this.render();
          }, 650);
          this.pendingTimers.add(t);
        }
      });
    });
  }
}
