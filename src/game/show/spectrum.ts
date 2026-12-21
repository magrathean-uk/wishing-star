import type { ConcertClock } from '../../core/concert.ts';

interface Meter {
  node: AnalyserNode;
  bins: Uint8Array<ArrayBuffer>;
  at: number;
}

// Keep browser resources out of simulation state. One tap on the song
// fader, upstream of the volume controls. It never feeds the speakers.
const meters = new WeakMap<ConcertClock, Meter>();

export function meterSong(clock: ConcertClock, fader: GainNode) {
  try {
    const node = fader.context.createAnalyser();
    node.fftSize = 512;
    node.minDecibels = -78;
    node.maxDecibels = -15;
    node.smoothingTimeConstant = 0.72;
    fader.connect(node);
    meters.set(clock, { node, bins: new Uint8Array(node.frequencyBinCount), at: -1 });
  } catch {
    // Optional lighting. Playback can continue without an analyser.
  }
}

export function clearMeter(clock: ConcertClock) {
  // The old fader disconnects its outputs as soon as its fade ends.
  meters.delete(clock);
}

export function spectrum(clock: ConcertClock) {
  const meter = meters.get(clock);
  if (!meter) return;
  const { node, bins } = meter;
  const now = node.context.currentTime;
  if (now - meter.at >= 1 / 32) {
    try {
      node.getByteFrequencyData(bins);
      meter.at = now;
    } catch {
      clearMeter(clock);
      return;
    }
  }
  return bins;
}
