// src/components/cefrAssessorView.ts — Dedicated CEFR Youth B1 Heritage Assessor View ("Nivelul meu · CEFR")
// Full-stage adaptive 14-step diagnostic across Comprehension, Morphosyntax Staircase,
// B1 Discourse/Tenses, and Active Spoken/Written Production.

import { folkIcon } from './folkIcons';
import { sound } from '../audio/synth';
import { VoiceRecognizer } from '../audio/voiceRecognizer';
import {
  CEFR_BAND_META,
  CEFR_BAND_NUMERIC,
  COMPREHENSION_POOL,
  CefrAssessorStore,
  DISCOURSE_TENSES_POOL,
  GRAMMAR_STAIRCASE_POOL,
  PRODUCTION_PROMPTS,
  SKILL_LABELS,
  evaluateProductionDeterministically,
  type CefrAssessmentResult,
  type CefrAssessmentStep,
  type CefrChoiceQuestion,
  type CefrProductionPrompt,
  type CefrSkillDimension,
  type ProductionRubricEvaluation,
} from '../content/cefrAssessorEngine';
import { CATEGORY_LABELS, type PocCategoryCode } from '../content/pocPracticeEngine';
import { FamilyAuth } from '../auth/familyAuth';
import { TutorProgressManager } from '../storage/tutorProgress';
import { escapeHtml } from '../utils/html';
import { shuffleArray } from '../utils/shuffle';

type AssessorStage = 'intro' | 'active' | 'evaluating' | 'report';

interface ShuffledChoiceView {
  question: CefrChoiceQuestion;
  displayOptions: Array<{ text: string; isCorrect: boolean }>;
}

export interface CefrAssessorCallbacks {
  onGoToPractice?: () => void;
  onStateUpdated?: () => void;
}

const TOTAL_ASSESSMENT_STEPS = 14;

export class CefrAssessorView {
  private root: HTMLElement;
  private onGoToPractice?: () => void;
  private onStateUpdated?: () => void;

  private stage: AssessorStage = 'intro';
  private stepNumber = 1; // 1..14
  private currentStep: CefrAssessmentStep | null = null;
  private currentShuffledChoice: ShuffledChoiceView | null = null;
  private selectedChoiceIdx: number | null = null;

  // Adaptive CAT tracking
  private usedItemIds = new Set<string>();
  private currentGrammarBandNum = 2; // Start CAT staircase at A2 (2)
  private currentCompBandNum = 2;    // Start Comprehension at A2 (2)
  private currentDiscBandNum = 2;    // Start Discourse/Tenses at A2 (2)

  private comprehensionScores: number[] = [];
  private grammarScores: number[] = [];
  private discourseScores: number[] = [];
  private missedCategories: PocCategoryCode[] = [];
  private productionInputs: Array<{
    prompt: CefrProductionPrompt;
    responseRo: string;
  }> = [];

  private currentProductionDraft = '';
  private voice = new VoiceRecognizer();
  private voiceStatusRo = '';
  private activeResult: CefrAssessmentResult | null = null;
  private calibratedConfirmed = false;

  constructor(root: HTMLElement, callbacks?: CefrAssessorCallbacks) {
    this.root = root;
    this.onGoToPractice = callbacks?.onGoToPractice;
    this.onStateUpdated = callbacks?.onStateUpdated;
    this.activeResult = CefrAssessorStore.getLatestResult();
    this.render();
  }

  public destroy(): void {
    this.voice.stopWalkieTalkie();
  }

  private startNewAssessment(): void {
    this.stage = 'active';
    this.stepNumber = 1;
    this.usedItemIds.clear();
    this.currentGrammarBandNum = 2;
    this.currentCompBandNum = 2;
    this.currentDiscBandNum = 2;
    this.comprehensionScores = [];
    this.grammarScores = [];
    this.discourseScores = [];
    this.missedCategories = [];
    this.productionInputs = [];
    this.currentProductionDraft = '';
    this.voiceStatusRo = '';
    this.calibratedConfirmed = false;

    this.loadStepForIndex(1);
    sound.playWoodenTap();
    this.render();
  }

  private pickAdaptivePoolQuestion(
    pool: CefrChoiceQuestion[],
    targetBandNum: number
  ): CefrChoiceQuestion {
    const unused = pool.filter((q) => !this.usedItemIds.has(q.id));
    const source = unused.length > 0 ? unused : pool;
    const sorted = shuffleArray([...source]).sort(
      (a, b) =>
        Math.abs(CEFR_BAND_NUMERIC[a.targetBand] - targetBandNum) -
        Math.abs(CEFR_BAND_NUMERIC[b.targetBand] - targetBandNum)
    );
    const picked = sorted[0] || pool[0];
    this.usedItemIds.add(picked.id);
    return picked;
  }

