import { EventEmitter } from 'node:events';
import { beforeEach, expect, it, vi } from 'vitest';

const start = vi.hoisted(() => ({ indexes: true, title: vi.fn(async () => true) }));

vi.mock('phaser', () => ({
  default: {
    Scene: class {},
    Loader: { Events: { COMPLETE: 'complete' } },
    Scenes: { Events: { SHUTDOWN: 'shutdown' } },
  },
}));
vi.mock('../src/game/app.ts', () => ({ loadPersonal: async () => undefined }));
vi.mock('../src/game/assets.ts', () => ({
  BRAND: { key: 'brand', url: 'brand.svg', size: 72 },
  loadIndexes: async () => start.indexes,
  loadItems: async () => true,
  loadTitleArt: start.title,
  pumpUploads: () => undefined,
}));
vi.mock('../src/game/net.ts', () => ({ net: { on: false }, playersUnavailable: () => false }));
vi.mock('../src/game/three/hud.ts', () => ({ instruments: () => undefined }));
vi.mock('../src/game/viewMode.ts', () => ({ previewBuild: false, returnToTitle: vi.fn(), threeView: false }));
vi.mock('../src/game/ui/kit.ts', () => ({
  H: 1080,
  W: 1920,
  makeUiTextures: () => undefined,
  outlined: (scene: { message: object }) => scene.message,
}));

const { Boot } = await import('../src/game/scenes/Boot.ts');

async function boot() {
  const load = Object.assign(new EventEmitter(), {
    svg: () => undefined,
    start: () => {
      load.emit('complete');
    },
  });
  const setText = vi.fn();
  const message: { setOrigin(): object } = { setOrigin: () => message };
  Object.assign(message, { setText });
  const star: { angle: number; setScale(): object } = { angle: 0, setScale: () => star };
  const scene = { start: vi.fn() };
  const view = new Boot();
  Object.assign(view, {
    message,
    load,
    scene,
    add: { image: () => star },
    cameras: { main: { setBackgroundColor: () => undefined } },
    events: new EventEmitter(),
    game: { canvas: new EventTarget() },
    sys: { renderer: {} },
    input: { keyboard: new EventEmitter() },
  });
  view.create();
  await new Promise((resolve) => setTimeout(resolve, 0));
  view.update(0, 16);
  return { setText, scene };
}

beforeEach(() => {
  start.title.mockClear();
});

it('takes the plain loading text off the page once the game draws its own', async () => {
  const page = { remove: vi.fn() };
  vi.stubGlobal('document', { getElementById: (id: string) => (id === 'loading' ? page : null) });
  try {
    await boot();
  } finally {
    vi.unstubAllGlobals();
  }
  expect(page.remove).toHaveBeenCalledOnce();
});

it('opens the title when the index files are in', async () => {
  start.indexes = true;
  const { setText, scene } = await boot();
  expect(scene.start).toHaveBeenCalledWith('Title');
  expect(setText).not.toHaveBeenCalled();
});

it('asks the player to try again when an index the game needs is missing', async () => {
  start.indexes = false;
  const { setText, scene } = await boot();
  expect(setText).toHaveBeenCalledWith(expect.stringContaining('try again'));
  expect(scene.start).not.toHaveBeenCalled();
  expect(start.title).not.toHaveBeenCalled();
});
