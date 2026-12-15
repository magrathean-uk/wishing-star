// Sound made in code (no downloaded media): ZzFX effects through Phaser's audio context, looping tunes that
// cross-fade from place to place (musicplayer.ts) and a bed of region ambience under them (ambience.ts).
//
// The mix (D184): music and ambience each pass a duck before their volume, so dialogue, cutscenes, menus and
// mini-games can lower them smoothly without touching the player's settings. Ambience follows the sound setting.
import type Phaser from 'phaser';
import { ZZFX } from 'zzfx';
import { AMB_DWELL, AMB_FADE, AmbiencePlayer, bedFor } from './ambience.ts';
import { barNotes, hz, MUSIC, shape } from './music.ts';
import { DWELL, FADE_PLACE, FADE_SCENE, MusicPlayer } from './musicplayer.ts';
import { SFX, VARIANTS } from './sfx.ts';

/** seconds in one place before the full layer of its tune comes in */
export const STAY = 30;
/** ambience level against the sound setting */
const AMB_LEVEL = 0.9;
/** [music, ambience] ducks for each mode of play; a mode not named here plays both at full */
export const DUCKS: Record<string, [number, number]> = {
  talk: [0.55, 0.55],
  card: [0.6, 0.55],
  cut: [0.6, 0.5],
  mini: [1, 0.25],
  menu: [0.7, 0.5],
  /** a scene that reports no mode (the title, the hero picker, the meeting place) has no ambience */
  none: [1, 0],
};

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicGain: GainNode | null = null;
let sfxGain: GainNode | null = null;
let ambGain: GainNode | null = null;
let musicDuck: GainNode | null = null;
let ambDuck: GainNode | null = null;
let amb: AmbiencePlayer | null = null;
let duckKey = '';
let snowNow: (() => boolean) | null = null;
/** the place's tune as last asked, and when it last changed (for the full layer) */
let placeId = '';
let placeSince = 0;
/** a stinger is playing until then: the music ducks under it */
let stingUntil = 0;
/** Coalesce cues from one game step, and let an earlier stinger finish before the next begins. */
let pendingStinger: 'place' | 'quest' | null = null;
let musicAudible = false;
/** the last take of each varied sound, so the same take never plays twice running */
const lastTake = new Map<string, string>();
const buffers = new Map<string, AudioBuffer>();
let lastPlay = new Map<string, number>();
let player: MusicPlayer | null = null;
let override = false;
let placeTune: (() => string) | null = null;
let frame = 0;
/** a tune asked for before the sound woke up */
let early = '';