  private loadStepForIndex(stepNum: number): void {
    this.selectedChoiceIdx = null;
    this.currentShuffledChoice = null;
    this.currentProductionDraft = '';
    this.voiceStatusRo = '';

    // Steps 1–3: Comprehension (A2 -> B1 -> B1+)
    if (stepNum <= 3) {
      const q = this.pickAdaptivePoolQuestion(COMPREHENSION_POOL, this.currentCompBandNum);
      this.currentStep = q;
      this.currentShuffledChoice = {
        question: q,
        displayOptions: shuffleArray(
          q.options.map((text, idx) => ({
            text,
            isCorrect: idx === q.correctIndex,
          }))
        ),
      };
      return;
    }

    // Steps 4–8: CAT-Adaptive Grammar Staircase (5 items)
    if (stepNum <= 8) {
      const q = this.pickAdaptivePoolQuestion(GRAMMAR_STAIRCASE_POOL, this.currentGrammarBandNum);
      this.currentStep = q;
      this.currentShuffledChoice = {
        question: q,
        displayOptions: shuffleArray(
          q.options.map((text, idx) => ({
            text,
            isCorrect: idx === q.correctIndex,
          }))
        ),
      };
      return;
    }

    // Steps 9–12: Discourse Connectors, 3 Tenses & Natural Idioms (4 items)
    if (stepNum <= 12) {
      const q = this.pickAdaptivePoolQuestion(DISCOURSE_TENSES_POOL, this.currentDiscBandNum);
      this.currentStep = q;
      this.currentShuffledChoice = {
        question: q,
        displayOptions: shuffleArray(
          q.options.map((text, idx) => ({
            text,
            isCorrect: idx === q.correctIndex,
          }))
        ),
      };
      return;
    }

    // Steps 13–14: Active B1 Sentence Production (2 prompts)
    const prodIdx = stepNum === 13 ? 0 : 1;
    this.currentStep = PRODUCTION_PROMPTS[prodIdx];
  }

  private submitChoiceStep(): void {
    if (!this.currentShuffledChoice || this.selectedChoiceIdx === null) return;
    const { question, displayOptions } = this.currentShuffledChoice;
    const chosen = displayOptions[this.selectedChoiceIdx];
    const isCorrect = Boolean(chosen?.isCorrect);
    const itemBandNum = CEFR_BAND_NUMERIC[question.targetBand];

    // Scored value: full item band credit +0.35 if solved, or step-down credit if missed
    const earnedScore = isCorrect
      ? Math.min(5, itemBandNum + 0.35)
      : Math.max(1, itemBandNum - 1);

    if (question.dimension === 'comprehension') {
      this.comprehensionScores.push(earnedScore);
      this.currentCompBandNum = isCorrect
        ? Math.min(5, itemBandNum + 1)
        : Math.max(2, itemBandNum - 1);
    } else if (question.dimension === 'grammar') {
      this.grammarScores.push(earnedScore);
      this.currentGrammarBandNum = isCorrect
        ? Math.min(5, this.currentGrammarBandNum + 1)
        : Math.max(1, this.currentGrammarBandNum - 1);
      if (!isCorrect && question.category) {
        this.missedCategories.push(question.category);
      }
    } else {
      this.discourseScores.push(earnedScore);
      this.currentDiscBandNum = isCorrect
        ? Math.min(5, itemBandNum + 1)
        : Math.max(2, itemBandNum - 1);
      if (!isCorrect && question.category) {
        this.missedCategories.push(question.category);
      }
    }

    sound.playWoodenTap();
    this.advanceOrFinalize();
  }

  private submitProductionStep(textValue: string): void {
    if (!this.currentStep || this.currentStep.kind !== 'production') return;
    const clean = textValue.trim();
    if (clean.length < 2) return;

    this.productionInputs.push({
      prompt: this.currentStep,
      responseRo: clean,
    });

    sound.playWoodenTap();
    this.advanceOrFinalize();
  }

  private advanceOrFinalize(): void {
    if (this.stepNumber < TOTAL_ASSESSMENT_STEPS) {
      this.stepNumber += 1;
      this.loadStepForIndex(this.stepNumber);
      this.render();
      return;
    }

    void this.finalizeAssessment();
  }

