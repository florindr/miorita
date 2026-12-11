// src/storage/adaptiveEngine.ts — Multi-Domain Dynamic Difficulty Adjustment (DDA) Engine
// Delegated to @atelier/kids-learning-core/pedagogy
import { stepAdaptiveDifficulty } from '@atelier/kids-learning-core/pedagogy';

export type WordDifficulty = 1 | 2 | 3;

export interface TierMeta {
  level: WordDifficulty;
  label: string;
  badge: string;
  color: string;
  desc: string;
}

export const TIER_METAS: Record<WordDifficulty, TierMeta> = {
  1: {
    level: 1,
    label: 'Ucenic',
    badge: '🌱 Ucenic',
    color: 'var(--gen-neutru)',
    desc: 'Cuvinte clare cu terminații obișnuite (ex: casă, tren, băiat)',
  },
  2: {
    level: 2,
    label: 'Călător',
    badge: '🌿 Călător',
    color: 'var(--gen-masculin)',
    desc: 'Alternanțe de sunete și cuvinte în -e (ex: câine, carte, ou)',
  },
  3: {
    level: 3,
    label: 'Meșter Mare',
    badge: '⭐ Meșter Mare',
    color: 'var(--gold-bell)',
    desc: 'Capcane avansate și neutre înșelătoare (ex: perete, nume, ochi)',
  },
};

export interface DomainMastery {
  profileId: string;
  domain: string;
  currentLevel: WordDifficulty;
  streak: number;
  highestStreak: number;
  totalCorrect: number;
  totalAttempts: number;
  recentHistory: boolean[];
  lastUpdated: number;
}

export interface AdaptiveAttemptResult {
  promoted: boolean;
  demoted: boolean;
  currentLevel: WordDifficulty;
  streak: number;
  masteryPercentage: number;
}

class AdaptiveStorage {
  private static mem = new Map<string, string>();

  static getItem(key: string): string | null {
    if (typeof localStorage !== 'undefined') {
      try {
        return localStorage.getItem(key);
      } catch {
        return this.mem.get(key) || null;
      }
    }
    return this.mem.get(key) || null;
  }

  static setItem(key: string, value: string): void {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(key, value);
        return;
      } catch {
        // fallback
      }
    }
    this.mem.set(key, value);
  }

  static removeItem(key: string): void {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(key);
        return;
      } catch {
        // fallback
      }
    }
    this.mem.delete(key);
  }
}

export class AdaptiveEngine {
  private static getKey(profileId: string, domain: string): string {
    return `miorita_adaptive_${profileId || 'default'}_${domain}`;
  }

  static getMastery(profileId: string, domain: string): DomainMastery {
    const key = this.getKey(profileId, domain);
    try {
      const saved = AdaptiveStorage.getItem(key);
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return {
      profileId: profileId || 'default',
      domain,
      currentLevel: 1,
      streak: 0,
      highestStreak: 0,
      totalCorrect: 0,
      totalAttempts: 0,
      recentHistory: [],
      lastUpdated: Date.now(),
    };
  }

  private static saveMastery(record: DomainMastery): void {
    try {
      AdaptiveStorage.setItem(this.getKey(record.profileId, record.domain), JSON.stringify(record));
    } catch {
      // storage quota safe
    }
  }

  static recordAttempt(
    profileId: string,
    domain: string,
    isCorrect: boolean
  ): AdaptiveAttemptResult {
    const record = this.getMastery(profileId, domain);
    const trailingErrors = record.recentHistory.length > 0 && record.recentHistory[record.recentHistory.length - 1] === false ? 1 : 0;

    record.totalAttempts++;
    if (isCorrect) record.totalCorrect++;
    record.lastUpdated = Date.now();
    record.recentHistory.push(isCorrect);
    if (record.recentHistory.length > 10) record.recentHistory.shift();

    const rawStreak = isCorrect ? record.streak + 1 : 0;
    if (rawStreak > record.highestStreak) record.highestStreak = rawStreak;

    const stepped = stepAdaptiveDifficulty(
      {
        currentTier: record.currentLevel,
        minTier: 1,
        maxTier: 3,
        consecutiveCorrect: record.streak,
        consecutiveErrors: trailingErrors,
        promoteAfterCorrect: 3,
        easeDownAfterErrors: 2,
      },
      isCorrect
    );

    record.currentLevel = stepped.nextTier as WordDifficulty;
    record.streak = stepped.consecutiveCorrect;
    this.saveMastery(record);

    const masteryPercentage =
      record.totalAttempts > 0 ? Math.round((record.totalCorrect / record.totalAttempts) * 100) : 0;

    return {
      promoted: stepped.promoted,
      demoted: stepped.easedDown,
      currentLevel: record.currentLevel,
      streak: record.streak,
      masteryPercentage,
    };
  }

  static setLevel(profileId: string, domain: string, level: WordDifficulty): void {
    const record = this.getMastery(profileId, domain);
    record.currentLevel = level;
    record.streak = 0;
    this.saveMastery(record);
  }

  static reset(profileId: string, domain: string): void {
    try {
      AdaptiveStorage.removeItem(this.getKey(profileId, domain));
    } catch {
      // fallback
    }
  }
}