export const Sound = {
  init(scene: Phaser.Scene): void {
    if (ctx) return;
    const mgr = scene.sound as Phaser.Sound.WebAudioSoundManager;
    ctx = mgr.context ?? new AudioContext();
    master = ctx.createGain();
    musicGain = ctx.createGain();
    sfxGain = ctx.createGain();
    ambGain = ctx.createGain();
    musicDuck = ctx.createGain();
    ambDuck = ctx.createGain();
    musicDuck.connect(musicGain).connect(master);
    ambDuck.connect(ambGain).connect(master);
    sfxGain.connect(master);
    master.connect(ctx.destination);
    Sound.volumes(0.6, 0.8);
    lastPlay = new Map();
    player = new MusicPlayer(ctx, musicDuck);
    amb = new AmbiencePlayer(ctx, ambDuck);
    if (early) player.want(early, FADE_SCENE, 0);
  },
  /** Browsers keep audio asleep until a key is pressed. */
  wake(): void {
    if (ctx && ctx.state === 'suspended') void ctx.resume();
  },
  volumes(music: number, sound: number): void {
    if (!ctx || !musicGain || !sfxGain) return;
    musicAudible = music > 0;
    if (!musicAudible) pendingStinger = null;
    musicGain.gain.setTargetAtTime(music * 0.5, ctx.currentTime, 0.1);
    sfxGain.gain.setTargetAtTime(sound, ctx.currentTime, 0.05);
    ambGain?.gain.setTargetAtTime(sound * AMB_LEVEL, ctx.currentTime, 0.1);
  },
  mute(on: boolean): void {
    if (ctx && master) master.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.05);
  },
  sfx(id: string, vol = 1, pan = 0, rate = 1): void {
    if (!ctx || !sfxGain || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - (lastPlay.get(id) ?? -1) < 0.045) return;
    if (!SFX[id]) return;
    // Quest completion emits a composed stinger and a fanfare in the same game step.
    if (id === 'fanfare' && pendingStinger === 'quest') return;
    lastPlay.set(id, now);
    play(take(id), now, vol * (0.9 + Math.random() * 0.2), pan, rate * (0.96 + Math.random() * 0.08));
  },
  /** One recipe played as a quick run of notes (semitones up from its own pitch): jingles, counts, chimes. */
  arp(id: string, semis: readonly number[], gap = 0.08, vol = 1): void {
    if (!ctx || !sfxGain || ctx.state !== 'running' || !SFX[id]) return;
    const now = ctx.currentTime;
    for (let i = 0; i < semis.length; i++) play(id, now + i * gap, vol, 0, 2 ** (semis[i]! / 12));
  },
  /**
   * Play this tune now, over whatever the place plays (a cutscene, a mini-game, the title, the jukebox): a short
   * cross-fade. '' is silence. The place's own tune comes back with place().
   */
  music(id: string): void {
    override = true;
    if (player) player.fresh = 1;
    want(id, FADE_SCENE, 0);
  },
  /**
   * Follow the place: `tune` names the tune for where she stands now and is asked again every few frames, so the
   * music changes at region borders (after DWELL seconds there) with a slow cross-fade.
   */
  /** Whether the ground where she stands is snowy (outdoors in winter): its ambience is wind and snow. */
  snowy(snow: () => boolean): void {
    snowNow = snow;
  },
  place(tune: () => string, fade = FADE_PLACE): void {
    override = false;
    placeTune = tune;
    const id = tune();
    if (player) player.fresh = 0;
    want(id, fade, 0);
    amb?.want(bedFor(id, { snow: snowNow?.() }), AMB_FADE, 0);
  },
  /**
   * Call every frame: follows the place, schedules the tunes a bar ahead of the audio clock and sets the ducks.
   * `mode` is the play mode (talk, cut, mini...), left out by scenes that have no world (no ambience there).
   */
  update(mode?: string, menu = false): void {
    if (!ctx || !player || !amb || ctx.state !== 'running') return;
    frame++;
    const now = ctx.currentTime;
    if (!override && placeTune && frame % 6 === 0) {
      const id = placeTune();
      player.want(id, FADE_PLACE, DWELL);
      amb.want(mode === undefined ? '' : bedFor(id, { snow: snowNow?.() }), AMB_FADE, AMB_DWELL);
    } else if (mode === undefined && frame % 6 === 0) amb.want('', AMB_FADE, 0);
    // the full layer comes in once she has stayed in one place a while
    if (player.target !== placeId) {
      placeId = player.target;
      placeSince = now;
    } else if (!override && player.level() === 0 && now - placeSince >= STAY) player.layer(1);
    player.tick();
    amb.tick();
    // If a fanfare happened first in this frame, let it finish before the queued cue.
    if (pendingStinger && now >= stingUntil && now - (lastPlay.get('fanfare') ?? -Infinity) >= 1) {
      const kind = pendingStinger;
      pendingStinger = null;
      stinger(kind);
    }
    duck(mode === undefined ? 'none' : menu ? 'menu' : mode, now);
  },
  /**
   * A moment in the game, for the music: 'place' (a new place found) and 'quest' (a quest done) play a short stinger
   * in the key of the tune that is on; 'step' (a quest step done) brings the full layer in.
   */
  cue(kind: string): void {
    if (!ctx || !player || ctx.state !== 'running') return;
    if (kind === 'step' && !override) player.layer(1);
    else if (musicAudible && (kind === 'quest' || (kind === 'place' && !pendingStinger))) pendingStinger = kind;
  },
};

