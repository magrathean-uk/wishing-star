// Only the eight terrain maps use these optional 4x4 blocks.
// Keep the order stable in the preview tag and in the offline launcher.
export const surfaceKeys = [
  'blockgrass',
  'blockgrass_snow',
  'darkgrass',
  'wilds',
  'ground',
  'materials',
  'foliage',
  'hedge',
] as const;
export type SurfaceKey = (typeof surfaceKeys)[number];
export function surfaceSize(key: SurfaceKey) {
  if (key === 'hedge') return 768;
  return key === 'blockgrass' || key === 'blockgrass_snow' || key === 'darkgrass' ? 512 : 1254;
}
/** A preview names the maps by 12 characters of their checksum. The hosted game keeps all artwork by the whole one. */
export function surfacePaths(content: string): string[] {
  const tags = content.split(' ');
  if (tags.length !== surfaceKeys.length) return [];
  if (tags.every((hash) => /^[0-9a-f]{64}$/.test(hash))) return tags.map((hash) => `assets/immutable/${hash}.ktx`);
  if (!tags.every((hash) => /^[0-9a-f]{12}$/.test(hash))) return [];
  return tags.map((hash, i) => 'assets/terrain-' + i + '-' + hash + '.ktx');
}

// Strict KTX 1 reader for this one format. Only expose complete images
// and check every byte range before handing it to the WebGL driver.
export function readSurface(key: SurfaceKey, buffer: ArrayBuffer) {
  const size = surfaceSize(key);
  if (buffer.byteLength < 64) return;
  const n = 1 + Math.floor(Math.log2(size));
  const view = new DataView(buffer);
  const header = [0x58544bab, 0xbb313120, 0x0a1a0a0d, 0x04030201, 0, 1, 0, 0x93d0, 0x1908, size, size, 0, 0, 1, n, 0];
  if (header.some((value, i) => view.getUint32(i * 4, true) !== value)) return;
  let at = 64;
  const levels = [];
  for (let i = 0; i < n; i++) {
    const w = size >> i;
    const bytes = Math.ceil(w / 4) ** 2 * 16;
    if (at + 4 + bytes > buffer.byteLength || view.getUint32(at, true) !== bytes) return;
    levels.push({ width: w, height: w, data: new Uint8Array(buffer, at + 4, bytes) });
    at += 4 + bytes;
  }
  return at === buffer.byteLength ? levels : undefined;
}
