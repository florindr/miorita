// src/pedagogy.ts — Shared Learning-Science Pedagogy Primitives
// Covers Spaced Repetition (SM-2 & 7-Box Gentle-Lapse Leitner), Adaptive Difficulty & Option Scaffolding,
// Non-Punitive 48h Grace Streaks, and ADHD Daily Practice Guard.

export const DAY_IN_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_SM2_INTERVALS = [1, 3, 7, 14, 30] as const;
export const DEFAULT_LEITNER_7_INTERVALS = [1, 3, 7, 14, 30, 60, 120] as const;

export interface Sm2StateInput {
  repetitions: number;
  intervalIndex: number;
  easeFactor: number;
  intervals?: readonly number[];
  minEase?: number;
  maxEase?: number;
}

export interface Sm2StepOutput {
  repetitions: number;
  intervalIndex: number;
  intervalDays: number;
  easeFactor: number;
  nextReviewDate: number;
}

export function stepSm2Interval(
  current: Sm2StateInput | null,
  isCorrect: boolean,
  nowMs: number = Date.now(),
  defaultEase: number = 2.5
): Sm2StepOutput {
  const intervals = current?.intervals ?? DEFAULT_SM2_INTERVALS;
  const minEase = current?.minEase ?? 1.3;
  const maxEase = current?.maxEase ?? 3.0;
  const currentEase = current ? current.easeFactor : defaultEase;
  const currentReps = current ? current.repetitions : 0;
  const currentIndex = current ? current.intervalIndex : 0;

  if (isCorrect) {
    const nextReps = currentReps + 1;
    const nextIndex = Math.min(currentIndex + 1, intervals.length - 1);
    const intervalDays = intervals[nextIndex] ?? intervals[intervals.length - 1] ?? 30;
    const nextEase = Math.round(Math.min(maxEase, currentEase + 0.1) * 100) / 100;
    return {
      repetitions: nextReps,
      intervalIndex: nextIndex,
      intervalDays,
      easeFactor: nextEase,
      nextReviewDate: nowMs + intervalDays * DAY_IN_MS,
    };
  }

  const nextEase = Math.round(Math.max(minEase, currentEase - 0.2) * 100) / 100;
  const intervalDays = intervals[0] ?? 1;
  return {
    repetitions: 0,
    intervalIndex: 0,
    intervalDays,
    easeFactor: nextEase,
    nextReviewDate: nowMs + intervalDays * DAY_IN_MS,
  };
}

export interface LeitnerBoxInput {
  box: number;
  lapses: number;
  intervals?: readonly number[];
  gentleLapseFloor?: number; // e.g. 2 for gentle lapse recovery once consolidated (box >= 3)
  gentleLapseStep?: number; // e.g. 2 boxes back instead of crashing to Box 1
}

export interface LeitnerBoxStepOutput {
  box: number;
  lapses: number;
  intervalDays: number;
  nextReviewIsoDate: string;
}

export function stepLeitnerBox(
  input: LeitnerBoxInput,
  isCorrect: boolean,
  referenceDate: Date = new Date()
): LeitnerBoxStepOutput {
  const intervals = input.intervals ?? DEFAULT_LEITNER_7_INTERVALS;
  const maxBox = intervals.length;
  const gentleFloor = input.gentleLapseFloor ?? 2;
  const gentleStep = input.gentleLapseStep ?? 2;

  let nextBox = Math.max(1, Math.min(maxBox, input.box || 1));
  let nextLapses = input.lapses || 0;

  if (isCorrect) {
    nextBox = Math.min(maxBox, nextBox + 1);
  } else {
    nextBox = nextBox >= 3 ? Math.max(gentleFloor, nextBox - gentleStep) : 1;
    nextLapses += 1;
  }

  const intervalDays = intervals[nextBox - 1] ?? 1;
  const nextDate = new Date(referenceDate);
  nextDate.setDate(nextDate.getDate() + intervalDays);
  const nextReviewIsoDate = nextDate.toISOString().split('T')[0] ?? '2026-01-01';

  return {
    box: nextBox,
    lapses: nextLapses,
    intervalDays,
    nextReviewIsoDate,
  };
}

