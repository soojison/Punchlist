import '@testing-library/jest-dom/vitest';

/** Newer Node versions expose a broken global localStorage that shadows jsdom's. */
class MemoryStorage implements Storage {
  private map = new Map<string, string>();

  get length() { return this.map.size; }

  clear() { this.map.clear(); }

  getItem(key: string) { return this.map.has(key) ? (this.map.get(key) as string) : null; }

  key(index: number) { return Array.from(this.map.keys())[index] ?? null; }

  removeItem(key: string) { this.map.delete(key); }

  setItem(key: string, value: string) { this.map.set(key, String(value)); }
}

let usable = false;
try {
  usable = typeof globalThis.localStorage?.clear === 'function';
} catch {
  usable = false;
}
if (!usable) {
  const storage = new MemoryStorage();
  [globalThis, window].forEach((target) => {
    Object.defineProperty(target, 'localStorage', { value: storage, configurable: true, writable: true });
  });
}