  private async finalizeAssessment(): Promise<void> {
    this.stage = 'evaluating';
    this.render();

    const activeProfile = FamilyAuth.getActiveProfile();
    let evaluationsByPrompt = new Map<string, ProductionRubricEvaluation>();

    try {
      const res = await fetch('/api/tutor/assess-cefr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...FamilyAuth.getAuthHeaders(),
        },
        body: JSON.stringify({
          childName: activeProfile.name || 'Copil',
          submissions: this.productionInputs.map((item) => ({
            promptId: item.prompt.id,
            promptRo: item.prompt.instructionRo,
            responseRo: item.responseRo,
            expectedMarkers: item.prompt.expectedMarkers,
          })),
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          evaluations?: Array<{ promptId: string; evaluation: ProductionRubricEvaluation }>;
        };
        if (Array.isArray(data.evaluations)) {
          for (const ev of data.evaluations) {
            if (ev?.promptId && ev?.evaluation) {
              evaluationsByPrompt.set(ev.promptId, ev.evaluation);
            }
          }
        }
      }
    } catch {
      // Offline or unauthenticated -> deterministic linguistic rubric analyzer covers seamlessly
    }

    const productionResults = this.productionInputs.map((item) => ({
      promptId: item.prompt.id,
      responseRo: item.responseRo,
      evaluation:
        evaluationsByPrompt.get(item.prompt.id) ||
        evaluateProductionDeterministically(item.responseRo, item.prompt.expectedMarkers),
    }));

    const result = CefrAssessorStore.computeFinalResult({
      comprehensionScores: this.comprehensionScores,
      grammarScores: this.grammarScores,
      discourseScores: this.discourseScores,
      missedCategories: this.missedCategories,
      productionResults,
    });

    CefrAssessorStore.saveResult(result, activeProfile.id);
    this.activeResult = result;

    // Award golden stitches for completing the diagnostic check
    TutorProgressManager.recordCompletedSession({
      theme: 'cefr_assessment',
      focusCategory: result.missedCategories[0] || 'SUB',
      widgetsUsed: ['CefrHeritageAssessor'],
      goldenStitchesEarned: 15,
      correctCount: 12,
      attemptCount: 14,
      caughtErrors: [],
      wins: [`Nivel verificat: ${result.overallBand}`],
      parolaDeCina: `Nivelul meu verificat azi este ${result.overallBand}!`,
      completedCheckpointQuest: false,
    });

    sound.playBrassBell();
    if (this.onStateUpdated) this.onStateUpdated();
    this.stage = 'report';
    this.render();
  }

  // ============================================================================
  // Renderers
  // ============================================================================

  public render(): void {
    if (this.stage === 'intro') {
      this.renderIntro();
      return;
    }
    if (this.stage === 'evaluating') {
      this.renderEvaluating();
      return;
    }
    if (this.stage === 'report' && this.activeResult) {
      this.renderReport(this.activeResult);
      return;
    }
    this.renderActiveStep();
  }

