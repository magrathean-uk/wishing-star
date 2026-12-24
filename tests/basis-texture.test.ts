import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  basisDimensions,
  loadBasisTexture,
  MAX_BASIS_INPUT,
  supportsS3tc,
} from '../tools/art/compression-probe/basisTexture.ts';

function header(width = 512, height = 256): Uint8Array {
  const bytes = new Uint8Array(80);
  bytes.set([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(20, width, true);
  view.setUint32(24, height, true);
  view.setUint32(36, 1, true);
  view.setUint32(40, 1, true);
  return bytes;
}

describe('experimental Basis input', () => {
  it('accepts one bounded 2D image and reads dimensions', () => {
    expect(basisDimensions(header())).toEqual({ width: 512, height: 256 });
  });

  it('rejects invalid headers, oversized payloads and unsupported texture layouts', () => {
    expect(basisDimensions(new Uint8Array(79))).toBeNull();
    expect(basisDimensions(new Uint8Array(MAX_BASIS_INPUT + 1))).toBeNull();
    expect(basisDimensions(header(2049, 32))).toBeNull();
    for (const offset of [28, 32, 36, 40]) {
      const bytes = header();
      new DataView(bytes.buffer).setUint32(offset, 2, true);
      expect(basisDimensions(bytes)).toBeNull();
    }
  });

  it('chooses compression only when the renderer exposes S3TC', () => {
    expect(supportsS3tc({ getExtension: () => null })).toBe(false);
    expect(
      supportsS3tc({ getExtension: (name: string) => (name === 'WEBGL_compressed_texture_s3tc' ? {} : null) }),
    ).toBe(true);
  });
});

afterEach(() => vi.unstubAllGlobals());

describe('experimental PNG fallback', () => {
  it('loads PNG when the renderer lacks block compression', async () => {
    vi.stubGlobal('location', new URL('http://localhost/game/'));
    const fetcher = vi.fn(async (_url: string) => new Response(new Blob(['png']), { status: 200 }));
    const bitmap = { width: 1, height: 1 };
    vi.stubGlobal('fetch', fetcher);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => bitmap),
    );
    const result = await loadBasisTexture({
      gl: { getExtension: () => null },
      ktxUrl: 'test.ktx2',
      pngUrl: 'test.png',
      transcoderJsUrl: 'basis.js',
      transcoderWasmUrl: 'basis.wasm',
      alpha: false,
    });
    expect(result).toEqual({ kind: 'png', bitmap });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[0]).toBe('http://localhost/game/test.png');
  });

  it('rejects a malformed KTX2 before creating a worker', async () => {
    vi.stubGlobal('location', new URL('http://localhost/game/'));
    const fetcher = vi.fn(async (url: string) =>
      url.endsWith('.ktx2') ? new Response(new Uint8Array(80)) : new Response(new Blob(['png'])),
    );
    vi.stubGlobal('fetch', fetcher);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 1, height: 1 })),
    );
    const worker = vi.fn();
    vi.stubGlobal('Worker', worker);
    const result = await loadBasisTexture({
      gl: { getExtension: () => ({}) },
      ktxUrl: 'test.ktx2',
      pngUrl: 'test.png',
      transcoderJsUrl: 'basis.js',
      transcoderWasmUrl: 'basis.wasm',
      alpha: false,
    });
    expect(result.kind).toBe('png');
    expect(worker).not.toHaveBeenCalled();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

describe('experimental worker lifecycle', () => {
  it('accepts one correctly sized block result and terminates the worker', async () => {
    vi.stubGlobal('location', new URL('http://localhost/game/'));
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(header().buffer as ArrayBuffer)),
    );
    let terminated = false;
    class FakeWorker {
      onerror: (() => void) | null = null;
      onmessage: ((event: { data: unknown }) => void) | null = null;
      postMessage() {
        queueMicrotask(() =>
          this.onmessage?.({ data: { width: 512, height: 256, alpha: false, blocks: new ArrayBuffer(65536) } }),
        );
      }
      terminate() {
        terminated = true;
      }
    }
    vi.stubGlobal('Worker', FakeWorker);
    const result = await loadBasisTexture({
      gl: { getExtension: () => ({}) },
      ktxUrl: 'test.ktx2',
      pngUrl: 'test.png',
      transcoderJsUrl: 'basis.js',
      transcoderWasmUrl: 'basis.wasm',
      alpha: false,
    });
    expect(result.kind).toBe('compressed');
    expect(result.kind === 'compressed' && result.blocks.byteLength).toBe(65536);
    expect(terminated).toBe(true);
  });
});
