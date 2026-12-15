import { afterEach, describe, expect, it, vi } from 'vitest';

const { worldFrame } = vi.hoisted(() => ({
  worldFrame: vi.fn((_scene: unknown, name: string) => ({ key: 'objects-3', frame: name as string | undefined })),
}));
vi.mock('../src/game/assets.ts', () => ({ worldFrame }));
const { RailwayView, railSource } = await import('../src/game/world/railway.ts');

describe('railway textures on different drawing buffers', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('translates logical atlas cuts into physical source coordinates', () => {
    const frame = { cutX: 10, cutY: 20, cutWidth: 90, cutHeight: 96, source: { width: 1024, image: { width: 2048 } } };
    expect(railSource(frame)).toEqual({ scale: 2, x: 20, y: 40, width: 180, height: 192 });
    frame.source.image.width = 1024;
    expect(railSource(frame)).toEqual({ scale: 1, x: 10, y: 20, width: 90, height: 96 });
  });

  it('switches the curve to match the current source and reuses each generated texture', () => {
    const drawImage = vi.fn();
    let canvasSize = 0;
    vi.stubGlobal('document', {
      createElement: () => ({
        set width(w: number) {
          canvasSize = w;
        },
        set height(_h: number) {},
        getContext: () => ({
          drawImage,
          getImageData: () => ({ data: new Uint8ClampedArray(canvasSize * canvasSize * 4) }),
        }),
      }),
    });
    const frame = { cutX: 10, cutY: 20, cutWidth: 90, cutHeight: 96, source: { width: 2048, image: { width: 2048 } } };
    const made = new Map<string, number>();
    const textures = {
      exists: (key: string) => key === 'objects-3' || made.has(key),
      get: () => ({ has: () => true }),
      getFrame: () => frame,
      createCanvas: (key: string, w: number) => {
        made.set(key, w);
        return {
          getContext: () => ({
            createImageData: () => ({ data: new Uint8ClampedArray(w * w * 4) }),
            putImageData() {},
          }),
          refresh() {},
        };
      },
    };
    const view = new RailwayView({ textures } as never, {} as never) as any;
    view.syncRailBend();
    expect(view.bendKey).toBe('rail_bend');
    expect(made.get('rail_bend')).toBe(96);
    expect(drawImage.mock.calls[0]!.slice(1, 5)).toEqual([10, 20, 90, 96]);

    view.laid = true;
    frame.source = { width: 1024, image: { width: 2048 } };
    view.syncRailBend();
    expect(view.bendKey).toBe('rail_bend_hd');
    expect(view.laid).toBe(false);
    expect(made.get('rail_bend_hd')).toBe(192);
    expect(drawImage.mock.calls[1]!.slice(1, 5)).toEqual([20, 40, 180, 192]);

    frame.source = { width: 2048, image: { width: 2048 } };
    view.syncRailBend();
    expect(view.bendKey).toBe('rail_bend');
    expect(drawImage).toHaveBeenCalledTimes(2);
  });

  it('uses the resident streamed frame and waits for real art instead of a stand-in', () => {
    const textures = { get: vi.fn(() => ({ has: () => true })) };
    const view = new RailwayView({ textures } as never, {} as never) as any;
    worldFrame.mockReturnValueOnce({ key: 'cohort-rail', frame: 'rail' });
    expect(view.picturePage('rail')).toBe('cohort-rail');
    worldFrame.mockReturnValueOnce({ key: 'placeholder', frame: undefined });
    expect(view.picturePage('rail')).toBeUndefined();
  });
});
