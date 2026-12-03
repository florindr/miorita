// src/storage/db.ts — Local-First IndexedDB Engine with Profile-Scoped Delta Sync
import type { DomainDelta, MioritaDomain } from './syncTypes';
import {
  getActiveProfileId,
  readScopedStorage,
  writeScopedStorage,
} from './profileScope';

const DB_NAME = 'miorita_local_db';
const DB_VERSION = 2;

export const ALL_SYNC_DOMAINS: MioritaDomain[] = [
  'attempts',
  'srs',
  'caiet',
  'rug',
  'settings',
  'tutor_progress',
  'grammar_proficiency',
];

function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class MioritaDB {
  private static dbPromise: Promise<IDBDatabase> | null = null;

  static openDB(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB not supported in this environment'));
        return;
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
        const db = (event.target as IDBOpenDBRequest).result;
        const tx = (event.target as IDBOpenDBRequest).transaction;

        if (!db.objectStoreNames.contains('attempts')) {
          const attemptsStore = db.createObjectStore('attempts', { keyPath: 'id', autoIncrement: true });
          attemptsStore.createIndex('category', 'category', { unique: false });
          attemptsStore.createIndex('ts', 'ts', { unique: false });
          attemptsStore.createIndex('by-profile', 'profileId', { unique: false });
        } else if (tx) {
          const attemptsStore = tx.objectStore('attempts');
          if (!attemptsStore.indexNames.contains('by-profile')) {
            attemptsStore.createIndex('by-profile', 'profileId', { unique: false });
          }
        }

        if (!db.objectStoreNames.contains('srs')) {
          const srsStore = db.createObjectStore('srs', { keyPath: 'itemId' });
          srsStore.createIndex('dueAt', 'dueAt', { unique: false });
        }

        if (!db.objectStoreNames.contains('srs_scoped')) {
          const srsScoped = db.createObjectStore('srs_scoped', { keyPath: 'id' });
          srsScoped.createIndex('by-profile', 'profileId', { unique: false });
          srsScoped.createIndex('dueAt', 'dueAt', { unique: false });
        }

        if (!db.objectStoreNames.contains('caiet')) {
          const caietStore = db.createObjectStore('caiet', { keyPath: 'id', autoIncrement: true });
          caietStore.createIndex('category', 'category', { unique: false });
          caietStore.createIndex('ts', 'ts', { unique: false });
          caietStore.createIndex('by-profile', 'profileId', { unique: false });
        } else if (tx) {
          const caietStore = tx.objectStore('caiet');
          if (!caietStore.indexNames.contains('by-profile')) {
            caietStore.createIndex('by-profile', 'profileId', { unique: false });
          }
        }

        for (const singleton of ['rug', 'settings', 'tutor_progress', 'grammar_proficiency']) {
          if (!db.objectStoreNames.contains(singleton)) {
            db.createObjectStore(singleton, { keyPath: 'key' });
          }
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        this.dbPromise = null;
        reject(request.error);
      };
    });

    return this.dbPromise;
  }

  private static resolveProfile(profileId?: string): string {
    return profileId || getActiveProfileId();
  }

  /** Record a learning attempt */
  static async recordAttempt(
    data: {
      itemId: string;
      category: string;
      correct: boolean;
      retries?: number;
      ms?: number;
    },
    profileId?: string
  ): Promise<void> {
    const pid = this.resolveProfile(profileId);
    const record = {
      ...data,
      profileId: pid,
      retries: data.retries ?? 0,
      ms: data.ms ?? 0,
      ts: Date.now(),
      clientUpdatedAt: Date.now(),
    };
    try {
      const db = await this.openDB();
      const tx = db.transaction('attempts', 'readwrite');
      tx.objectStore('attempts').add(record);
    } catch {
      // Fallback in environments without IDB
    }
    const existing = safeParseJson<any[]>(readScopedStorage('miorita_attempts_fallback', pid), []);
    existing.push(record);
    writeScopedStorage('miorita_attempts_fallback', JSON.stringify(existing.slice(-500)), pid);
    this.bumpVersion('attempts', pid);
  }

  /** Save or update SRS Leitner item */
  static async saveSrs(
    item: {
      itemId: string;
      box: number;
      dueAt: string;
      lapses: number;
    },
    profileId?: string
  ): Promise<void> {
    const pid = this.resolveProfile(profileId);
    const record = {
      ...item,
      id: `${pid}::${item.itemId}`,
      profileId: pid,
      clientUpdatedAt: Date.now(),
    };
    try {
      const db = await this.openDB();
      if (db.objectStoreNames.contains('srs_scoped')) {
        const tx = db.transaction('srs_scoped', 'readwrite');
        tx.objectStore('srs_scoped').put(record);
      }
    } catch {
      // Scoped localStorage is updated by SRSEngine or below
      const cards = safeParseJson<Record<string, any>>(readScopedStorage('miorita_srs_cards', pid), {});
      if (!cards[item.itemId]) {
        cards[item.itemId] = { ...item, nextReviewDate: item.dueAt };
        writeScopedStorage('miorita_srs_cards', JSON.stringify(cards), pid);
      }
    }
    this.bumpVersion('srs', pid);
  }

  /** Log parent or agentic tutor error observation to Caietul lui Tata */
  static async addCaietEntry(
    entry: {
      said: string;
      correct: string;
      category: string;
      source: 'home' | 'gem' | 'tutor';
      itemId?: string;
    },
    profileId?: string
  ): Promise<void> {
    const pid = this.resolveProfile(profileId);
    const record = {
      ...entry,
      profileId: pid,
      ts: Date.now(),
      clientUpdatedAt: Date.now(),
    };
    try {
      const db = await this.openDB();
      const tx = db.transaction('caiet', 'readwrite');
      tx.objectStore('caiet').add(record);
    } catch {
      // Fallback when IDB unavailable
      const list = safeParseJson<any[]>(readScopedStorage('miorita_caiet_entries', pid), []);
      const today = new Date().toISOString().split('T')[0];
      const alreadyPresent = list.some(
        (e) =>
          e.said === entry.said &&
          e.correct === entry.correct &&
          (e.date === today || Math.abs((e.ts || 0) - record.ts) < 5000)
      );
      if (!alreadyPresent) {
        list.push(record);
        writeScopedStorage('miorita_caiet_entries', JSON.stringify(list), pid);
      }
    }
    this.bumpVersion('caiet', pid);
  }

  /** Save child's Woven Rug progress */
  static async saveRug(
    rug: {
      stitchCount: number;
      unlockedMotifs: string[];
      rows: number;
    },
    profileId?: string
  ): Promise<void> {
    const pid = this.resolveProfile(profileId);
    const record = { key: pid, ...rug, clientUpdatedAt: Date.now() };
    try {
      const db = await this.openDB();
      const tx = db.transaction('rug', 'readwrite');
      tx.objectStore('rug').put(record);
    } catch {}
    writeScopedStorage('miorita_rug_state', JSON.stringify(rug), pid);
    writeScopedStorage('miorita_stitches', String(rug.stitchCount), pid);
    writeScopedStorage('miorita_unlocked_motifs', JSON.stringify(rug.unlockedMotifs), pid);
    this.bumpVersion('rug', pid);
  }

  /** Save profile settings */
  static async saveSettings(settings: Record<string, any>, profileId?: string): Promise<void> {
    const pid = this.resolveProfile(profileId);
    try {
      const db = await this.openDB();
      const tx = db.transaction('settings', 'readwrite');
      tx.objectStore('settings').put({ key: pid, ...settings, clientUpdatedAt: Date.now() });
    } catch {}
    writeScopedStorage('miorita_settings', JSON.stringify(settings), pid);
    this.bumpVersion('settings', pid);
  }

  /** Save 1-Year Agentic Tutor Progress state */
  static async saveTutorProgress(progress: Record<string, any>, profileId?: string): Promise<void> {
    const pid = this.resolveProfile(profileId);
    try {
      const db = await this.openDB();
      if (db.objectStoreNames.contains('tutor_progress')) {
        const tx = db.transaction('tutor_progress', 'readwrite');
        tx.objectStore('tutor_progress').put({ key: pid, ...progress, clientUpdatedAt: Date.now() });
      }
    } catch {}
    writeScopedStorage('miorita_tutor_progress', JSON.stringify(progress), pid);
    this.bumpVersion('tutor_progress', pid);
  }

  /** Save Grammar Proficiency database state */
  static async saveGrammarProficiency(state: Record<string, any>, profileId?: string): Promise<void> {
    const pid = this.resolveProfile(profileId);
    try {
      const db = await this.openDB();
      if (db.objectStoreNames.contains('grammar_proficiency')) {
        const tx = db.transaction('grammar_proficiency', 'readwrite');
        tx.objectStore('grammar_proficiency').put({ key: pid, ...state, clientUpdatedAt: Date.now() });
      }
    } catch {}
    writeScopedStorage('miorita_ai_grammar_lessons_v2', JSON.stringify(state), pid);
    this.bumpVersion('grammar_proficiency', pid);
  }

  /** Get profile-scoped domain version for delta tracking */
  static getDomainVersion(domain: MioritaDomain, profileId?: string): number {
    const pid = this.resolveProfile(profileId);
    const versions = safeParseJson<Record<string, number>>(readScopedStorage('miorita_domain_versions', pid), {});
    return versions[domain] || 0;
  }

  /** Explicitly set profile-scoped domain version */
  static setDomainVersion(domain: MioritaDomain, version: number, profileId?: string): void {
    const pid = this.resolveProfile(profileId);
    const versions = safeParseJson<Record<string, number>>(readScopedStorage('miorita_domain_versions', pid), {});
    versions[domain] = version;
    writeScopedStorage('miorita_domain_versions', JSON.stringify(versions), pid);
  }

  /** Bump domain version upon mutation */
  private static bumpVersion(domain: MioritaDomain, profileId?: string): void {
    const pid = this.resolveProfile(profileId);
    const current = this.getDomainVersion(domain, pid);
    this.setDomainVersion(domain, current + 1, pid);
  }

  /** Read real profile-scoped payload for a sync domain */
  static async readDomainPayload(domain: MioritaDomain, profileId?: string): Promise<Record<string, any>> {
    const pid = this.resolveProfile(profileId);
    switch (domain) {
      case 'attempts': {
        const items = safeParseJson<any[]>(readScopedStorage('miorita_attempts_fallback', pid), []);
        return { items };
      }
      case 'srs': {
        const cards = safeParseJson<Record<string, any>>(readScopedStorage('miorita_srs_cards', pid), {});
        return { cards };
      }
      case 'caiet': {
        const entries = safeParseJson<any[]>(readScopedStorage('miorita_caiet_entries', pid), []);
        return { entries };
      }
      case 'rug': {
        const saved = safeParseJson<Record<string, any> | null>(readScopedStorage('miorita_rug_state', pid), null);
        const stitchCount =
          typeof saved?.stitchCount === 'number'
            ? saved.stitchCount
            : parseInt(readScopedStorage('miorita_stitches', pid) || '0', 10) || 0;
        const unlockedMotifs = Array.isArray(saved?.unlockedMotifs)
          ? saved.unlockedMotifs
          : safeParseJson<string[]>(readScopedStorage('miorita_unlocked_motifs', pid), []);
        const rows = typeof saved?.rows === 'number' ? saved.rows : Math.floor(stitchCount / 20);
        return { stitchCount, unlockedMotifs, rows };
      }
      case 'settings': {
        return safeParseJson<Record<string, any>>(readScopedStorage('miorita_settings', pid), {});
      }
      case 'tutor_progress': {
        const progress = safeParseJson<Record<string, any>>(readScopedStorage('miorita_tutor_progress', pid), {});
        return { progress };
      }
      case 'grammar_proficiency': {
        const state = safeParseJson<Record<string, any>>(readScopedStorage('miorita_ai_grammar_lessons_v2', pid), {});
        return { state };
      }
    }
  }

  /** Collect real profile-scoped deltas ready to push to Cloudflare D1 */
  static async collectDeltas(profileId?: string): Promise<DomainDelta[]> {
    const pid = this.resolveProfile(profileId);
    const deltas: DomainDelta[] = [];

    for (const domain of ALL_SYNC_DOMAINS) {
      const version = this.getDomainVersion(domain, pid);
      if (version > 0) {
        const payload = await this.readDomainPayload(domain, pid);
        deltas.push({
          domain,
          version,
          payload,
          clientUpdatedAt: Date.now(),
        });
      }
    }

    return deltas;
  }

  /** Merge an incoming remote delta into local profile-scoped storage & IndexedDB */
  static async applyRemoteDelta(delta: DomainDelta, profileId?: string): Promise<boolean> {
    const pid = this.resolveProfile(profileId);
    const localVersion = this.getDomainVersion(delta.domain, pid);
    if (delta.version < localVersion) {
      return false;
    }

    const payload = delta.payload || {};
    switch (delta.domain) {
      case 'attempts': {
        const incoming = Array.isArray(payload.items) ? payload.items : [];
        writeScopedStorage('miorita_attempts_fallback', JSON.stringify(incoming.slice(-500)), pid);
        break;
      }
      case 'srs': {
        const incomingCards =
          payload.cards && typeof payload.cards === 'object' ? payload.cards : {};
        const localCards = safeParseJson<Record<string, any>>(readScopedStorage('miorita_srs_cards', pid), {});
        const merged = { ...localCards, ...incomingCards };
        writeScopedStorage('miorita_srs_cards', JSON.stringify(merged), pid);
        break;
      }
      case 'caiet': {
        const incoming = Array.isArray(payload.entries) ? payload.entries : [];
        writeScopedStorage('miorita_caiet_entries', JSON.stringify(incoming), pid);
        break;
      }
      case 'rug': {
        const stitchCount = typeof payload.stitchCount === 'number' ? payload.stitchCount : 0;
        const unlockedMotifs = Array.isArray(payload.unlockedMotifs) ? payload.unlockedMotifs : [];
        const rows = typeof payload.rows === 'number' ? payload.rows : Math.floor(stitchCount / 20);
        writeScopedStorage('miorita_rug_state', JSON.stringify({ stitchCount, unlockedMotifs, rows }), pid);
        writeScopedStorage('miorita_stitches', String(stitchCount), pid);
        writeScopedStorage('miorita_unlocked_motifs', JSON.stringify(unlockedMotifs), pid);
        break;
      }
      case 'settings': {
        writeScopedStorage('miorita_settings', JSON.stringify(payload), pid);
        break;
      }
      case 'tutor_progress': {
        const progress = payload.progress && typeof payload.progress === 'object' ? payload.progress : payload;
        writeScopedStorage('miorita_tutor_progress', JSON.stringify(progress), pid);
        break;
      }
      case 'grammar_proficiency': {
        const state = payload.state && typeof payload.state === 'object' ? payload.state : payload;
        writeScopedStorage('miorita_ai_grammar_lessons_v2', JSON.stringify(state), pid);
        break;
      }
    }

    this.setDomainVersion(delta.domain, delta.version, pid);
    return true;
  }
}
