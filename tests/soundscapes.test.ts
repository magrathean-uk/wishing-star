import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BEDS } from '../src/game/ambience.ts';
import { joinLoop, soundscapeUrl } from '../src/game/soundscapes.ts';

describe('Regional soundscapes', () => {
  const ffmpeg = process.env.FFMPEG ?? 'ffmpeg';
  const directory = join(import.meta.dirname, '../src/game/soundscapes');
  const files = readdirSync(directory).filter((name) => name.endsWith('.mp3'));
  // Check floating point samples *after* encoding. Short transients can overshoot
  // full scale on decode even when the source waveform had room to spare.
  it.skipIf(spawnSync(ffmpeg, ['-version']).status !== 0).each(files)(
    'keeps headroom in both decoded channels of %s',
    (name) => {
      const decoded = spawnSync(ffmpeg, ['-v', 'error', '-i', join(directory, name), '-f', 'f32le', '-'], {
        maxBuffer: 8 * 1024 * 1024,
      });
      expect(decoded.status).toBe(0);
      const samples = new Float32Array(decoded.stdout.buffer, decoded.stdout.byteOffset, decoded.stdout.byteLength / 4);
      expect(samples.length).toBe(12 * 48000 * 2);
      for (let ch = 0; ch < 2; ch++) {
        let peak = 0;
        for (let i = ch; i < samples.length; i += 2) peak = Math.max(peak, Math.abs(samples[i]!));
        expect(peak).toBeGreaterThan(0.01);
        expect(peak).toBeLessThan(0.89);
      }
    },
  );

  it('has recordings for every region and keeps distinct coast and inland nights', () => {
    for (const id of Object.keys(BEDS)) expect(soundscapeUrl(id), id).toBeTruthy();
    expect(soundscapeUrl('meadow_night')).not.toBe(soundscapeUrl('waves_night'));
    expect(soundscapeUrl('meadow_night')).not.toBe(soundscapeUrl('meadow'));
    expect(soundscapeUrl('hall')).toBe(soundscapeUrl('mine'));
  });
  it.each([44100, 48000])('wraps both channels at adjacent samples inside decoder padding at %i Hz', (sampleRate) => {
    const length = 3 * sampleRate;
    const channels = [1, -1].map((sign) => Float32Array.from({ length }, (_, i) => (sign * i) / length));
    const [a, b] = joinLoop({
      length,
      sampleRate,
      numberOfChannels: 2,
      getChannelData: (i: number) => channels[i]!,
    } as AudioBuffer);
    for (const d of channels) {
      const start = Math.round(a * sampleRate),
        end = Math.round(b * sampleRate);
      expect(start).toBeGreaterThan(sampleRate);
      expect(end).toBeLessThan(length);
      expect(Math.abs(d[start]! - d[end - 1]!)).toBeCloseTo(1 / length, 6);
      expect(d.every(Number.isFinite)).toBe(true);
    }
  });
});
