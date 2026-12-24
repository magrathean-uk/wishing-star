// Make a single-mip KTX1 file from ImageMagick's BC1/BC3 DDS output.
// Usage: node tools/art/compression-probe/encode.ts <input> <bc1|bc3> <output-directory>
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const [inputArg, format, outputArg] = process.argv.slice(2);
if (!inputArg || !outputArg || (format !== 'bc1' && format !== 'bc3')) {
  throw new Error('Usage: encode.ts <input> <bc1|bc3> <output-directory>');
}
const input = resolve(inputArg);
const output = resolve(outputArg);
mkdirSync(output, { recursive: true });
const name = basename(input).replace(/\.[^.]+$/, '');
const png = join(output, name + '.png');
const webp = join(output, name + '.webp');
const dds = join(tmpdir(), `wishing-star-${process.pid}-${name}.dds`);
const compression = format === 'bc1' ? 'dxt1' : 'dxt5';
try {
  // Use a 256px sample divisible by four. BC1 uses an opaque composite; BC3 preserves alpha.
  const transform = [input, '-crop', '256x256+0+0', '+repage'];
  if (format === 'bc1') transform.push('-background', '#789067', '-alpha', 'remove', '-alpha', 'off');
  execFileSync('magick', [...transform, png]);
  execFileSync('magick', [png, '-quality', '90', webp]);
  // Phaser 4 turns other pictures over as it uploads them, but WebGL cannot turn compressed blocks.
  execFileSync('magick', [png, '-flip', '-define', `dds:compression=${compression}`, dds]);
  const source = readFileSync(dds);
  if (source.subarray(0, 4).toString() !== 'DDS ' || source.subarray(84, 88).toString() !== compression.toUpperCase()) {
    throw new Error('ImageMagick did not return the requested DDS compression');
  }
  const height = source.readUInt32LE(12);
  const width = source.readUInt32LE(16);
  if (width % 4 || height % 4 || width === 0 || height === 0) throw new Error('Unexpected sample dimensions');
  const bytes = (width / 4) * (height / 4) * (format === 'bc1' ? 8 : 16);
  const data = source.subarray(128, 128 + bytes);
  if (data.length !== bytes) throw new Error('Truncated DDS base mip');
  const header = Buffer.alloc(68);
  Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x31, 0x31, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]).copy(header);
  const words = [
    0x04030201,
    0,
    1,
    0,
    format === 'bc1' ? 0x83f0 : 0x83f3,
    format === 'bc1' ? 0x1907 : 0x1908,
    width,
    height,
    0,
    0,
    1,
    1,
    0,
    bytes,
  ];
  words.forEach((value, index) => header.writeUInt32LE(value, 12 + index * 4));
  const ktx = join(output, name + '.ktx');
  writeFileSync(ktx, Buffer.concat([header, data]));
  console.log(
    JSON.stringify({
      format,
      width,
      height,
      source: statSync(input).size,
      png: statSync(png).size,
      webp: statSync(webp).size,
      ktx: statSync(ktx).size,
      gpuBytes: bytes,
    }),
  );
} finally {
  try {
    const { unlinkSync } = await import('node:fs');
    unlinkSync(dds);
  } catch {}
}
