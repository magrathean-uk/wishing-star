import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AreaStreaming, type PreparedArea } from '../src/game/world/areaStreaming.ts';

const state = vi.hoisted(() => ({
  tier: { ready: true, tier: 'base', generation: 2 },
  cohort: vi.fn(),
  prepare: vi.fn(),
  legacy: vi.fn(),
}));
vi.mock('phaser', () => ({ default: { Scene: class {}, Input: { Keyboard: { KeyCodes: {} } } } }));
vi.mock('../src/game/audio.ts', () => ({ Sound: {} }));
vi.mock('../src/game/assetTier.ts', () => ({ assetTierFor: () => state.tier }));
vi.mock('../src/game/assets.ts', () => ({
  art: { ground: { areas: {} }, chars: { sets: {} }, atlas: { objects: ['objects-3'] } },
  frameFor: vi.fn(),
  worldFrame: vi.fn(),
  hasArt: vi.fn(),
  PLACED_ART: {},
  setWorldCohort: state.cohort,
  prepareAreaPages: state.prepare,
  loadLegacyObjects: state.legacy,
}));
vi.mock('../src/game/puppet.ts', () => ({ Puppet: class {}, prefersLessMotion: () => false }));

const { World } = await import('../src/game/scenes/World.ts');

function pending() {
  let resolve!: (ok: boolean) => void;
  const ready = new Promise<boolean>((done) => {
    resolve = done;
  });
  return { handle: { ready, release: vi.fn() } satisfies PreparedArea, resolve };
}

function setup() {
  const scene = new World() as unknown as {
    g: unknown;
    game: object;
    areaCatalogue: object;
    areaStreaming: AreaStreaming;
    areaHold: object | null;
    areaRepair: { key: string; retryMs: number } | null;
    areaAdopted: boolean;
    areaId: string;
    onWorldTextureAdded: (key: string) => void;
    refreshLegacyArt: () => void;
    things: { setArea: ReturnType<typeof vi.fn> };
    enterArea: ReturnType<typeof vi.fn>;
    areaScope: (area: string, x: number, y: number) => string;
    finishAreaHandoff: (ok: boolean) => void;
    updateAreaArtRepair: (delta: number) => boolean;
  };
  const area = { id: 'cottage' };
  scene.g = { s: { area: 'cottage', x: 1, y: 2, xmas: false }, c: { areas: { cottage: area } } };
  scene.game = {};
  scene.areaId = 'cottage';
  scene.areaCatalogue = { dynamicOwner: 'dynamic' };
  scene.areaStreaming = new AreaStreaming();
  scene.areaHold = { key: 'timed-out', regional: false };
  scene.things = { setArea: vi.fn() };
  scene.enterArea = vi.fn();
  return { scene, area };
}

beforeEach(() => {
  state.tier = { ready: true, tier: 'base', generation: 2 };
  state.cohort.mockReset();
  state.prepare.mockReset();
  state.legacy.mockReset();
});

describe('area art recovery', () => {
  it('repairs timed-out area art on visible priority without waiting for ground', async () => {
    const { scene, area } = setup();
    const recovery = pending();
    state.prepare.mockReturnValue(recovery.handle);
    scene.finishAreaHandoff(false);
    expect(scene.enterArea).toHaveBeenCalledOnce();
    expect(state.prepare).toHaveBeenCalledWith(scene, scene.areaCatalogue, ['cottage', 'dynamic'], 'visible');
    expect(scene.updateAreaArtRepair(16)).toBe(true);
    recovery.resolve(true);
    await Promise.resolve();
    expect(scene.updateAreaArtRepair(16)).toBe(false);
    expect(state.cohort).toHaveBeenLastCalledWith(scene.areaCatalogue);
    expect(scene.things.setArea).toHaveBeenCalledWith(area);
    expect(scene.areaAdopted).toBe(true);
    expect(scene.areaRepair).toBeNull();
    scene.areaStreaming.destroy();
  });

  it('retries a real missing area page while leaving the player unblocked', async () => {
    const { scene } = setup();
    const failed = pending();
    const retry = pending();
    state.prepare.mockReturnValueOnce(failed.handle).mockReturnValueOnce(retry.handle);
    scene.finishAreaHandoff(false);
    failed.resolve(false);
    await Promise.resolve();
    for (let i = 0; i < 50; i++) expect(scene.updateAreaArtRepair(100)).toBe(false);
    expect(state.prepare).toHaveBeenCalledTimes(2);
    expect(failed.handle.release).toHaveBeenCalledOnce();
    retry.resolve(true);
    await Promise.resolve();
    expect(scene.updateAreaArtRepair(16)).toBe(false);
    scene.areaStreaming.destroy();
  });

  it('redraws on an individual late legacy page without waiting for all pages', () => {
    const { scene, area } = setup();
    scene.onWorldTextureAdded('unrelated');
    scene.refreshLegacyArt();
    expect(scene.things.setArea).not.toHaveBeenCalled();
    scene.onWorldTextureAdded('objects-3');
    scene.areaId = 'island';
    scene.refreshLegacyArt();
    expect(scene.things.setArea).not.toHaveBeenCalled();
    scene.areaId = 'cottage';
    scene.refreshLegacyArt();
    expect(scene.things.setArea).toHaveBeenCalledOnce();
    expect(scene.things.setArea).toHaveBeenCalledWith(area);
  });

  it('retains an in-flight repair lease across the fallback timeout', () => {
    const { scene } = setup();
    const recovery = pending();
    state.prepare.mockReturnValue(recovery.handle);
    scene.finishAreaHandoff(false);
    scene.areaHold = { key: 'timed-out', regional: false };
    scene.finishAreaHandoff(false);
    expect(state.prepare).toHaveBeenCalledOnce();
    expect(recovery.handle.release).not.toHaveBeenCalled();
    scene.areaStreaming.destroy();
  });

  it('switches to the original HD atlas on a later tier upgrade and ignores the old completion', async () => {
    const { scene, area } = setup();
    const low = pending();
    state.prepare.mockReturnValue(low.handle);
    let resolveLegacy!: (ok: boolean) => void;
    state.legacy.mockReturnValue(
      new Promise<boolean>((done) => {
        resolveLegacy = done;
      }),
    );
    scene.finishAreaHandoff(false);
    state.tier = { ready: true, tier: 'hd', generation: 3 };
    expect(scene.updateAreaArtRepair(16)).toBe(true);
    expect(low.handle.release).toHaveBeenCalledOnce();
    expect(state.legacy).toHaveBeenCalledOnce();
    low.resolve(true);
    resolveLegacy(true);
    await Promise.resolve();
    expect(scene.updateAreaArtRepair(16)).toBe(false);
    expect(state.cohort).toHaveBeenLastCalledWith(null);
    expect(scene.things.setArea).toHaveBeenCalledWith(area);
    scene.areaStreaming.destroy();
  });
});
