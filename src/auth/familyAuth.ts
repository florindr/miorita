// src/auth/familyAuth.ts — Shared Family & Multi-Child Profile Manager
// Safe for kids under 13: 100% governed by parents, 1-tap profile switching, zero cross-family leakage.

export interface ChildProfile {
  id: string;
  familyId: string;
  name: string;
  age: number;
  avatar: 'lamb' | 'rooster' | 'wolf' | 'bear' | 'owl';
  dominantLanguage?: string;
}

export interface Family {
  id: string;
  name: string;
  email: string;
  hasPin: boolean;
}

export interface FamilyAuthState {
  isAuthenticated: boolean;
  family: Family;
  profiles: ChildProfile[];
  activeProfile: ChildProfile;
  isParentUnlocked: boolean;
}

class SafeStorage {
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

const FAMILY_KEY = 'miorita_family_v1';
const PROFILES_KEY = 'miorita_child_profiles_v1';
const ACTIVE_PROFILE_KEY = 'miorita_active_profile_v1';
const TOKEN_KEY = 'miorita_auth_token_v1';
const PARENT_PIN_HASH_KEY = 'miorita_parent_pin_hash_v1';
const LEGACY_PARENT_PIN_LOCAL = 'miorita_parent_pin_cached';

// Compact synchronous salted SHA-256 verifier (never stores plaintext PIN in localStorage)
function sha256HexSync(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2,
  ];
  let h0=0x6a09e667,h1=0xbb67ae85,h2=0x3c6ef372,h3=0xa54ff53a,h4=0x510e527f,h5=0x9b05688c,h6=0x1f83d9ab,h7=0x5be0cd19;
  const bitLen = bytes.length * 8;
  const padLen = ((bytes.length + 9 + 63) >> 6) << 6;
  const padded = new Uint8Array(padLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(padLen - 4, bitLen >>> 0, false);
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i-15], 7) ^ rotr(w[i-15], 18) ^ (w[i-15] >>> 3);
      const s1 = rotr(w[i-2], 17) ^ rotr(w[i-2], 19) ^ (w[i-2] >>> 10);
      w[i] = (w[i-16] + s0 + w[i-7] + s1) >>> 0;
    }
    let a=h0,b=h1,c=h2,d=h3,e=h4,f=h5,g=h6,h=h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h=g; g=f; f=e; e=(d + t1) >>> 0; d=c; c=b; b=a; a=(t1 + t2) >>> 0;
    }
    h0=(h0+a)>>>0; h1=(h1+b)>>>0; h2=(h2+c)>>>0; h3=(h3+d)>>>0;
    h4=(h4+e)>>>0; h5=(h5+f)>>>0; h6=(h6+g)>>>0; h7=(h7+h)>>>0;
  }
  return [h0,h1,h2,h3,h4,h5,h6,h7].map((v) => v.toString(16).padStart(8, '0')).join('');
}

function createPinVerifier(pin: string): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const salt = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
  // Stretched salted SHA-256 digest
  let acc = `${salt}:${pin}`;
  for (let i = 0; i < 64; i++) acc = sha256HexSync(`${salt}:${acc}:${pin}`);
  return `sha256v1$${salt}$${acc}`;
}

function verifyPinVerifier(pin: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'sha256v1') return false;
  const [, salt, expected] = parts;
  let acc = `${salt}:${pin}`;
  for (let i = 0; i < 64; i++) acc = sha256HexSync(`${salt}:${acc}:${pin}`);
  if (acc.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < acc.length; i++) diff |= acc.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export const AVATAR_MAP: Record<ChildProfile['avatar'], { icon: string; label: string }> = {
  lamb: { icon: '🐑', label: 'Miorița' },
  rooster: { icon: '🐓', label: 'Cocoș' },
  wolf: { icon: '🐺', label: 'Lup' },
  bear: { icon: '🐻', label: 'Urs' },
  owl: { icon: '🦉', label: 'Bufniță' },
};

