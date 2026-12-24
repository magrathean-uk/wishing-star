// One compact collection of isolated acoustic notes. The score owns all pitches,
// timing, dynamics and layer decisions. A register change just picks a closer take.
import { decode, leadingPadding } from './decodeAudio.ts';
import index from './instrumentIndex.json';
import url from './instruments.mp3?url';
import type { Curve, Voice } from './music.ts';

export type Instrument = keyof typeof index.clips;
const winds = new Set(['bay', 'gum', 'forest', 'greenhouse', 'lighthouse', 'lookout', 'windmill', 'lighthouse_top']);
const reeds = new Set(['square', 'peppa', 'heeler', 'village', 'post', 'school', 'day']);
const bowed = new Set(['treasure', 'valley', 'hall', 'festive', 'concert', 'finale']);

export function instrumentFor(id: string, voice: Pick<Voice, 'name' | 'env'>, hz: number): Instrument {
  switch (voice.name) {
    case 'bass':
    case 'v1':
      if (voice.env === 'organ' || id === 'sneak' || id === 'square' || id === 'cafe')
        return hz < 150 ? 'bass' : 'pizz';
      return hz < 204 ? 'cello' : 'strings';
    case 'harm':
      if (voice.env === 'pad') return 'strings';
      if (voice.env === 'soft') return 'piano';
      if (id === 'home' || id === 'bay' || id === 'forest') return hz < 345 ? 'harp' : 'lyre';
      return hz < 300 ? 'guitar' : 'lyre';
    case 'counter':
      return hz < 370 ? 'strings' : 'viola';
    case 'air':
      return 'highFlute';
    case 'tick':
      return 'marimba';
    case 'bell':
    case 'v2':
      return hz < 825 ? 'chime' : 'celesta';
  }
  if (id.endsWith('_night') || id.endsWith('_in') || id === 'night' || id === 'nook' || id === 'cottage') return 'felt';
  if (id === 'sneak') return 'pizz';
  if (id === 'mini' || id === 'workshop') return 'marimba';
  if (voice.env === 'pluck' || id === 'grotto') return hz < 340 ? 'harp' : 'lyre';
  if (voice.env === 'bell') return hz < 500 ? 'grand' : 'chime';
  if (winds.has(id)) return hz < 645 ? 'flute' : 'highFlute';
  if (reeds.has(id)) return 'clarinet';
  if (bowed.has(id)) return hz < 420 ? 'viola' : 'violin';
  return hz < 490 ? 'piano' : 'grand';
}

export class InstrumentBank {
  private buffer?: AudioBuffer;
  private offset = 0;
  private readonly ctx: BaseAudioContext;
  readonly loaded: Promise<boolean>;
  loading = false;

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    this.loading = typeof ctx.decodeAudioData === 'function' && typeof fetch === 'function';
    this.loaded = this.loading ? this.load() : Promise.resolve(false);
  }

  get ready(): boolean {
    return this.buffer !== undefined;
  }

  private async load(): Promise<boolean> {
    try {
      const response = await fetch(url);
      if (!response.ok) return false;
      const buffer = await decode(this.ctx, await response.arrayBuffer());
      const duration = index.samples / index.rate;
      if (Math.abs(buffer.duration - duration) > 0.1 || buffer.numberOfChannels !== 1) return false;
      this.offset = leadingPadding(buffer, duration, index.onset / index.rate, 0.01);
      this.buffer = buffer;
      return true;
    } catch {
      // Leave the score running through the original player on a network or decoder failure.
      return false;
    } finally {
      this.loading = false;
    }
  }

  play(instrument: Instrument, frequency: number, curve: Curve, end: number, out: AudioNode) {
    if (!this.buffer) return;
    const clip = index.clips[instrument];
    const start = this.offset + clip.start / index.rate;
    const at = curve[0]![0];
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffer;
    source.playbackRate.value = frequency / clip.hz;
    if (clip.loopEnd) {
      // Sustained strings and winds have a phase-matched crossfade baked into the recording.
      source.loop = true;
      source.loopStart = start + clip.loopStart / index.rate;
      source.loopEnd = start + clip.loopEnd / index.rate;
    }
    const gain = this.ctx.createGain();
    const level = gain.gain;
    for (const [time, value, how] of curve) {
      // The recording already contains the natural decay of the hammer or pluck.
      const amplitude = value * clip.gain;
      if (how === 'set') level.setValueAtTime(amplitude, time);
      else if (how === 'lin') level.linearRampToValueAtTime(amplitude, time);
      else {
        const peak = curve[1]![1];
        level.exponentialRampToValueAtTime(clip.gain * (source.loop ? value : Math.sqrt(peak * value)), time);
      }
    }
    source.connect(gain).connect(out);
    if (source.loop) source.start(at, start);
    else source.start(at, start, clip.length / index.rate);
    // Some WebKit versions treat stop() as overriding the start duration.
    // Never let a transposed short take reach its neighbour in the bank.
    const naturalEnd = at + clip.length / index.rate / source.playbackRate.value;
    source.stop(source.loop ? end : Math.min(end, naturalEnd));
    return { source, gain };
  }
}
