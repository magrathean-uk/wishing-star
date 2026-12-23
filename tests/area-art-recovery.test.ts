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
    areaCatalogue: object | null;
    areaStreaming: AreaStreaming;
    areaHold: object | null;
    areaRepair: { key: string; retryMs: number } | null;
    areaAdopted: boolean;
    areaPresentedFallback: boolean;
    areaId: string;
    onWorldTextureAdded: (key: string) => void;
    refreshLegacyArt: () => void;
    things: { setArea: ReturnType<typeof vi.fn> };
    enterArea: ReturnType<typeof vi.fn>;
    areaScope: (area: string, x: number, y: number) => string;
    finishAreaHandoff: (ok: boolean) => void;
    startAreaFallback: (hold: any) => void;
    sys: { isActive: () => boolean };
    legacyRefreshPending: boolean;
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
  it('starts legacy fallback without cancelling the original in-flight destination', async () => {
    const { scene } = setup();
    const original = pending();
    const legacy = pending();
    scene.areaStreaming.prepare('timed-out', () => original.handle);
    state.legacy.mockReturnValue(legacy.handle.ready);
    const hold = scene.areaHold;
    scene.startAreaFallback(hold);
    expect(scene.areaStreaming.pendingKey).toBe('timed-out');
    expect(original.handle.release).not.toHaveBeenCalled();
    expect(state.prepare).not.toHaveBeenCalled();
    original.resolve(true);
    await Promise.resolve();
    expect(scene.areaStreaming.adopt('timed-out')).toBe(true);
    legacy.resolve(false);
    await Promise.resolve();
    scene.areaStreaming.destroy();
  });

  it('fetches originals for a lost page or a missing catalogue, never for a slow area', () => {
    const { scene } = setup();
    state.legacy.mockResolvedValue(true);
    const slow = pending();
    let lost: string[] = [];
    scene.areaStreaming.prepare('timed-out', () => ({ ...slow.handle, originals: () => lost }));
    scene.startAreaFallback(scene.areaHold);
    expect(state.legacy).toHaveBeenLastCalledWith(scene, []);
    lost = ['objects-3'];
    scene.startAreaFallback(scene.areaHold);
    expect(state.legacy).toHaveBeenLastCalledWith(scene, ['objects-3']);
    scene.areaCatalogue = null;
    scene.startAreaFallback(scene.areaHold);
    expect(state.legacy).toHaveBeenLastCalledWith(scene, undefined);
    scene.areaStreaming.destroy();
  });

  it('hands a slow request to the repair before letting go of it', () => {
    const { scene } = setup();
    const slow = pending();
    const repair = pending();
    scene.areaStreaming.prepare('timed-out', () => slow.handle);
    let releasedFirst = true;
    state.prepare.mockImplementation(() => {
      releasedFirst = slow.handle.release.mock.calls.length > 0;
      return repair.handle;
    });
    scene.finishAreaHandoff(false);
    expect(state.prepare).toHaveBeenCalledOnce();
    expect(releasedFirst).toBe(false);
    expect(slow.handle.release).toHaveBeenCalledOnce();
    expect(repair.handle.release).not.toHaveBeenCalled();
    scene.areaStreaming.destroy();
  });

  it('fetches the originals once when a page is lost during the repair', () => {
    const { scene } = setup();
    state.legacy.mockResolvedValue(true);
    const repair = pending();
    let lost: string[] = [];
    state.prepare.mockReturnValue({ ...repair.handle, originals: () => lost });
    scene.finishAreaHandoff(false);
    scene.updateAreaArtRepair(16);
    expect(state.legacy).not.toHaveBeenCalled();
    lost = ['objects-3'];
    scene.updateAreaArtRepair(16);
    scene.updateAreaArtRepair(16);
    expect(state.legacy).toHaveBeenCalledOnce();
    expect(state.legacy).toHaveBeenCalledWith(scene, ['objects-3']);
    scene.areaStreaming.destroy();
  });

  it('ignores late legacy completion after the scene leaves or the game changes', async () => {
    const { scene } = setup();
    const legacy = pending();
    state.legacy.mockReturnValue(legacy.handle.ready);
    scene.sys = { isActive: () => true };
    scene.startAreaFallback(scene.areaHold);
    scene.areaHold = { key: 'other', regional: false };
    scene.g = { s: { area: 'island' }, c: { areas: {} } };
    legacy.resolve(true);
    await Promise.resolve();
    expect(scene.legacyRefreshPending).not.toBe(true);
    scene.areaStreaming.destroy();
  });

  it('marks an actual failed release and clears it only after a fully prepared adoption', async () => {
    const { scene } = setup();
    const repair = pending();
    state.prepare.mockReturnValue(repair.handle);
    scene.finishAreaHandoff(false);
    expect(scene.areaPresentedFallback).toBe(true);
    const complete = pending();
    scene.areaStreaming.prepare('ready', () => complete.handle, true);
    complete.resolve(true);
    await Promise.resolve();
    scene.areaHold = { key: 'ready', regional: false };
    scene.finishAreaHandoff(true);
    expect(scene.areaPresentedFallback).toBe(false);
    scene.areaStreaming.destroy();
  });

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
