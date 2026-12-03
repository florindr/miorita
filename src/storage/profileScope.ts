// src/storage/profileScope.ts — Per-child profile localStorage scoping with legacy migration for Tudor
import { FamilyAuth } from '../auth/familyAuth';

export const DEFAULT_PROFILE_ID = 'prof_tudor';

export function getActiveProfileId(): string {
  try {
    return FamilyAuth.getActiveProfile()?.id || DEFAULT_PROFILE_ID;
  } catch {
    return DEFAULT_PROFILE_ID;
  }
}

export function scopedKey(baseKey: string, profileId?: string): string {
  const pid = profileId || getActiveProfileId();
  return `${baseKey}__${pid}`;
}

export function readScopedStorage(baseKey: string, profileId?: string): string | null {
  if (typeof localStorage === 'undefined') return null;
  const pid = profileId || getActiveProfileId();
  try {
    const scoped = localStorage.getItem(scopedKey(baseKey, pid));
    if (scoped !== null) return scoped;
    if (pid === DEFAULT_PROFILE_ID) {
      return localStorage.getItem(baseKey);
    }
    return null;
  } catch {
    return null;
  }
}

export function writeScopedStorage(baseKey: string, value: string, profileId?: string): void {
  if (typeof localStorage === 'undefined') return;
  const pid = profileId || getActiveProfileId();
  try {
    localStorage.setItem(scopedKey(baseKey, pid), value);
  } catch {
    // Ignore storage quota errors
  }
}

export function removeScopedStorage(baseKey: string, profileId?: string): void {
  if (typeof localStorage === 'undefined') return;
  const pid = profileId || getActiveProfileId();
  try {
    localStorage.removeItem(scopedKey(baseKey, pid));
  } catch {
    // Ignore
  }
}
