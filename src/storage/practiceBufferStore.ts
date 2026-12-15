// src/storage/practiceBufferStore.ts — Profile-Scoped 4-Tier Mastery, Anti-Repeat History & Pre-Fetched Agent Pack Buffer

import { readScopedStorage, writeScopedStorage } from './profileScope';
import { FamilyAuth } from '../auth/familyAuth';
import {
  normalizeSentenceComparison,
  type PocCategoryCode,
  type PocDifficultyTier,
  type PocExercise,
  type PocPracticePack,
} from '../content/pocPracticeEngine';

const STORAGE_KEY = 'miorita_v4_practice_state';
const MAX_SEEN_HASHES = 600;
const MAX_BUFFERED_PACKS = 2;
const memoryFallback = new Map<string, string>();

export const ALL_CATEGORIES: PocCategoryCode[] = [
  'GEN',
  'ART',
  'AGR',
  'ORD',
  'CAS',
  'POS',
  'SUB',
  'NUM',
  'CLI',
  'CLQ',
];

export const TIER_BADGES: Record<
  PocDifficultyTier,
  { labelRo: string; labelEn: string; icon: string; color: string }
> = {
  1: { labelRo: 'Nivelul 1 · Ucenic', labelEn: 'Level 1 · Foundation', icon: '🌱', color: '#2E7D32' },
  2: { labelRo: 'Nivelul 2 · Călător', labelEn: 'Level 2 · Growing', icon: '🌿', color: '#2F5D8A' },
  3: { labelRo: 'Nivelul 3 · Meșter', labelEn: 'Level 3 · Advanced Mix', icon: '⭐', color: '#B2720E' },
  4: { labelRo: 'Nivelul 4 · Mare Meșter', labelEn: 'Level 4 · Fluent Mastery', icon: '👑', color: '#8C4A27' },
};

export interface CategoryMasteryEntry {
  category: PocCategoryCode;
  tier: PocDifficultyTier;
  recentOutcomes: boolean[];
  totalAttempts: number;
  totalCorrect: number;
}

export interface PracticeProgressionState {
  version: 4;
  completedPractices: number;
  weeklyTarget: number;
  categoryMastery: Record<PocCategoryCode, CategoryMasteryEntry>;
  seenHashes: string[];
  prefetchedPacks: PocPracticePack[];
}

function createInitialPracticeState(): PracticeProgressionState {
  const categoryMastery = {} as Record<PocCategoryCode, CategoryMasteryEntry>;
  for (const cat of ALL_CATEGORIES) {
    categoryMastery[cat] = {
      category: cat,
      tier: 1,
      recentOutcomes: [],
      totalAttempts: 0,
      totalCorrect: 0,
    };
  }
  return {
    version: 4,
    completedPractices: 0,
    weeklyTarget: 3,
    categoryMastery,
    seenHashes: [],
    prefetchedPacks: [],
  };
}

export function computeExerciseHash(ex: Pick<PocExercise, 'id' | 'targetSentenceRo'>): string {
  const norm = normalizeSentenceComparison(ex.targetSentenceRo);
  return norm ? `s:${norm}` : `id:${ex.id}`;
}

export class PracticeBufferStore {
  private static isPrefetching = false;

