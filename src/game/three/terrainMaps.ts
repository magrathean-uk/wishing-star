import * as T from 'three';
import { readSurface, surfaceKeys, surfacePaths, surfaceSize, type SurfaceKey } from './terrainCompression.ts';

export type CompressedMaps = Partial<Record<SurfaceKey, T.CompressedTexture>>;

function pack() {
  // A speed check opens its bundled visits as same-origin blob frames.
  // They use the surrounding page's assets and never a hard-coded host.
  const page = location.protocol === 'blob:' ? window.frameElement?.ownerDocument : document;
  if (!page || !/^https?:$/.test(page.location.protocol)) return [];
  const content = page.head.querySelector<HTMLMetaElement>('meta[name="star-terrain"]')?.content;
  return content ? surfacePaths(content).map((path) => new URL(path, page.location.href)) : [];
}

export async function compressedMaps(gl: WebGL2RenderingContext, signal: AbortSignal): Promise<CompressedMaps> {
  const maps: CompressedMaps = {};
  const urls = pack();
  if (!urls.length || signal.aborted || gl.isContextLost()) return maps;
  const ext = gl.getExtension('WEBGL_compressed_texture_astc');
  if (!ext?.getSupportedProfiles().includes('ldr')) return maps;
  const supported: Uint32Array = gl.getParameter(gl.COMPRESSED_TEXTURE_FORMATS);
  if (!supported?.includes(ext.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR)) return maps;
  await Promise.all(
    urls.map(async (url, i) => {
      const key = surfaceKeys[i]!;
      try {
        const response = await fetch(url, { signal, mode: 'same-origin', redirect: 'error' });
        if (!response.ok || Number(response.headers.get('content-length')) > 3 * 1024 * 1024) return;
        const levels = readSurface(key, await response.arrayBuffer());
        if (!levels || signal.aborted) return;
        const size = surfaceSize(key);
        const tex = new T.CompressedTexture(levels, size, size, T.RGBA_ASTC_4x4_Format);
        tex.colorSpace = T.SRGBColorSpace;
        tex.anisotropy = 4;
        tex.needsUpdate = true;
        maps[key] = tex;
      } catch {
        // This single texture will use its normal PNG or WebP instead.
      }
    }),
  );
  return maps;
}
