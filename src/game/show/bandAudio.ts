// Playback on the game's existing music bus. Never open an HTML media
// player, ask for a second audio gesture, or bypass the family volume.
import { type ConcertClock, setList, songLength } from '../../core/concert.ts';
import { album } from './album.ts';
import { clearMeter, meterSong } from './spectrum.ts';

async function load(ctx: BaseAudioContext, song: number, signal: AbortSignal): Promise<AudioBuffer> {
  const url = album()[song];
  if (!url) throw Error('No local concert');
  const response = await fetch(url, { signal, redirect: 'error', credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) throw Error('Missing concert track');
  const data = await response.arrayBuffer();
  if (signal.aborted) throw Error('Show ended');
  const audio = await ctx.decodeAudioData(data);
  if (audio.duration < setList[song]!.end - 0.025 || audio.duration > setList[song]!.end + 30)
    throw Error('Wrong concert track');
  return audio;
}
interface Live {
  clock: ConcertClock;
  source: AudioBufferSourceNode;
  fader: GainNode;
  start: number;
  song: number;
}

interface Track {
  cancel: AbortController;
  audio?: AudioBuffer;
  /** After a failure: how long to leave it, and when that is over (ms). */
  wait: number;
  retryAt?: number;
}
const FIRST_WAIT = 5000;
const LONGEST_WAIT = 60_000;

export class BandAudio {
  private readonly ctx: BaseAudioContext;
  private readonly out: AudioNode;
  private readonly decode: typeof load;
  private readonly tracks = new Map<number, Track>();
  private live?: Live;

  constructor(ctx: BaseAudioContext, out: AudioNode, decode = load) {
    this.ctx = ctx;
    this.out = out;
    this.decode = decode;
  }

  prepare(song: number): void {
    if (!setList[song]) return;
    const old = this.tracks.get(song);
    if (old && (old.retryAt === undefined || Date.now() < old.retryAt)) return;
    const slot: Track = {
      cancel: new AbortController(),
      wait: old ? Math.min(old.wait * 2, LONGEST_WAIT) : FIRST_WAIT,
    };
    this.tracks.set(song, slot);
    void this.decode(this.ctx, song, slot.cancel.signal)
      .then((audio) => {
        if (!slot.cancel.signal.aborted) slot.audio = audio;
      })
      .catch(() => {
        // The exit button always works, including on a lost network. Ask again after
        // the wait. It grows, because a song that can never play is a large download.
        if (!slot.cancel.signal.aborted) slot.retryAt = Date.now() + slot.wait;
      });
  }

  pause() {
    const old = this.live;
    if (!old) return;
    this.live = undefined;
    clearMeter(old.clock);
    const now = this.ctx.currentTime;
    old.fader.gain.cancelScheduledValues(now);
    old.fader.gain.setTargetAtTime(0, now, 0.029);
    old.source.stop(now + 0.16);
  }

  /** Start at the current beat even after a late download, a hidden tab, or a call on iPad. */
  sync(clock: ConcertClock): boolean {
    const { song, ticks } = clock,
      t = ticks / 60;
    const duration = songLength(setList[song]!);
    if (this.live && (this.live.song !== song || this.live.clock !== clock)) this.pause();
    // Keep only this track plus a short lead-in for the next one.
    const coming = t > duration - 6 ? (song + 1) % setList.length : song;
    for (const [i, slot] of this.tracks) {
      if (i === song || i === coming) continue;
      slot.cancel.abort();
      this.tracks.delete(i);
    }
    this.prepare(song);
    if (coming !== song) this.prepare(coming);
    const audio = this.tracks.get(song)?.audio;
    const delay = (clock.countIn ?? 0) / 60;
    if (delay > 0.1) {
      this.pause();
      return true;
    }
    if (!audio || this.ctx.state !== 'running') return delay > 0;
    const now = this.ctx.currentTime;
    if (this.live) {
      const played = now - this.live.start,
        lag = played - t;
      if (Math.abs(lag) < 0.225) return true;
      // A slow frame drops steps, not sound. Bring the dancers up to the song
      // instead of repeating beats. The last tick is left for the song change.
      // After a longer absence, cue the song where the show stopped, as below.
      if (lag > 0 && lag < 2) {
        clock.ticks = Math.min(Math.round(played * 60), Math.round(duration * 60) - 1);
        clock.countIn = 0;
        return true;
      }
    }
    if (t >= audio.duration - 0.08) return !!this.live;
    this.pause();
    const source = this.ctx.createBufferSource(),
      fader = this.ctx.createGain();
    source.buffer = audio;
    fader.gain.value = 0;
    const cue = setList[song]!;
    fader.gain.setTargetAtTime(cue.gain, now + delay, 0.014);
    fader.gain.setTargetAtTime(0, now + delay + duration - t - 0.071, 0.013);
    source.connect(fader).connect(this.out);
    source.onended = () => {
      source.disconnect();
      fader.disconnect();
      source.onended = null;
    };
    source.start(now + delay, cue.start + t, duration - t);
    meterSong(clock, fader);
    this.live = { clock, song, source, fader, start: now + delay - t };
    return true;
  }

  dispose(): void {
    this.pause();
    for (const entry of this.tracks.values()) entry.cancel.abort();
    this.tracks.clear();
  }
}