export function pickNovelContext<T extends string>(
  contexts: readonly T[],
  lastContext?: string,
  preferredContext?: T
): T {
  if (preferredContext && preferredContext !== lastContext) {
    return preferredContext;
  }
  const available = contexts.filter((ctx) => ctx !== lastContext);
  return available[0] ?? contexts[0]!;
}

export function calculateMasteryEma(
  previousEma: number | null,
  isCorrect: boolean,
  alpha: number = 0.3
): number {
  const currentVal = isCorrect ? 1.0 : 0.0;
  if (previousEma === null) return currentVal;
  const updated = alpha * currentVal + (1 - alpha) * previousEma;
  return Math.round(updated * 1000) / 1000;
}

export interface AdaptiveStepInput {
  currentTier: number;
  minTier?: number;
  maxTier?: number;
  consecutiveCorrect: number;
  consecutiveErrors: number;
  promoteAfterCorrect?: number;
  easeDownAfterErrors?: number;
}

export interface AdaptiveStepOutput {
  nextTier: number;
  consecutiveCorrect: number;
  consecutiveErrors: number;
  promoted: boolean;
  easedDown: boolean;
  recommendScaffold: boolean;
}

export function stepAdaptiveDifficulty(
  state: AdaptiveStepInput,
  isCorrect: boolean
): AdaptiveStepOutput {
  const minTier = state.minTier ?? 1;
  const maxTier = state.maxTier ?? 3;
  const promoteThreshold = state.promoteAfterCorrect ?? 3;
  const easeThreshold = state.easeDownAfterErrors ?? 2;

  if (isCorrect) {
    const nextCorrect = state.consecutiveCorrect + 1;
    if (nextCorrect >= promoteThreshold && state.currentTier < maxTier) {
      return {
        nextTier: state.currentTier + 1,
        consecutiveCorrect: 0,
        consecutiveErrors: 0,
        promoted: true,
        easedDown: false,
        recommendScaffold: false,
      };
    }
    return {
      nextTier: state.currentTier,
      consecutiveCorrect: nextCorrect,
      consecutiveErrors: 0,
      promoted: false,
      easedDown: false,
      recommendScaffold: false,
    };
  }

  const nextErrors = state.consecutiveErrors + 1;
  if (nextErrors >= easeThreshold) {
    const canDemote = state.currentTier > minTier;
    return {
      nextTier: canDemote ? state.currentTier - 1 : state.currentTier,
      consecutiveCorrect: 0,
      consecutiveErrors: 0,
      promoted: false,
      easedDown: canDemote,
      recommendScaffold: true,
    };
  }

  return {
    nextTier: state.currentTier,
    consecutiveCorrect: 0,
    consecutiveErrors: nextErrors,
    promoted: false,
    easedDown: false,
    recommendScaffold: false,
  };
}

export function scaffoldChoices<T>(
  options: readonly T[],
  correctOption: T,
  keepTotal: number = 2
): T[] {
  const safeTotal = Math.max(2, keepTotal);
  if (options.length <= safeTotal) return [...options];
  const distractors = options.filter((opt) => opt !== correctOption);
  const keepDistractors = new Set(distractors.slice(0, safeTotal - 1));
  return options.filter((opt) => opt === correctOption || keepDistractors.has(opt));
}

export function formatLocalIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function computeCalendarDayDiff(fromDateStr: string, toDateStr: string): number {
  const parts1 = fromDateStr.split('-').map(Number);
  const parts2 = toDateStr.split('-').map(Number);
  const date1 = new Date(parts1[0] ?? 2026, (parts1[1] ?? 1) - 1, parts1[2] ?? 1);
  const date2 = new Date(parts2[0] ?? 2026, (parts2[1] ?? 1) - 1, parts2[2] ?? 1);
  return Math.round((date2.getTime() - date1.getTime()) / DAY_IN_MS);
}

export interface NonPunitiveStreakState {
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string;
  lastActiveTimestamp: number;
  isFrozen: boolean;
  frozenSinceDate?: string;
  totalDaysPracticed: number;
  unlockedMilestones: number[];
}