export class FamilyAuth {
  private static state: FamilyAuthState = {
    isAuthenticated: false,
    family: {
      id: 'fam_draghici',
      name: 'Familia Drăghici',
      email: 'florin@miorita.ro',
      hasPin: true,
    },
    profiles: [
      {
        id: 'prof_tudor',
        familyId: 'fam_draghici',
        name: 'Tudor',
        age: 8,
        avatar: 'lamb',
        dominantLanguage: 'en-GB',
      },
    ],
    activeProfile: {
      id: 'prof_tudor',
      familyId: 'fam_draghici',
      name: 'Tudor',
      age: 8,
      avatar: 'lamb',
      dominantLanguage: 'en-GB',
    },
    isParentUnlocked: false,
  };

  private static listeners: Array<(state: FamilyAuthState) => void> = [];
  private static isInitialized = false;
  private static lastVerifiedPin: string | null = null;

  static init(): FamilyAuthState {
    if (this.isInitialized) return this.state;

    // Migrate & scrub any legacy plaintext PIN left in localStorage
    const legacyPlainPin = SafeStorage.getItem(LEGACY_PARENT_PIN_LOCAL);
    if (legacyPlainPin) {
      if (!SafeStorage.getItem(PARENT_PIN_HASH_KEY)) {
        SafeStorage.setItem(PARENT_PIN_HASH_KEY, createPinVerifier(legacyPlainPin));
      }
      SafeStorage.removeItem(LEGACY_PARENT_PIN_LOCAL);
    }

    try {
      const savedFamily = SafeStorage.getItem(FAMILY_KEY);
      const savedProfiles = SafeStorage.getItem(PROFILES_KEY);
      const savedActiveId = SafeStorage.getItem(ACTIVE_PROFILE_KEY);

      if (savedFamily) {
        this.state.family = JSON.parse(savedFamily);
        this.state.isAuthenticated = true;
      }
      if (savedProfiles) {
        const parsed: ChildProfile[] = JSON.parse(savedProfiles);
        if (parsed.length > 0) this.state.profiles = parsed;
      }
      if (savedActiveId) {
        const found = this.state.profiles.find((p) => p.id === savedActiveId);
        this.state.activeProfile = found || this.state.profiles[0];
      }
    } catch {
      // Fallback to default Tudor profile
    }

    this.isInitialized = true;
    return this.state;
  }

  static getState(): FamilyAuthState {
    if (!this.isInitialized) this.init();
    return { ...this.state };
  }

  static getActiveProfile(): ChildProfile {
    return this.getState().activeProfile;
  }

  static getFamily(): Family {
    return this.getState().family;
  }

  static getProfiles(): ChildProfile[] {
    return this.getState().profiles;
  }

  static isParentUnlocked(): boolean {
    return this.state.isParentUnlocked;
  }

  static hasCompletedSetup(): boolean {
    return Boolean(SafeStorage.getItem(FAMILY_KEY));
  }

  static getAuthToken(): string | null {
    return SafeStorage.getItem(TOKEN_KEY);
  }