  private renderIntro(): void {
    const childName = escapeHtml(FamilyAuth.getActiveProfile().name || 'Copil');
    const history = CefrAssessorStore.getHistory();
    const latest = history[0] || null;

    const latestBanner = latest
      ? `
      <div style="background: ${latest.b1Confirmed ? '#EBF7F0' : '#FFFDF4'}; border: 2px solid ${latest.b1Confirmed ? '#2E7D32' : '#D4A017'}; border-radius: 16px; padding: 18px 20px; display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;">
        <div style="display: flex; flex-direction: column; gap: 4px;">
          <span style="font-size: 11.5px; font-weight: 800; color: #7C6A58; text-transform: uppercase;">
            Ultima evaluare (${escapeHtml(latest.completedAt)}) · Last verified level
          </span>
          <div style="font-family: var(--font-serif); font-size: 22px; font-weight: 800; color: var(--walnut);">
            ${latest.b1Confirmed ? '✅ ' : '🎯 '}${escapeHtml(CEFR_BAND_META[latest.overallBand].badgeRo)}
          </div>
          <div style="font-size: 13px; color: #5C4E43;">
            🎧 ${latest.dimensionBands.comprehension} · 🧩 ${latest.dimensionBands.grammar} · ⏳ ${latest.dimensionBands.discourse_tenses} · ✍️ ${latest.dimensionBands.production}
          </div>
        </div>
        <button
          type="button"
          id="btnCefrViewLastReport"
          style="background: #FFFFFF; border: 1.5px solid var(--walnut); border-radius: 999px; padding: 10px 18px; font-size: 13px; font-weight: 800; color: var(--walnut); cursor: pointer;"
        >
          Vezi raportul detaliat ➔
        </button>
      </div>
    `
      : '';

    this.root.innerHTML = `
      <div style="max-width: 700px; margin: 12px auto; padding: 0 8px;">
        <div style="background: #FFFDF9; border: 2px solid var(--linen-dark); border-radius: 22px; padding: 32px 34px; box-shadow: 0 10px 30px rgba(62, 42, 30, 0.06); display: flex; flex-direction: column; gap: 22px;">
          
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; border-bottom: 1px solid var(--linen-dark); padding-bottom: 14px;">
            <span style="font-size: 12px; font-weight: 800; color: #7C6A58; text-transform: uppercase; letter-spacing: 0.05em;">
              🧭 Cadrul European Comun (CEFR Young Learners · A1+ ➔ B1+)
            </span>
            <span style="font-size: 12px; font-weight: 800; color: #2F5D8A; background: #EDF5FF; border: 1px solid #BFD7F5; border-radius: 999px; padding: 4px 12px;">
              Ținta de 1 An: Nivelul B1
            </span>
          </div>

          <div style="display: flex; flex-direction: column; gap: 6px;">
            <h2 style="font-family: var(--font-serif); font-size: 28px; color: var(--walnut); margin: 0;">
              Verificarea Nivelului de Română pentru ${childName}
            </h2>
            <p style="font-size: 15px; color: #5C4E43; margin: 0; line-height: 1.5;">
              Un test calm și adaptiv în 14 pași (~6 minute) care măsoară nivelul real pe Cadrul European (A1+ ➔ B1+) și confirmă cât de aproape suntem de B1 complet.
            </p>
            <p style="font-size: 13.5px; color: #7C6A58; margin: 0;">
              🇬🇧 Adaptive 14-step CEFR check (~6 min) designed for heritage kids who speak Romanian at home: measures Comprehension, Grammar Accuracy, Tenses/Connectors, and Active B1 Production.
            </p>
          </div>

          ${latestBanner}

          <!-- 4 Assessed Dimensions -->
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px;">
            ${(['comprehension', 'grammar', 'discourse_tenses', 'production'] as CefrSkillDimension[])
              .map((dim) => {
                const meta = SKILL_LABELS[dim];
                const counts =
                  dim === 'comprehension'
                    ? '3 povești scurte (cu audio)'
                    : dim === 'grammar'
                      ? '5 pași adaptivi (A1+ ➔ B1+)'
                      : dim === 'discourse_tenses'
                        ? '4 pași (trecut/viitor & conectori)'
                        : '2 răspunsuri deschise (voce 🎤 sau scris)';
                return `
                  <div style="background: var(--linen-card); border: 1px solid var(--linen-dark); border-radius: 14px; padding: 14px 16px; display: flex; flex-direction: column; gap: 4px;">
                    <div style="font-size: 14.5px; font-weight: 800; color: var(--walnut);">
                      ${meta.icon} ${escapeHtml(meta.ro)}
                    </div>
                    <div style="font-size: 12.5px; color: #6C5B4F;">
                      🇬🇧 ${escapeHtml(meta.en)}
                    </div>
                    <div style="font-size: 11.5px; font-weight: 700; color: #8A5A00; margin-top: 2px;">
                      ${counts}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>

          <div style="display: flex; flex-wrap: wrap; gap: 12px; padding-top: 4px;">
            <button
              type="button"
              id="btnStartCefrCheck"
              style="flex: 1 1 260px; background: var(--walnut); color: #FFFFFF; border: none; border-radius: 999px; padding: 15px 28px; font-size: 16px; font-weight: 800; cursor: pointer; box-shadow: 0 6px 16px rgba(62, 42, 30, 0.16);"
            >
              ${latest ? 'Începe o evaluare nouă (14 pași) ➔' : 'Începe verificarea nivelului (14 pași) ➔'}
            </button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btnStartCefrCheck')?.addEventListener('click', () => {
      this.startNewAssessment();
    });

    this.root.querySelector('#btnCefrViewLastReport')?.addEventListener('click', () => {
      if (latest) {
        sound.playWoodenTap();
        this.activeResult = latest;
        this.stage = 'report';
        this.render();
      }
    });
  }

  private renderEvaluating(): void {
    this.root.innerHTML = `
      <div style="max-width: 680px; margin: 12px auto; padding: 0 8px;">
        <div style="background: #FFFDF9; border: 2px solid var(--linen-dark); border-radius: 22px; padding: 48px 32px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 14px;">
          <div style="font-size: 44px;">🧭✨</div>
          <h3 style="font-family: var(--font-serif); font-size: 23px; color: var(--walnut); margin: 0;">
            Calculăm profilul CEFR (A1+ ➔ B1+)...
          </h3>
          <p style="font-size: 14px; color: #6C5B4F; margin: 0; max-width: 460px; line-height: 1.5;">
            🇬🇧 Evaluating all 4 dimensions — Comprehension, Adaptive Grammar, B1 Connectors/Tenses, and Active Sentence Production...
          </p>
        </div>
      </div>
    `;
  }

  private renderActiveStep(): void {
    const step = this.currentStep;
    if (!step) return;

    const skillMeta = SKILL_LABELS[step.dimension];
    const segmentsHtml = Array.from({ length: TOTAL_ASSESSMENT_STEPS })
      .map((_, idx) => {
        const num = idx + 1;
        const bg =
          num < this.stepNumber
            ? '#2E7D32'
            : num === this.stepNumber
              ? '#D4A017'
              : '#E6DDD0';
        return `<span style="flex: 1; height: 7px; border-radius: 999px; background: ${bg};"></span>`;
      })
      .join('');

    this.root.innerHTML = `
      <div style="max-width: 700px; margin: 12px auto; padding: 0 8px;">
        <div style="background: #FFFDF9; border: 2px solid var(--linen-dark); border-radius: 22px; padding: 26px 30px; box-shadow: 0 10px 30px rgba(62, 42, 30, 0.06); display: flex; flex-direction: column; gap: 20px;">
          
          <!-- Top Progress Row -->
          <div style="display: flex; align-items: center; gap: 12px;">
            <button
              type="button"
              id="btnCefrCancel"
              title="Înapoi · Cancel check"
              style="background: transparent; border: 1.5px solid var(--linen-dark); border-radius: 999px; padding: 8px 14px; font-size: 14px; font-weight: 800; color: #7C6A58; cursor: pointer;"
            >
              ✕
            </button>
            <div style="flex: 1; display: flex; gap: 4px;">
              ${segmentsHtml}
            </div>
            <span style="font-size: 12.5px; font-weight: 800; color: #6C5B4F; white-space: nowrap;">
              ${this.stepNumber} / ${TOTAL_ASSESSMENT_STEPS}
            </span>
          </div>

          <!-- Active Dimension Pill -->
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
            <span style="font-size: 12px; font-weight: 800; color: #7C6A58; text-transform: uppercase; letter-spacing: 0.04em;">
              ${skillMeta.icon} ${escapeHtml(skillMeta.ro)} <span style="font-weight: 600; text-transform: none;">· ${escapeHtml(skillMeta.en)}</span>
            </span>
            <span style="font-size: 11px; font-weight: 800; color: #2F5D8A; background: #EDF5FF; border-radius: 999px; padding: 2px 10px;">
              Țintă pas: ${escapeHtml(step.targetBand)}
            </span>
          </div>

          <!-- Bilingual Instruction -->
          <div style="display: flex; flex-direction: column; gap: 4px;">
            <h3 style="font-family: var(--font-serif); font-size: 20px; color: var(--ink-charcoal); margin: 0; line-height: 1.38;">
              ${escapeHtml(step.instructionRo)}
            </h3>
            <p style="font-size: 13.5px; color: #6C5B4F; margin: 0; line-height: 1.45;">
              🇬🇧 ${escapeHtml(step.instructionEn)}
            </p>
          </div>

          ${
            step.kind === 'choice'
              ? this.renderChoiceStepBody()
              : this.renderProductionStepBody(step)
          }
        </div>
      </div>
    `;

    this.bindStepEvents(step);
  }

  private renderChoiceStepBody(): string {
    if (!this.currentShuffledChoice) return '';
    const { question, displayOptions } = this.currentShuffledChoice;

    const storyBlock = question.storyRo
      ? `
      <div style="background: var(--linen-card); border: 1.5px solid var(--linen-dark); border-radius: 16px; padding: 18px 20px; display: flex; flex-direction: column; gap: 12px;">
        <div style="font-family: var(--font-serif); font-size: 18.5px; line-height: 1.6; color: var(--ink-charcoal);">
          „${escapeHtml(question.storyRo)}”
        </div>
        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          <button
            type="button"
            class="cefr-speak-btn"
            data-phrase="${escapeHtml(question.storyRo)}"
            style="background: #FFFDF4; border: 1.5px solid #D4A017; border-radius: 999px; padding: 8px 16px; font-size: 13px; font-weight: 800; color: var(--walnut); cursor: pointer; display: inline-flex; align-items: center; gap: 6px;"
          >
            ${folkIcon('speaker', 15)} Ascultă povestea
          </button>
          <button
            type="button"
            class="cefr-speak-slow-btn"
            data-phrase="${escapeHtml(question.storyRo)}"
            style="background: #FFFFFF; border: 1.5px solid var(--linen-dark); border-radius: 999px; padding: 8px 14px; font-size: 13px; font-weight: 700; color: var(--walnut); cursor: pointer;"
          >
            🐢 Rar
          </button>
        </div>
      </div>
    `
      : '';

    const canSubmit = this.selectedChoiceIdx !== null;

    return `
      <div style="display: flex; flex-direction: column; gap: 16px;">
        ${storyBlock}

        <div style="background: #FFFFFF; border: 1.5px solid var(--linen-dark); border-radius: 16px; padding: 18px 20px; font-family: var(--font-serif); font-size: 21px; font-weight: 800; color: var(--walnut);">
          ${escapeHtml(question.questionRo)}
        </div>

        <div style="display: flex; flex-direction: column; gap: 10px;">
          ${displayOptions
            .map((opt, idx) => {
              const isSelected = this.selectedChoiceIdx === idx;
              return `
                <button
                  type="button"
                  class="cefr-choice-opt"
                  data-idx="${idx}"
                  style="background: ${isSelected ? '#F5EFE4' : '#FFFFFF'}; border: 2px solid ${isSelected ? 'var(--walnut)' : 'var(--walnut-light)'}; border-radius: 14px; padding: 14px 18px; font-family: var(--font-serif); font-size: 17.5px; font-weight: 700; color: var(--ink-charcoal); text-align: left; cursor: pointer;"
                >
                  ${escapeHtml(opt.text)}
                </button>
              `;
            })
            .join('')}
        </div>

        <div style="display: flex; justify-content: flex-end; padding-top: 4px;">
          <button
            type="button"
            id="btnCefrConfirmChoice"
            ${canSubmit ? '' : 'disabled'}
            style="background: ${canSubmit ? 'var(--walnut)' : '#D6CCC0'}; color: #FFFFFF; border: none; border-radius: 999px; padding: 13px 28px; font-size: 15px; font-weight: 800; cursor: ${canSubmit ? 'pointer' : 'default'};"
          >
            Pasul următor ➔
          </button>
        </div>
      </div>
    `;
  }

  private renderProductionStepBody(prompt: CefrProductionPrompt): string {
    return `
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <div style="font-size: 13px; color: #7C6A58; background: var(--linen-card); border-radius: 12px; padding: 10px 14px;">
          💡 ${escapeHtml(prompt.starterHintEn)}
        </div>

        <textarea
          id="cefrProductionTextarea"
          rows="4"
          placeholder="Scrie sau dictează cu microfonul 1–2 propoziții în limba română..."
          style="width: 100%; border: 2px solid var(--walnut-light); border-radius: 16px; padding: 14px 16px; font-size: 16.5px; font-family: inherit; line-height: 1.5; background: #FFFFFF; color: var(--ink-charcoal); resize: vertical;"
        >${escapeHtml(this.currentProductionDraft)}</textarea>

        <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
            <button
              type="button"
              id="btnCefrVoiceDictate"
              style="background: #FFFDF4; border: 1.5px solid #D4A017; border-radius: 999px; padding: 10px 18px; font-size: 13.5px; font-weight: 800; color: var(--walnut); cursor: pointer; display: inline-flex; align-items: center; gap: 6px;"
            >
              🎤 Dictează în română
            </button>
            ${
              this.voiceStatusRo
                ? `<span style="font-size: 12.5px; color: #7C6A58; font-weight: 700;">${escapeHtml(this.voiceStatusRo)}</span>`
                : ''
            }
          </div>

          <button
            type="button"
            id="btnCefrSubmitProduction"
            style="background: var(--walnut); color: #FFFFFF; border: none; border-radius: 999px; padding: 13px 28px; font-size: 15px; font-weight: 800; cursor: pointer;"
          >
            ${this.stepNumber === TOTAL_ASSESSMENT_STEPS ? 'Vezi rezultatul CEFR ➔' : 'Pasul următor ➔'}
          </button>
        </div>
      </div>
    `;
  }

  private renderReport(result: CefrAssessmentResult): void {
    const childName = escapeHtml(FamilyAuth.getActiveProfile().name || 'Copil');
    const bandMeta = CEFR_BAND_META[result.overallBand];
    const history = CefrAssessorStore.getHistory();

    const dimensionRows = (
      ['comprehension', 'grammar', 'discourse_tenses', 'production'] as CefrSkillDimension[]
    )
      .map((dim) => {
        const label = SKILL_LABELS[dim];
        const band = result.dimensionBands[dim];
        const num = result.dimensionNumeric[dim];
        const pct = Math.max(18, Math.min(100, Math.round((num / 5) * 100)));
        const barColor = CEFR_BAND_NUMERIC[band] >= 4 ? '#2E7D32' : '#2F5D8A';
        return `
          <div style="background: #FFFFFF; border: 1.5px solid var(--linen-dark); border-radius: 14px; padding: 14px 16px; display: flex; flex-direction: column; gap: 8px;">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
              <div>
                <div style="font-size: 14.5px; font-weight: 800; color: var(--walnut);">
                  ${label.icon} ${escapeHtml(label.ro)}
                </div>
                <div style="font-size: 12px; color: #6C5B4F;">
                  🇬🇧 ${escapeHtml(label.en)}
                </div>
              </div>
              <span style="font-family: var(--font-serif); font-size: 18px; font-weight: 800; color: ${barColor}; background: var(--linen-card); border-radius: 999px; padding: 4px 14px;">
                ${escapeHtml(band)}
              </span>
            </div>
            <div style="height: 9px; background: #EAE1D3; border-radius: 999px; overflow: hidden;">
              <div style="width: ${pct}%; height: 100%; background: ${barColor}; border-radius: 999px;"></div>
            </div>
          </div>
        `;
      })
      .join('');

    const prodFeedbackHtml = result.productionEvaluations
      .map((item, idx) => {
        const ev = item.evaluation;
        return `
          <div style="background: #FFFFFF; border: 1px solid var(--linen-dark); border-radius: 14px; padding: 14px 16px; display: flex; flex-direction: column; gap: 6px; text-align: left;">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
              <span style="font-size: 12px; font-weight: 800; color: #7C6A58; text-transform: uppercase;">
                ✍️ Răspunsul ${idx + 1} · Evaluat la ${escapeHtml(ev.band)}
              </span>
              <span style="font-size: 11px; color: #8A7968;">
                ${ev.source === 'gemini' ? '✨ Rubrică CEFR Live' : '📏 Rubrică Lingvistică'}
              </span>
            </div>
            <div style="font-family: var(--font-serif); font-size: 15.5px; color: var(--walnut); background: var(--linen-pure); padding: 8px 12px; border-radius: 10px;">
              „${escapeHtml(item.responseRo)}”
            </div>
            <div style="font-size: 14px; color: var(--ink-charcoal); line-height: 1.45;">
              ${escapeHtml(ev.feedbackRo)}
            </div>
            <div style="font-size: 13px; color: #6C5B4F; line-height: 1.45;">
              🇬🇧 ${escapeHtml(ev.feedbackEn)}
            </div>
          </div>
        `;
      })
      .join('');

    const missedFocusHtml =
      result.missedCategories.length > 0
        ? `
      <div style="background: var(--linen-card); border-radius: 14px; padding: 14px 18px; text-align: left; display: flex; flex-direction: column; gap: 8px;">
        <div style="font-size: 13px; font-weight: 800; color: var(--walnut);">
          🎯 Următorii pași spre B1 solid · Priority areas to polish in Lecția de azi:
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 8px;">
          ${result.missedCategories
            .map(
              (cat) =>
                `<span style="background: #FFFFFF; border: 1px solid var(--linen-dark); border-radius: 999px; padding: 5px 12px; font-size: 12.5px; font-weight: 700; color: var(--walnut);">${escapeHtml(
                  CATEGORY_LABELS[cat].ro
                )} · ${escapeHtml(CATEGORY_LABELS[cat].en)}</span>`
            )
            .join('')}
        </div>
      </div>
    `
        : '';

    this.root.innerHTML = `
      <div style="max-width: 720px; margin: 12px auto; padding: 0 8px;">
        <div style="background: #FFFDF9; border: 2px solid ${result.b1Confirmed ? '#2E7D32' : '#D4A017'}; border-radius: 22px; padding: 32px 34px; box-shadow: 0 12px 32px rgba(62, 42, 30, 0.08); display: flex; flex-direction: column; gap: 22px;">
          
          <!-- Hero Verified Band -->
          <div style="text-align: center; display: flex; flex-direction: column; align-items: center; gap: 8px;">
            <span style="font-size: 12px; font-weight: 800; color: #7C6A58; text-transform: uppercase; letter-spacing: 0.05em;">
              Rezultat Verificare CEFR · ${escapeHtml(result.completedAt)}
            </span>
            <div style="display: inline-flex; align-items: center; gap: 10px; background: ${result.b1Confirmed ? '#EBF7F0' : '#FFF8E7'}; border: 2px solid ${bandMeta.color}; border-radius: 999px; padding: 8px 22px;">
              <span style="font-size: 24px;">${result.b1Confirmed ? '✅' : '🧭'}</span>
              <span style="font-family: var(--font-serif); font-size: 26px; font-weight: 800; color: var(--walnut);">
                Nivel general: ${escapeHtml(result.overallBand)}
              </span>
            </div>
            <div style="font-size: 16px; font-weight: 700; color: var(--walnut); margin-top: 2px;">
              ${
                result.b1Confirmed
                  ? `Nivelul B1 pe Cadrul European este CONFIRMAT pentru ${childName}!`
                  : `Profilul actual pentru ${childName}: ${escapeHtml(bandMeta.badgeRo)}`
              }
            </div>
            <p style="font-size: 14.5px; color: var(--ink-charcoal); margin: 0; max-width: 560px; line-height: 1.5;">
              ${escapeHtml(result.summaryRo)}
            </p>
            <p style="font-size: 13.5px; color: #6C5B4F; margin: 0; max-width: 560px; line-height: 1.45;">
              🇬🇧 ${escapeHtml(result.summaryEn)}
            </p>
          </div>

          <!-- 4-Dimension Spiky Profile Breakdown -->
          <div style="display: flex; flex-direction: column; gap: 10px;">
            <div style="font-size: 12px; font-weight: 800; color: #7C6A58; text-transform: uppercase; letter-spacing: 0.04em;">
              Profilul pe cele 4 competențe CEFR · 4-Skill Breakdown (A1+ ➔ B1+)
            </div>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 10px;">
              ${dimensionRows}
            </div>
          </div>

          ${missedFocusHtml}

          <!-- Active Production Rubric Details -->
          ${
            prodFeedbackHtml
              ? `
            <div style="display: flex; flex-direction: column; gap: 10px;">
              <div style="font-size: 12px; font-weight: 800; color: #7C6A58; text-transform: uppercase; letter-spacing: 0.04em;">
                Analiza Exprimării Active · Active Production Rubric
              </div>
              ${prodFeedbackHtml}
            </div>
          `
              : ''
          }

          ${
            history.length > 1
              ? `
            <div style="font-size: 12.5px; color: #6C5B4F; background: var(--linen-pure); border: 1px solid var(--linen-dark); border-radius: 12px; padding: 10px 14px;">
              📈 Istoric evaluări · Assessment history: ${history
                .slice(0, 5)
                .map((h) => `<strong>${escapeHtml(h.overallBand)}</strong> (${escapeHtml(h.completedAt)})`)
                .join(' ➔ ')}
            </div>
          `
              : ''
          }

          <!-- Calibration & Next Actions -->
          <div style="display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; padding-top: 4px;">
            <button
              type="button"
              id="btnCalibratePracticeToCefr"
              style="flex: 1 1 260px; background: ${this.calibratedConfirmed ? '#2E7D32' : 'var(--walnut)'}; color: #FFFFFF; border: none; border-radius: 999px; padding: 14px 24px; font-size: 15px; font-weight: 800; cursor: pointer;"
            >
              ${
                this.calibratedConfirmed
                  ? `✓ Calibrat la ${escapeHtml(result.overallBand)} · Mergi la Lecția de azi ➔`
                  : `⚡ Calibrează „Lecția de azi” la nivelul ${escapeHtml(result.overallBand)}`
              }
            </button>
            <button
              type="button"
              id="btnRetakeCefrCheck"
              style="background: var(--linen-card); color: var(--walnut); border: 1.5px solid var(--walnut-light); border-radius: 999px; padding: 14px 22px; font-size: 14px; font-weight: 800; cursor: pointer;"
            >
              🔄 Evaluează din nou
            </button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btnCalibratePracticeToCefr')?.addEventListener('click', () => {
      if (!this.calibratedConfirmed) {
        CefrAssessorStore.calibratePracticeToAssessment(result);
        this.calibratedConfirmed = true;
        sound.playBrassBell();
        this.render();
        return;
      }
      sound.playWoodenTap();
      if (this.onGoToPractice) this.onGoToPractice();
    });

    this.root.querySelector('#btnRetakeCefrCheck')?.addEventListener('click', () => {
      this.startNewAssessment();
    });
  }

  private bindStepEvents(step: CefrAssessmentStep): void {
    this.root.querySelector('#btnCefrCancel')?.addEventListener('click', () => {
      sound.playWoodenTap();
      this.voice.stopWalkieTalkie();
      this.stage = 'intro';
      this.render();
    });

    this.root.querySelectorAll('.cefr-speak-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const phrase = (btn as HTMLElement).getAttribute('data-phrase');
        if (phrase) sound.speakRomanian(phrase);
      });
    });

    this.root.querySelectorAll('.cefr-speak-slow-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const phrase = (btn as HTMLElement).getAttribute('data-phrase');
        if (phrase) sound.speakRomanianSlow(phrase);
      });
    });

    if (step.kind === 'choice') {
      this.root.querySelectorAll('.cefr-choice-opt').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.selectedChoiceIdx = Number((btn as HTMLElement).getAttribute('data-idx'));
          sound.playWoodenTap();
          this.render();
        });
      });

      this.root.querySelector('#btnCefrConfirmChoice')?.addEventListener('click', () => {
        this.submitChoiceStep();
      });
      return;
    }

    const textarea = this.root.querySelector<HTMLTextAreaElement>('#cefrProductionTextarea');
    textarea?.addEventListener('input', () => {
      this.currentProductionDraft = textarea.value;
    });

    this.root.querySelector('#btnCefrVoiceDictate')?.addEventListener('click', () => {
      sound.playWoodenTap();
      this.voiceStatusRo = '🎙️ Ascult... vorbește în română!';
      this.render();
      this.voice.startWalkieTalkie([], {
        onResult: (res) => {
          const transcript = (res.matchedHypothesis || '').trim();
          if (transcript) {
            this.currentProductionDraft = this.currentProductionDraft
              ? `${this.currentProductionDraft.trim()} ${transcript}`
              : transcript;
            this.voiceStatusRo = '✓ Text adăugat din voce!';
          } else {
            this.voiceStatusRo = 'Nu am prins clar — mai încearcă sau scrie direct.';
          }
          this.render();
        },
        onMountainWindNeeded: () => {
          this.voiceStatusRo = 'Microfon indisponibil — scrie direct în căsuță.';
          this.render();
        },
      });
    });

    this.root.querySelector('#btnCefrSubmitProduction')?.addEventListener('click', () => {
      const val = textarea ? textarea.value : this.currentProductionDraft;
      if (val.trim().length < 2) {
        this.voiceStatusRo = 'Scrie sau dictează cel puțin câteva cuvinte înainte de a continua!';
        this.render();
        return;
      }
      this.submitProductionStep(val);
    });
  }
}
