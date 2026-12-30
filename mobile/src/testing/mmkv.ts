/** `react-native-mmkv` in tests (jest.config.js): the same calls over memory. */
const stores = new Map<string, Map<string, string>>();
export function createMMKV({ id = "default" }: { id?: string } = {}) {
  const m = stores.get(id) ?? new Map<string, string>();
  stores.set(id, m);
  const listeners = new Set<(k: string) => void>();
  return {
    getString: (k: string) => m.get(k),
    set: (k: string, v: string) => { m.set(k, String(v)); listeners.forEach((l) => l(k)); },
    remove: (k: string) => { const had = m.delete(k); listeners.forEach((l) => l(k)); return had; },
    contains: (k: string) => m.has(k),
    getAllKeys: () => [...m.keys()],
    clearAll: () => m.clear(),
    addOnValueChangedListener: (l: (k: string) => void) => { listeners.add(l); return { remove: () => listeners.delete(l) }; },
  };
}
export const deleteMMKV = (id: string) => stores.delete(id);