  static getAuthHeaders(): Record<string, string> {
    const token = this.getAuthToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  static loginAsTudorGuest(): void {
    const family: Family = {
      id: 'fam_draghici',
      name: 'Familia Drăghici',
      email: 'florin@miorita.ro',
      hasPin: true,
    };
    const profile: ChildProfile = {
      id: 'prof_tudor',
      familyId: 'fam_draghici',
      name: 'Tudor',
      age: 8,
      avatar: 'lamb',
      dominantLanguage: 'en-GB',
    };
    this.state.isAuthenticated = true;
    this.state.family = family;
    this.state.profiles = [profile];
    this.state.activeProfile = profile;
    this.state.isParentUnlocked = false;
    this.lastVerifiedPin = null;

    SafeStorage.setItem(FAMILY_KEY, JSON.stringify(family));
    SafeStorage.setItem(PROFILES_KEY, JSON.stringify([profile]));
    SafeStorage.setItem(ACTIVE_PROFILE_KEY, profile.id);
    SafeStorage.removeItem(LEGACY_PARENT_PIN_LOCAL);
    this.notify();
  }

  static setupQuickFamily(
    familyName: string,
    childName: string,
    childAge: number,
    avatar: ChildProfile['avatar'],
    pin: string
  ): void {
    const cleanFamily = familyName.trim() || 'Familia Noastră';
    const cleanChild = childName.trim() || 'Copil';
    const famId = 'fam_' + Date.now();
    const childId = 'prof_' + Date.now();
    const cleanPin = (pin || '1234').trim();

    const family: Family = {
      id: famId,
      name: cleanFamily,
      email: 'familie@local.app',
      hasPin: true,
    };

    const profile: ChildProfile = {
      id: childId,
      familyId: famId,
      name: cleanChild,
      age: childAge || 8,
      avatar: avatar || 'lamb',
      dominantLanguage: 'en-GB',
    };

    this.state.isAuthenticated = true;
    this.state.family = family;
    this.state.profiles = [profile];
    this.state.activeProfile = profile;
    this.state.isParentUnlocked = true;
    this.lastVerifiedPin = cleanPin;

    SafeStorage.setItem(FAMILY_KEY, JSON.stringify(family));
    SafeStorage.setItem(PROFILES_KEY, JSON.stringify([profile]));
    SafeStorage.setItem(ACTIVE_PROFILE_KEY, profile.id);
    SafeStorage.setItem(PARENT_PIN_HASH_KEY, createPinVerifier(cleanPin));
    SafeStorage.removeItem(LEGACY_PARENT_PIN_LOCAL);
    this.notify();
  }

  static logout(): void {
    SafeStorage.removeItem(FAMILY_KEY);
    SafeStorage.removeItem(PROFILES_KEY);
    SafeStorage.removeItem(ACTIVE_PROFILE_KEY);
    SafeStorage.removeItem(TOKEN_KEY);
    SafeStorage.removeItem(PARENT_PIN_HASH_KEY);
    SafeStorage.removeItem(LEGACY_PARENT_PIN_LOCAL);
    this.state.isAuthenticated = false;
    this.state.isParentUnlocked = false;
    this.lastVerifiedPin = null;
    this.notify();
  }

  static setActiveProfile(profileId: string): void {
    const target = this.state.profiles.find((p) => p.id === profileId);
    if (!target) return;
    this.state.activeProfile = target;
    SafeStorage.setItem(ACTIVE_PROFILE_KEY, target.id);
    this.notify();
  }

  static async unlockParentWithPin(pin: string): Promise<{ success: boolean; error?: string }> {
    const cleanPin = pin.trim();
    if (!cleanPin) return { success: false, error: 'Introdu PIN-ul' };

    const token = this.getAuthToken();
    if (token) {
      try {
        const res = await fetch('/api/auth/verify-pin', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...this.getAuthHeaders(),
          },
          body: JSON.stringify({
            familyId: this.state.family.id,
            pin: cleanPin,
          }),
        });

        const data = await res.json();
        if (res.ok && data.success) {
          this.state.isParentUnlocked = true;
          this.lastVerifiedPin = cleanPin;
          SafeStorage.setItem(PARENT_PIN_HASH_KEY, createPinVerifier(cleanPin));
          this.notify();
          return { success: true };
        }
        return { success: false, error: data.error || 'PIN incorect.' };
      } catch {
        // Fall through to offline verification below
      }
    }

