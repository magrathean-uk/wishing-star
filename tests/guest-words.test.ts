import { afterEach, expect, it, vi } from 'vitest';

function storage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      values.set(key, String(value));
    },
  };
}

async function guestGame() {
  vi.stubEnv('MODE', 'guest');
  vi.stubGlobal('localStorage', storage());
  return import('../src/game/app.ts');
}

afterEach(() => {
  vi.doUnmock('../src/data/personal.json');
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

it('reads the public words from the bundle in the guest game', async () => {
  const { app, loadPersonal } = await guestGame();
  await loadPersonal();
  expect(app.ownWords).toBe(true);
});

it('starts the guest game with the built-in words when its own cannot be loaded', async () => {
  vi.doMock('../src/data/personal.json', () => {
    throw new Error('the chunk did not load');
  });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const { app, loadPersonal } = await guestGame();
  await expect(loadPersonal()).resolves.toBeUndefined();
  expect(app.ownWords).toBe(false);
  expect(app.personal.greeting1).toBe('Merry Christmas!');
});
