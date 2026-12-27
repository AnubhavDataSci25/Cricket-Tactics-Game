const memory = new Map<string, string>();

/**
 * Incognito- and privacy-mode-safe Storage implementation.
 * Falls back transparently to an in-memory Map whenever localStorage throws
 * (e.g. SecurityError, QuotaExceededError, blocked third-party storage in iframes).
 */
export const safeStorage: Storage = {
  get length() {
    try {
      return window.localStorage.length;
    } catch {
      return memory.size;
    }
  },
  clear() {
    memory.clear();
    try {
      window.localStorage.clear();
    } catch {
      // Ignore storage access errors
    }
  },
  key(index: number) {
    try {
      return window.localStorage.key(index);
    } catch {
      return Array.from(memory.keys())[index] ?? null;
    }
  },
  getItem(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return memory.get(key) ?? null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      memory.set(key, value);
    }
  },
  removeItem(key: string): void {
    memory.delete(key);
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage access errors
    }
  },
};

export function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = safeStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJsonStorage(key: string, value: unknown): void {
  try {
    safeStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore serialization or storage errors
  }
}