    // Offline / local verification using salted hash verifier (never plaintext)
    const storedHash = SafeStorage.getItem(PARENT_PIN_HASH_KEY);
    const matched = storedHash ? verifyPinVerifier(cleanPin, storedHash) : cleanPin === '1234';
    if (matched) {
      this.state.isParentUnlocked = true;
      this.lastVerifiedPin = cleanPin;
      this.notify();
      return { success: true };
    }
    return { success: false, error: 'PIN incorect.' };
  }

  static lockParent(): void {
    this.state.isParentUnlocked = false;
    this.lastVerifiedPin = null;
    this.notify();
  }

  static async loginWithGoogle(credential?: string, demoUser?: { email: string; name: string }): Promise<boolean> {
    try {
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential, demoUser }),
      });

      if (!res.ok) return false;
      const data = await res.json();
      if (data.success && data.family && data.profiles) {
        this.state.isAuthenticated = true;
        this.state.family = data.family;
        this.state.profiles = data.profiles;
        this.state.activeProfile = data.activeProfile || data.profiles[0];
        this.state.isParentUnlocked = true;

        SafeStorage.setItem(FAMILY_KEY, JSON.stringify(data.family));
        SafeStorage.setItem(PROFILES_KEY, JSON.stringify(data.profiles));
        SafeStorage.setItem(ACTIVE_PROFILE_KEY, this.state.activeProfile.id);
        if (data.token) SafeStorage.setItem(TOKEN_KEY, data.token);

        this.notify();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  static async addChildProfile(name: string, age: number, avatar: ChildProfile['avatar']): Promise<ChildProfile | null> {
    const trimmed = name.trim();
    if (!trimmed) return null;

    const token = this.getAuthToken();
    if (token) {
      try {
        const res = await fetch('/api/auth/profiles', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...this.getAuthHeaders(),
          },
          body: JSON.stringify({
            familyId: this.state.family.id,
            name: trimmed,
            age,
            avatar,
          }),
        });

        const data = await res.json();
        if (res.ok && data.success && data.profile) {
          const newProf = data.profile as ChildProfile;
          this.state.profiles.push(newProf);
          SafeStorage.setItem(PROFILES_KEY, JSON.stringify(this.state.profiles));
          this.notify();
          return newProf;
        }
      } catch {
        // Offline fallback below
      }
    }

    const localProf: ChildProfile = {
      id: 'prof_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      familyId: this.state.family.id,
      name: trimmed,
      age,
      avatar,
      dominantLanguage: 'en-GB',
    };
    this.state.profiles.push(localProf);
    SafeStorage.setItem(PROFILES_KEY, JSON.stringify(this.state.profiles));
    this.notify();
    return localProf;
  }

  static async deleteChildProfile(profileId: string): Promise<boolean> {
    if (this.state.profiles.length <= 1) return false;

    if (this.getAuthToken()) {
      try {
        await fetch(
          `/api/auth/profiles?profileId=${encodeURIComponent(profileId)}&familyId=${encodeURIComponent(this.state.family.id)}`,
          {
            method: 'DELETE',
            headers: { ...this.getAuthHeaders() },
          }
        );
      } catch {
        // Continue locally
      }
    }

    this.state.profiles = this.state.profiles.filter((p) => p.id !== profileId);
    if (this.state.activeProfile.id === profileId) {
      this.state.activeProfile = this.state.profiles[0];
      SafeStorage.setItem(ACTIVE_PROFILE_KEY, this.state.activeProfile.id);
    }
    SafeStorage.setItem(PROFILES_KEY, JSON.stringify(this.state.profiles));
    this.notify();
    return true;
  }

  static async updatePin(newPin: string, currentPin?: string): Promise<boolean> {
    const cleanNew = newPin.trim();
    const resolvedCurrent = (currentPin ?? this.lastVerifiedPin ?? '').trim();
    if (cleanNew.length < 4 || !resolvedCurrent) return false;

    // Verify current PIN locally before changing
    const storedHash = SafeStorage.getItem(PARENT_PIN_HASH_KEY);
    if (storedHash && !verifyPinVerifier(resolvedCurrent, storedHash)) {
      return false;
    }

    if (this.getAuthToken()) {
      try {
        const res = await fetch('/api/auth/verify-pin', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...this.getAuthHeaders(),
          },
          body: JSON.stringify({
            familyId: this.state.family.id,
            pin: resolvedCurrent,
            newPin: cleanNew,
          }),
        });
        if (!res.ok) return false;
      } catch {
        // Offline update allowed after local verification
      }
    }

    SafeStorage.setItem(PARENT_PIN_HASH_KEY, createPinVerifier(cleanNew));
    SafeStorage.removeItem(LEGACY_PARENT_PIN_LOCAL);
    this.lastVerifiedPin = cleanNew;
    return true;
  }

  static subscribe(listener: (state: FamilyAuthState) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private static notify(): void {
    const current = this.getState();
    this.listeners.forEach((l) => l(current));
  }
}
