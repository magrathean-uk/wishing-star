// One compact collection of isolated acoustic notes. The score owns all pitches,
// timing, dynamics and layer decisions. A register change just picks a closer take.
import { decode, inTime, leadingPadding } from './decodeAudio.ts';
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

/** The recording that rings longer, for a held note that would outlast its own. */
const LONGER: Partial<Record<Instrument, Instrument>> = { felt: 'piano', chime: 'celesta' };

/** How long a struck or plucked recording rings at this pitch, in seconds. */
export function ringing(instrument: Instrument, frequency: number): number {
  const clip = index.clips[instrument];
  return ((clip.length / index.rate) * clip.hz) / frequency;
}

export function takeFor(instrument: Instrument, frequency: number, seconds: number): Instrument {
  const longer = LONGER[instrument];
  if (!longer || ringing(instrument, frequency) >= seconds - 0.05) return instrument;
  return ringing(longer, frequency) > ringing(instrument, frequency) ? longer : instrument;
}

/** How long one download may take, in milliseconds, before a later tune may ask again. */
export const DEADLINE = 30000;

export class InstrumentBank {
  private buffer?: AudioBuffer;
  private offset = 0;
  private readonly ctx: BaseAudioContext;
  loaded: Promise<boolean>;
  loading = false;
  private tries = 1;
  private readonly able: boolean;

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    this.able = typeof ctx.decodeAudioData === 'function' && typeof fetch === 'function';
    this.loading = this.able;
    this.loaded = this.able ? this.load() : Promise.resolve(false);
  }

  /** Ask again after a failed download, a few times at most. The player calls this when the tune changes. */
  retry(): void {
    if (!this.able || this.buffer || this.loading || this.tries >= 5) return;
    this.tries++;
    this.loading = true;
    this.loaded = this.load();
  }

  get ready(): boolean {
    return this.buffer !== undefined;
  }

  private async fetched(): Promise<AudioBuffer> {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Instruments unavailable');
    return decode(this.ctx, await response.arrayBuffer());
  }

  private async load(): Promise<boolean> {
    try {
      const buffer = await inTime(this.fetched(), DEADLINE);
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
    const at = curve[0]![0];
    const clip = index.clips[takeFor(instrument, frequency, end - at)];
    const start = this.offset + clip.start / index.rate;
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