  static getState(profileId?: string): PracticeProgressionState {
    const memKey = `${STORAGE_KEY}:${profileId || 'default'}`;
    try {
      const raw = readScopedStorage(STORAGE_KEY, profileId) ?? memoryFallback.get(memKey) ?? null;
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PracticeProgressionState>;
        if (parsed && parsed.categoryMastery) {
          const base = createInitialPracticeState();
          for (const cat of ALL_CATEGORIES) {
            if (parsed.categoryMastery[cat]) {
              base.categoryMastery[cat] = {
                ...base.categoryMastery[cat],
                ...parsed.categoryMastery[cat],
              };
            }
          }
          base.completedPractices = Math.max(0, Number(parsed.completedPractices) || 0);
          base.weeklyTarget = Math.max(2, Number(parsed.weeklyTarget) || 3);
          base.seenHashes = Array.isArray(parsed.seenHashes)
            ? parsed.seenHashes.slice(0, MAX_SEEN_HASHES)
            : [];
          base.prefetchedPacks = Array.isArray(parsed.prefetchedPacks)
            ? parsed.prefetchedPacks.slice(0, MAX_BUFFERED_PACKS)
            : [];
          return base;
        }
      }
    } catch {
      // Fallback
    }
    const fresh = createInitialPracticeState();
    this.saveState(fresh, profileId);
    return fresh;
  }

  static saveState(state: PracticeProgressionState, profileId?: string): void {
    const memKey = `${STORAGE_KEY}:${profileId || 'default'}`;
    const serialized = JSON.stringify(state);
    memoryFallback.set(memKey, serialized);
    try {
      writeScopedStorage(STORAGE_KEY, serialized, profileId);
    } catch {
      // Ignore quota errors
    }
  }

  static getOverallTier(profileId?: string): PocDifficultyTier {
    const state = this.getState(profileId);
    const unitFloor = Math.min(4, Math.floor(state.completedPractices / 30) + 1) as PocDifficultyTier;
    const avg =
      ALL_CATEGORIES.reduce((sum, c) => sum + state.categoryMastery[c].tier, 0) /
      ALL_CATEGORIES.length;
    return Math.max(unitFloor, Math.min(4, Math.round(avg))) as PocDifficultyTier;
  }

  static recordExerciseOutcome(
    ex: PocExercise,
    isFirstTryCorrect: boolean,
    profileId?: string
  ): CategoryMasteryEntry {
    const state = this.getState(profileId);
    const entry = state.categoryMastery[ex.category] || {
      category: ex.category,
      tier: 1 as PocDifficultyTier,
      recentOutcomes: [],
      totalAttempts: 0,
      totalCorrect: 0,
    };

    entry.totalAttempts += 1;
    if (isFirstTryCorrect) entry.totalCorrect += 1;
    entry.recentOutcomes = [...entry.recentOutcomes, isFirstTryCorrect].slice(-5);

    // Adaptive 4-Tier Promotion: >=4/5 first-try accuracy promotes tier up to 4
    if (entry.recentOutcomes.length >= 5) {
      const wins = entry.recentOutcomes.filter(Boolean).length;
      if (wins >= 4 && entry.tier < 4) {
        entry.tier = (entry.tier + 1) as PocDifficultyTier;
        entry.recentOutcomes = [];
      } else if (wins <= 1 && entry.tier > 1) {
        entry.tier = (entry.tier - 1) as PocDifficultyTier;
        entry.recentOutcomes = [];
      }
    }

    state.categoryMastery[ex.category] = entry;
    this.markExercisesSeen([ex], state);
    this.saveState(state, profileId);
    return entry;
  }

  static markExercisesSeen(exercises: PocExercise[], existingState?: PracticeProgressionState, profileId?: string): void {
    const state = existingState || this.getState(profileId);
    const additions: string[] = [];
    for (const ex of exercises) {
      additions.push(`id:${ex.id}`);
      const h = computeExerciseHash(ex);
      if (!additions.includes(h)) additions.push(h);
    }
    const merged = [...additions, ...state.seenHashes];
    state.seenHashes = Array.from(new Set(merged)).slice(0, MAX_SEEN_HASHES);
    if (!existingState) {
      this.saveState(state, profileId);
    }
  }

  static recordPracticeCompleted(profileId?: string): number {
    const state = this.getState(profileId);
    state.completedPractices += 1;
    this.saveState(state, profileId);
    return state.completedPractices;
  }

  static popPrefetchedPack(targetTier?: PocDifficultyTier, profileId?: string): PocPracticePack | null {
    const state = this.getState(profileId);
    if (state.prefetchedPacks.length === 0) return null;

    let idx = 0;
    if (targetTier) {
      const exactIdx = state.prefetchedPacks.findIndex((p) => p.tier === targetTier);
      if (exactIdx >= 0) idx = exactIdx;
    }

    const [picked] = state.prefetchedPacks.splice(idx, 1);
    this.saveState(state, profileId);
    return picked || null;
  }

  static pushPrefetchedPack(pack: PocPracticePack, profileId?: string): void {
    const state = this.getState(profileId);
    state.prefetchedPacks = [...state.prefetchedPacks, pack].slice(-MAX_BUFFERED_PACKS);
    this.saveState(state, profileId);
  }

  static canCallLiveAgentEndpoint(): boolean {
    const headers = FamilyAuth.getAuthHeaders();
    if (headers['Authorization']) return true;
    const g = globalThis as { location?: { hostname?: string } };
    if (g.location?.hostname) {
      const host = g.location.hostname;
      return host === 'localhost' || host === '127.0.0.1';
    }
    return false;
  }

  /**
   * Silently pre-fetches a fresh 8-exercise mixed pack in the background so the next
   * practice starts in 0ms with brand-new personalized content.
   */
  static async prefetchNextPackInBackground(overrideTier?: PocDifficultyTier): Promise<boolean> {
    if (this.isPrefetching || typeof fetch === 'undefined') return false;
    if (!this.canCallLiveAgentEndpoint()) return false;

    const activeProfile = FamilyAuth.getActiveProfile();
    const state = this.getState(activeProfile.id);
    if (state.prefetchedPacks.length >= MAX_BUFFERED_PACKS) return true;

    this.isPrefetching = true;
    try {
      const tier = overrideTier || this.getOverallTier(activeProfile.id);
      let caietMistakes: string[] = [];
      try {
        const rawCaiet = JSON.parse(readScopedStorage('miorita_caiet_entries', activeProfile.id) || '[]');
        if (Array.isArray(rawCaiet)) {
          caietMistakes = rawCaiet
            .slice(0, 4)
            .map((e: { said?: string; correct?: string }) => `${e.said || ''} -> ${e.correct || ''}`);
        }
      } catch {}
      const avoidSentences = state.seenHashes
        .filter((h) => h.startsWith('s:'))
        .slice(0, 20)
        .map((h) => h.slice(2));

      const res = await fetch('/api/tutor/generate-pack', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...FamilyAuth.getAuthHeaders(),
        },
        body: JSON.stringify({
          childName: activeProfile.name || 'Copil',
          tier,
          practiceNumber: state.completedPractices + 2,
          recentMistakes: caietMistakes,
          avoidSentences,
        }),
      });

      if (res.ok) {
        const pack = (await res.json()) as PocPracticePack;
        if (pack && Array.isArray(pack.exercises) && pack.exercises.length >= 6) {
          this.pushPrefetchedPack(pack, activeProfile.id);
          return true;
        }
      }
    } catch {
      // Silent background failure — unified 400+ bank always covers offline/unauth seamlessly
    } finally {
      this.isPrefetching = false;
    }
    return false;
  }
}
