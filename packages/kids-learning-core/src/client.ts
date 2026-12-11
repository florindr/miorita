// src/client.ts — Shared Browser Security, Multi-Child Profile Isolation & Pull-Before-Push Sync

import { stepAdaptiveDifficulty, type AdaptiveStepInput, type AdaptiveStepOutput } from './pedagogy';
export { stepAdaptiveDifficulty, type AdaptiveStepInput, type AdaptiveStepOutput };

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(input: unknown): string {
  return String(input ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

export function escapeAttr(input: unknown): string {
  return escapeHtml(input).replace(/`/g, '&#96;');
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ProfileScopeOptions {
  appPrefix?: string; // e.g. 'clawey_' or 'miorita_'
  keyStrategy?: 'prefix' | 'suffix'; // 'prefix' -> clawey_p_<id>_..., 'suffix' -> <baseKey>__<id>
  defaultProfileId?: string;
  rootUnprefixedProfileIds?: string[]; // profiles whose writes/reads stay at baseKey in 'prefix' mode (e.g. ['tudor'])
  legacyRootProfileIds?: string[]; // profiles falling back to baseKey on read when scoped key missing (e.g. ['tudor', 'prof_tudor'])
  globalUnscopedKeys?: string[];
}

export class ProfileScope {
  private activeProfileId: string;
  private readonly appPrefix: string;
  private readonly keyStrategy: 'prefix' | 'suffix';
  private readonly rootDirectIds: Set<string>;
  private readonly legacyRootIds: Set<string>;
  private readonly globalKeys: Set<string>;

  constructor(options: ProfileScopeOptions) {
    this.appPrefix = options.appPrefix ?? '';
    this.keyStrategy = options.keyStrategy ?? 'prefix';
    this.activeProfileId = options.defaultProfileId || 'prof_tudor';
    this.rootDirectIds = new Set(options.rootUnprefixedProfileIds || []);
    this.legacyRootIds = new Set(options.legacyRootProfileIds || ['tudor', 'prof_tudor']);
    this.globalKeys = new Set(options.globalUnscopedKeys || []);
  }

  getProfileId(): string {
    return this.activeProfileId;
  }

  setProfileId(profileId: string): void {
    const clean = profileId.trim();
    if (clean) this.activeProfileId = clean;
  }

  resolveKey(baseKey: string, explicitProfileId?: string): string {
    const pid = (explicitProfileId || this.activeProfileId).trim() || this.activeProfileId;
    if (this.globalKeys.has(baseKey)) {
      return baseKey;
    }

    if (this.keyStrategy === 'suffix') {
      const suffix = `__${pid}`;
      return baseKey.endsWith(suffix) ? baseKey : `${baseKey}${suffix}`;
    }

    if (this.appPrefix && !baseKey.startsWith(this.appPrefix)) {
      return baseKey;
    }
    if (pid === 'tester') {
      return baseKey.startsWith('tester_') ? baseKey : `tester_${baseKey}`;
    }
    if (this.rootDirectIds.has(pid)) {
      return baseKey;
    }
    const childPrefix = `${this.appPrefix}p_${pid}_`;
    if (baseKey.startsWith(childPrefix)) {
      return baseKey;
    }
    return `${childPrefix}${baseKey.slice(this.appPrefix.length)}`;
  }

  readItem(storage: StorageLike, baseKey: string, explicitProfileId?: string): string | null {
    const pid = (explicitProfileId || this.activeProfileId).trim() || this.activeProfileId;
    const scoped = this.resolveKey(baseKey, pid);
    const val = storage.getItem(scoped);
    if (val !== null) return val;
    if (scoped !== baseKey && this.legacyRootIds.has(pid)) {
      return storage.getItem(baseKey);
    }
    return null;
  }

  writeItem(storage: StorageLike, baseKey: string, value: string, explicitProfileId?: string): void {
    storage.setItem(this.resolveKey(baseKey, explicitProfileId), value);
  }

  removeItem(storage: StorageLike, baseKey: string, explicitProfileId?: string): void {
    storage.removeItem(this.resolveKey(baseKey, explicitProfileId));
  }
}

export type DomainMerger = (
  domain: string,
  localPayload: Record<string, unknown> | null,
  remotePayload: Record<string, unknown>
) => Record<string, unknown>;

export interface SyncClientOptions {
  app: 'clawey' | 'miorita';
  domainKeys: Record<string, string>;
  versionsStorageKey: string;
  dirtyStorageKey: string;
  storage: StorageLike;
  getIdentity: () => { familyId: string; profileId: string; token: string | null };
  mergeDomain?: DomainMerger;
  onDomainMerged?: (domain: string, mergedPayload: Record<string, unknown>) => void;
  pushAllExistingWhenClean?: boolean;
  endpointBase?: string;
  fetcher?: typeof fetch;
}

export class SyncClient {
  private isSyncing = false;
  private readonly opts: SyncClientOptions;

  constructor(options: SyncClientOptions) {
    this.opts = options;
  }

  markDirty(domain: string): void {
    const dirty = this.readJson<Record<string, number>>(this.opts.dirtyStorageKey, {});
    dirty[domain] = Date.now();
    this.opts.storage.setItem(this.opts.dirtyStorageKey, JSON.stringify(dirty));
  }

  async syncNow(): Promise<{ ok: boolean; pulled: number; pushed: number; conflicts: number }> {
    if (this.isSyncing) return { ok: false, pulled: 0, pushed: 0, conflicts: 0 };
    this.isSyncing = true;

    const fetcher = this.opts.fetcher ?? fetch;
    const base = this.opts.endpointBase ?? '/api/sync';
    const { familyId, profileId, token } = this.opts.getIdentity();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };

    try {
      // 1. PULL FIRST so a fresh device never overwrites newer cloud state
      const versions = this.readJson<Record<string, number>>(this.opts.versionsStorageKey, {});
      const pullRes = await fetcher(`${base}/pull`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          familyId,
          profileId,
          userId: profileId,
          app: this.opts.app,
          domainVersions: versions,
        }),
      });

      let pulledCount = 0;
      if (pullRes.ok) {
        const pullBody = (await pullRes.json()) as {
          success?: boolean;
          deltas?: Array<{ domain: string; version: number; payload: Record<string, unknown> }>;
        };
        for (const remote of pullBody.deltas || []) {
          const storageKey = this.opts.domainKeys[remote.domain];
          if (!storageKey) continue;
          const localVal = this.readJson<Record<string, unknown> | null>(storageKey, null);
          const merged = this.opts.mergeDomain
            ? this.opts.mergeDomain(remote.domain, localVal, remote.payload)
            : { ...(localVal || {}), ...remote.payload };
          this.opts.storage.setItem(storageKey, JSON.stringify(merged));
          this.opts.onDomainMerged?.(remote.domain, merged);
          versions[remote.domain] = remote.version;
          pulledCount += 1;
        }
        this.opts.storage.setItem(this.opts.versionsStorageKey, JSON.stringify(versions));
      }

      // 2. Gather dirty (or existing local) domains to push with baseVersion
      const dirty = this.readJson<Record<string, number>>(this.opts.dirtyStorageKey, {});
      const candidateDomains: Array<[string, number]> =
        Object.keys(dirty).length > 0
          ? Object.entries(dirty)
          : this.opts.pushAllExistingWhenClean
            ? Object.keys(this.opts.domainKeys).map((d) => [d, Date.now()])
            : [];

      const outgoing: Array<{
        domain: string;
        baseVersion: number;
        version: number;
        payload: Record<string, unknown>;
        clientUpdatedAt: number;
      }> = [];

      for (const [domain, updatedAt] of candidateDomains) {
        const storageKey = this.opts.domainKeys[domain];
        if (!storageKey) continue;
        const payload = this.readJson<Record<string, unknown> | null>(storageKey, null);
        if (!payload) continue;
        const baseVersion = versions[domain] || 0;
        outgoing.push({
          domain,
          baseVersion,
          version: baseVersion + 1,
          payload,
          clientUpdatedAt: updatedAt,
        });
      }

      if (outgoing.length === 0) {
        return { ok: pullRes.ok, pulled: pulledCount, pushed: 0, conflicts: 0 };
      }

      const pushRes = await fetcher(`${base}/push`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          familyId,
          profileId,
          userId: profileId,
          app: this.opts.app,
          deltas: outgoing,
        }),
      });

      if (!pushRes.ok && pushRes.status !== 409) {
        return { ok: false, pulled: pulledCount, pushed: 0, conflicts: 0 };
      }

      const pushBody = (await pushRes.json()) as {
        syncedDomains?: Array<{ domain: string; version: number } | string>;
        conflicts?: Array<{
          domain: string;
          serverVersion: number;
          serverPayload: Record<string, unknown>;
        }>;
      };

      let pushedCount = 0;
      for (const item of pushBody.syncedDomains || []) {
        const dom = typeof item === 'string' ? item : item.domain;
        const ver = typeof item === 'string' ? (versions[dom] || 0) + 1 : item.version;
        versions[dom] = ver;
        delete dirty[dom];
        pushedCount += 1;
      }

      let conflictCount = 0;
      for (const conflict of pushBody.conflicts || []) {
        const storageKey = this.opts.domainKeys[conflict.domain];
        if (storageKey) {
          const localVal = this.readJson<Record<string, unknown> | null>(storageKey, null);
          const merged = this.opts.mergeDomain
            ? this.opts.mergeDomain(conflict.domain, localVal, conflict.serverPayload)
            : { ...conflict.serverPayload, ...(localVal || {}) };
          this.opts.storage.setItem(storageKey, JSON.stringify(merged));
          this.opts.onDomainMerged?.(conflict.domain, merged);
          versions[conflict.domain] = conflict.serverVersion;
          dirty[conflict.domain] = Date.now();
        }
        conflictCount += 1;
      }

      this.opts.storage.setItem(this.opts.versionsStorageKey, JSON.stringify(versions));
      this.opts.storage.setItem(this.opts.dirtyStorageKey, JSON.stringify(dirty));
      return { ok: true, pulled: pulledCount, pushed: pushedCount, conflicts: conflictCount };
    } finally {
      this.isSyncing = false;
    }
  }

  private readJson<T>(key: string, fallback: T): T {
    try {
      const raw = this.opts.storage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }
}
