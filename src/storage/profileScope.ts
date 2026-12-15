// src/storage/profileScope.ts — Per-child profile localStorage scoping via @atelier/kids-learning-core
import { ProfileScope } from '@atelier/kids-learning-core/client';
import { FamilyAuth } from '../auth/familyAuth';

export const DEFAULT_PROFILE_ID = 'prof_tudor';

const scope = new ProfileScope({
  keyStrategy: 'suffix',
  defaultProfileId: DEFAULT_PROFILE_ID,
  legacyRootProfileIds: [DEFAULT_PROFILE_ID],
});

export function getActiveProfileId(): string {
  try {
    return FamilyAuth.getActiveProfile()?.id || DEFAULT_PROFILE_ID;
  } catch {
    return DEFAULT_PROFILE_ID;
  }
}

export function scopedKey(baseKey: string, profileId?: string): string {
  return scope.resolveKey(baseKey, profileId || getActiveProfileId());
}

export function readScopedStorage(baseKey: string, profileId?: string): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return scope.readItem(localStorage, baseKey, profileId || getActiveProfileId());
  } catch {
    return null;
  }
}

export function writeScopedStorage(baseKey: string, value: string, profileId?: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    scope.writeItem(localStorage, baseKey, value, profileId || getActiveProfileId());
  } catch {
    // Ignore storage quota errors
  }
}

export function removeScopedStorage(baseKey: string, profileId?: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    scope.removeItem(localStorage, baseKey, profileId || getActiveProfileId());
  } catch {
    // Ignore
  }
}