/** One of a sound's takes, at random, never the one played last. */
function take(id: string): string {
  const all = VARIANTS[id];
  if (!all) return id;
  const prev = lastTake.get(id);
  let pick = all[Math.floor(Math.random() * all.length)]!;
  if (pick === prev) pick = all[(all.indexOf(pick) + 1) % all.length]!;
  lastTake.set(id, pick);
  return pick;
}

function duck(key: string, now: number): void {
  if (!musicDuck || !ambDuck || !ctx) return;
  const stinging = now < stingUntil;
  const k = key + (stinging ? '+sting' : '');
  if (k === duckKey) return;
  duckKey = k;
  const [m, a] = DUCKS[key] ?? [1, 1];
  musicDuck.gain.setTargetAtTime(stinging ? Math.min(m, 0.35) : m, now, stinging ? 0.05 : 0.25);
  ambDuck.gain.setTargetAtTime(a, now, 0.3);
}

/** the tonic of a tune: its bass's first note (or its tune's), as a pitch class */
function keyOf(id: string): number {
  const t = MUSIC[id];
  const v = t?.voices.find((x) => x.name === 'bass') ?? t?.voices[0];
  const n = t && v ? barNotes(t, v, 0)[0] : undefined;
  return n ? n.midi % 12 : 7;
}

/** A few bell notes over a soft chord, in the key of the tune that is on; the music ducks under it. */
function stinger(kind: 'place' | 'quest'): void {
  if (!ctx || !musicGain) return;
  const now = ctx.currentTime + 0.05;
  const root = 72 + keyOf(player?.target ?? '');
  // Open fifths work with both major and minor tunes.
  const notes = kind === 'quest' ? [0, 7, 12, 7, 12] : [0, 7, 12];
  const gap = kind === 'quest' ? 0.11 : 0.16;
  const out = ctx.createGain();
  out.gain.value = 1;
  out.connect(musicGain);
  let active = 0;
  let end = now;
  const note = (m: number, at: number, len: number, a: number, env: 'bell' | 'pad'): void => {
    const f = hz(m);
    const s = shape(env, at, len, a, f);
    const o = ctx!.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const g = ctx!.createGain();
    for (const [t, v, how] of s.curve) {
      if (how === 'set') g.gain.setValueAtTime(v, t);
      else if (how === 'lin') g.gain.linearRampToValueAtTime(v, t);
      else g.gain.exponentialRampToValueAtTime(v, t);
    }
    o.connect(g).connect(out);
    active++;
    o.onended = () => {
      o.disconnect();
      g.disconnect();
      if (--active === 0) out.disconnect();
    };
    o.start(s.curve[0]![0]);
    o.stop(s.end);
    end = Math.max(end, s.end);
  };
  notes.forEach((n, i) => note(root + n, now + i * gap, 0.5, 0.11, 'bell'));
  note(root - 12, now, notes.length * gap + 0.6, 0.06, 'pad');
  note(root - 5, now, notes.length * gap + 0.6, 0.04, 'pad');
  stingUntil = end;
}

function want(id: string, fade: number, dwell: number): void {
  if (player) player.want(id, fade, dwell);
  else early = id;
}

function play(id: string, at: number, vol: number, pan: number, rate: number): void {
  if (!ctx || !sfxGain) return;
  let buf = buffers.get(id);
  if (!buf) {
    const samples = ZZFX.buildSamples(...SFX[id]!);
    buf = ctx.createBuffer(1, samples.length, ZZFX.sampleRate);
    buf.getChannelData(0).set(samples);
    buffers.set(id, buf);
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = vol;
  if (pan) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    src.connect(g).connect(p).connect(sfxGain);
  } else src.connect(g).connect(sfxGain);
  src.start(at);
}
