// src/storage/srs.ts — Local-First 7-Box 1-Year Spaced Repetition Engine via @atelier/kids-learning-core
import {
  DEFAULT_LEITNER_7_INTERVALS,
  pickNovelContext,
  stepLeitnerBox,
} from '@atelier/kids-learning-core/pedagogy';
import { readScopedStorage, writeScopedStorage } from './profileScope';
import { MioritaDB } from './db';

export interface SrsCard {
  id: string;
  category: string;
  box: number;
  nextReviewDate: string;
  lapses: number;
  lastContextTheme?: string;
}

export const SRS_INTERVAL_DAYS = DEFAULT_LEITNER_7_INTERVALS;
export const SRS_THEMES = ['minecraft', 'fotbal', 'animale', 'mister_carpati', 'scoala', 'legende'] as const;
export type TutorThemeId = (typeof SRS_THEMES)[number];

const STORAGE_KEY = 'miorita_srs_cards';

export function getSrsCards(profileId?: string): Record<string, SrsCard> {
  try {
    return JSON.parse(readScopedStorage(STORAGE_KEY, profileId) || '{}');
  } catch {
    return {};
  }
}

export function saveSrsCards(cards: Record<string, SrsCard>, profileId?: string): void {
  writeScopedStorage(STORAGE_KEY, JSON.stringify(cards), profileId);
}

export interface SrsAttemptOptions {
  contextTheme?: string;
  now?: Date;
}

export function recordSrsAttempt(
  cardId: string,
  category: string,
  isCorrect: boolean,
  options?: SrsAttemptOptions
): SrsCard {
  const cards = getSrsCards();
  const today = options?.now ? new Date(options.now) : new Date();
  const todayStr = today.toISOString().split('T')[0] ?? '2026-01-01';

  const existing: SrsCard = cards[cardId] || {
    id: cardId,
    category,
    box: 1,
    nextReviewDate: todayStr,
    lapses: 0,
  };

  const stepped = stepLeitnerBox(
    {
      box: existing.box,
      lapses: existing.lapses,
      intervals: SRS_INTERVAL_DAYS,
      gentleLapseFloor: 2,
      gentleLapseStep: 2,
    },
    isCorrect,
    today
  );

  const card: SrsCard = {
    ...existing,
    box: stepped.box,
    lapses: stepped.lapses,
    nextReviewDate: stepped.nextReviewIsoDate,
    ...(options?.contextTheme ? { lastContextTheme: options.contextTheme } : {}),
  };

  cards[cardId] = card;
  writeScopedStorage(STORAGE_KEY, JSON.stringify(cards));
  MioritaDB.saveSrs({
    itemId: card.id,
    box: card.box,
    dueAt: card.nextReviewDate,
    lapses: card.lapses,
  }).catch(() => {});
  return card;
}

export function getDueCards(referenceDate?: string): SrsCard[] {
  const cards = getSrsCards();
  const today = referenceDate || (new Date().toISOString().split('T')[0] ?? '2026-01-01');
  return Object.values(cards)
    .filter((c) => c.nextReviewDate <= today)
    .sort((a, b) => a.box - b.box || b.lapses - a.lapses);
}

export function getDueCardsCount(referenceDate?: string): number {
  return getDueCards(referenceDate).length;
}

export function pickNovelThemeForCard(card: SrsCard, preferredTheme?: TutorThemeId): TutorThemeId {
  return pickNovelContext(SRS_THEMES, card.lastContextTheme, preferredTheme);
}
