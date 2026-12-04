import { describe, expect, it } from 'vitest';
import { WaVersionResolver } from './waVersion.js';

type V = [number, number, number];

function memory(initial: V | null = null) {
  const store = { value: initial };
  return { store, api: { get: () => store.value, set: (v: V) => (store.value = v) } };
}

const ok = (version: V) => async () => ({ version, isLatest: true });
const fallback = async () => ({ version: [2, 3000, 1] as V, isLatest: false });
const fails = async (): Promise<never> => {
  throw new Error('offline');
};

describe('WaVersionResolver', () => {
  it('uses the first lookup that reports a current version and remembers it', async () => {
    const { store, api } = memory();
    const resolver = new WaVersionResolver(api, [fallback, ok([2, 3000, 1056491763])]);

    expect(await resolver.resolve()).toEqual([2, 3000, 1056491763]);
    expect(store.value).toEqual([2, 3000, 1056491763]);
  });

  it('caches lookups until a refresh is forced', async () => {
    let calls = 0;
    const resolver = new WaVersionResolver(memory().api, [
      async () => {
        calls += 1;
        return { version: [2, 3000, calls] as V, isLatest: true };
      },
    ]);

    expect(await resolver.resolve()).toEqual([2, 3000, 1]);
    expect(await resolver.resolve()).toEqual([2, 3000, 1]);
    expect(await resolver.resolve(true)).toEqual([2, 3000, 2]);
  });

  it('falls back to the last remembered version when lookups fail', async () => {
    const resolver = new WaVersionResolver(memory([2, 3000, 999]).api, [fails, fallback]);
    expect(await resolver.resolve()).toEqual([2, 3000, 999]);
  });

  it("returns undefined (Baileys' default) with nothing to go on", async () => {
    const resolver = new WaVersionResolver(memory().api, [fails]);
    expect(await resolver.resolve()).toBeUndefined();
  });
});
