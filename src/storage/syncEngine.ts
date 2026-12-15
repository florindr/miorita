// src/storage/syncEngine.ts — Cross-device background delta synchronizer for Miorița
import type {
  MioritaDomain,
  SyncPullResponse,
  SyncPushResponse,
  SyncStatusState,
} from './syncTypes';
import { ALL_SYNC_DOMAINS, MioritaDB } from './db';
import { FamilyAuth } from '../auth/familyAuth';

export class SyncEngine {
  private static status: SyncStatusState = 'synced';
  private static listeners: Array<(status: SyncStatusState) => void> = [];
  private static syncIntervalId: ReturnType<typeof setInterval> | null = null;
  private static isSyncing = false;
  private static initialized = false;
  private static handleOnline = (): void => {
    this.syncNow().catch(() => {});
  };
  private static handleOffline = (): void => {
    this.setStatus('offline');
  };

  static init(): void {
    if (typeof window === 'undefined' || this.initialized) return;
    this.initialized = true;

    window.addEventListener('online', this.handleOnline);
    window.addEventListener('offline', this.handleOffline);

    if (!this.syncIntervalId) {
      this.syncIntervalId = setInterval(() => {
        if (typeof navigator !== 'undefined' && navigator.onLine) {
          this.syncNow().catch(() => {});
        }
      }, 120000);
    }
  }

  static destroy(): void {
    if (typeof window !== 'undefined' && this.initialized) {
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('offline', this.handleOffline);
    }
    if (this.syncIntervalId) {
      clearInterval(this.syncIntervalId);
      this.syncIntervalId = null;
    }
    this.initialized = false;
  }

  static getStatus(): SyncStatusState {
    return this.status;
  }

  static onStatusChange(callback: (status: SyncStatusState) => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  }

  private static setStatus(status: SyncStatusState): void {
    this.status = status;
    for (const listener of this.listeners) {
      listener(status);
    }
  }

  static async syncNow(): Promise<boolean> {
    const isOnline = typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean' ? true : navigator.onLine;
    if (this.isSyncing || !isOnline) {
      if (!isOnline) this.setStatus('offline');
      return false;
    }

    this.isSyncing = true;
    this.setStatus('syncing');

    try {
      const family = FamilyAuth.getFamily();
      const activeChild = FamilyAuth.getActiveProfile();
      const familyId = family?.id || 'fam_default';
      const profileId = activeChild?.id || 'prof_tudor';
      const app = 'miorita';
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...FamilyAuth.getAuthHeaders(),
      };

      // 1. Collect real profile-scoped local deltas to push
      const localDeltas = await MioritaDB.collectDeltas(profileId);
      if (localDeltas.length > 0) {
        const pushBody = { familyId, profileId, app, deltas: localDeltas };
        const pushRes = await fetch('/api/sync/push', {
          method: 'POST',
          headers,
          body: JSON.stringify(pushBody),
        });

        if (pushRes.status === 409) {
          const conflictData: SyncPushResponse = await pushRes.json();
          if (Array.isArray(conflictData.conflicts)) {
            for (const c of conflictData.conflicts) {
              await MioritaDB.applyRemoteDelta(
                {
                  domain: c.domain,
                  version: c.serverVersion,
                  payload: c.serverPayload,
                  clientUpdatedAt: c.serverUpdatedAt,
                },
                profileId
              );
            }
          }
        } else if (pushRes.ok) {
          const pushData: SyncPushResponse = await pushRes.json();
          if (!pushData.success) {
            console.warn('Sync push response warning:', pushData.errors);
          }
        }
      }

      // 2. Pull remote deltas across all 7 domains
      const domainVersions: Partial<Record<MioritaDomain, number>> = {};
      for (const d of ALL_SYNC_DOMAINS) {
        domainVersions[d] = MioritaDB.getDomainVersion(d, profileId);
      }

      const pullBody = { familyId, profileId, app, domainVersions };
      const pullRes = await fetch('/api/sync/pull', {
        method: 'POST',
        headers,
        body: JSON.stringify(pullBody),
      });

      if (pullRes.ok) {
        const pullData: SyncPullResponse = await pullRes.json();
        if (pullData.success && Array.isArray(pullData.deltas)) {
          for (const delta of pullData.deltas) {
            await MioritaDB.applyRemoteDelta(delta, profileId);
          }
        }
      }

      this.setStatus('synced');
      return true;
    } catch (err) {
      console.warn('Sync failed (offline or endpoint unavailable):', err);
      const stillOnline = typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean' ? true : navigator.onLine;
      this.setStatus(stillOnline ? 'error' : 'offline');
      return false;
    } finally {
      this.isSyncing = false;
    }
  }
}