export function checkNonPunitiveStreakStatus(
  data: NonPunitiveStreakState,
  currentDate: Date = new Date()
): {
  currentStreak: number;
  longestStreak: number;
  isFrozen: boolean;
  practicedToday: boolean;
  daysInactive: number;
} {
  if (!data.lastActiveDate) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      isFrozen: false,
      practicedToday: false,
      daysInactive: 0,
    };
  }

  const todayStr = formatLocalIsoDate(currentDate);
  const dayDiff = computeCalendarDayDiff(data.lastActiveDate, todayStr);

  if (dayDiff === 0) {
    return {
      currentStreak: data.currentStreak,
      longestStreak: data.longestStreak,
      isFrozen: false,
      practicedToday: true,
      daysInactive: 0,
    };
  }
  if (dayDiff === 1) {
    return {
      currentStreak: data.currentStreak,
      longestStreak: data.longestStreak,
      isFrozen: false,
      practicedToday: false,
      daysInactive: 1,
    };
  }
  if (dayDiff === 2) {
    return {
      currentStreak: data.currentStreak,
      longestStreak: data.longestStreak,
      isFrozen: true,
      practicedToday: false,
      daysInactive: 2,
    };
  }
  return {
    currentStreak: 0,
    longestStreak: data.longestStreak,
    isFrozen: false,
    practicedToday: false,
    daysInactive: dayDiff,
  };
}

export function recordNonPunitiveStreakActivity(
  current: NonPunitiveStreakState,
  currentDate: Date = new Date(),
  milestones: readonly number[] = [5, 10, 15, 20]
): {
  nextState: NonPunitiveStreakState;
  isNewDay: boolean;
  resumedFromFreeze: boolean;
  milestoneHit: number | null;
} {
  const data: NonPunitiveStreakState = {
    ...current,
    unlockedMilestones: [...current.unlockedMilestones],
  };
  const todayStr = formatLocalIsoDate(currentDate);
  const timestamp = currentDate.getTime();

  if (!data.lastActiveDate) {
    data.currentStreak = 1;
    data.longestStreak = Math.max(1, data.longestStreak);
    data.lastActiveDate = todayStr;
    data.lastActiveTimestamp = timestamp;
    data.isFrozen = false;
    data.totalDaysPracticed = 1;
    return {
      nextState: data,
      isNewDay: true,
      resumedFromFreeze: false,
      milestoneHit: null,
    };
  }

  const dayDiff = computeCalendarDayDiff(data.lastActiveDate, todayStr);
  if (dayDiff === 0) {
    return {
      nextState: data,
      isNewDay: false,
      resumedFromFreeze: false,
      milestoneHit: null,
    };
  }

  let resumedFromFreeze = false;
  if (dayDiff === 1) {
    data.currentStreak += 1;
  } else if (dayDiff === 2) {
    data.currentStreak += 1;
    resumedFromFreeze = true;
  } else {
    data.currentStreak = 1;
  }

  data.isFrozen = false;
  data.frozenSinceDate = undefined;
  data.lastActiveDate = todayStr;
  data.lastActiveTimestamp = timestamp;
  data.totalDaysPracticed += 1;
  data.longestStreak = Math.max(data.longestStreak, data.currentStreak);

  let milestoneHit: number | null = null;
  if (
    milestones.includes(data.currentStreak) &&
    !data.unlockedMilestones.includes(data.currentStreak)
  ) {
    data.unlockedMilestones.push(data.currentStreak);
    milestoneHit = data.currentStreak;
  }

  return {
    nextState: data,
    isNewDay: true,
    resumedFromFreeze,
    milestoneHit,
  };
}

export function evaluateDailyPractice(
  existingSecondsToday: number,
  addedSeconds: number,
  limitMinutes: number
): {
  cumulativeSeconds: number;
  cumulativeMinutes: number;
  limitMinutes: number;
  isLimitExceeded: boolean;
} {
  const safeAdded = Math.max(0, Math.round(addedSeconds));
  const cumulativeSeconds = Math.max(0, existingSecondsToday) + safeAdded;
  const cumulativeMinutes = Math.floor(cumulativeSeconds / 60);
  return {
    cumulativeSeconds,
    cumulativeMinutes,
    limitMinutes,
    isLimitExceeded: cumulativeMinutes >= limitMinutes,
  };
}
