// The music player (D86): each tune plays on its own gain, and a change of tune cross-fades the two. It only talks to
// a Web Audio context and one output node, so a test can drive it with a fake clock.
//
// Layers (D184, "think like Diablo"): every tune plays in two layers. The base layer is the tune, its bass and its
// chords; the full layer adds the counter line, the bell, the air, the tick and a soft bell an octave over the tune.
// A place starts sparse (base only) and the full layer comes in after she has stayed a while or on a quest step, with
// an equal-power fade that starts on the next bar line.
import { InstrumentBank, instrumentFor, type Instrument } from './instruments.ts';
import { barNotes, barSeconds, type Curve, hz, MUSIC, shape, type Tune } from './music.ts';

/** seconds to fade between two places, and into or out of a mini-game or a cutscene */
export const FADE_PLACE = 1.8;
export const FADE_SCENE = 0.7;
/** a new place's tune is taken only after she has been there this long, so a border walked back and forth is quiet */
export const DWELL = 1;
/** how far ahead of the audio clock bars are scheduled */
const AHEAD = 0.6;
/** voices that belong to the full layer; everything else is the base */
export const FULL_VOICES: ReadonlySet<string> = new Set(['counter', 'bell', 'air', 'tick']);
/** the full layer's own octave-up bell over the tune, as a share of the tune's volume */
const SPARKLE = 0.35;
/** the shortest layer fade, in seconds (otherwise one bar) */
const LAYER_MIN = 1.5;

interface Note {
  sources: AudioScheduledSourceNode[];
  gain: GainNode[];
  end: number;
}
interface Deck {
  id: string;
  tune: Tune;
  bus: GainNode;
  lp: BiquadFilterNode;
  /** the base and full layers, both into bus */
  layers: [GainNode, GainNode];
  sides: Map<string, StereoPannerNode>;
  /** the full layer's fade, kept so a fade can turn round from where it is (power, not gain, moves in a line) */
  lay: { from: number; to: number; t0: number; t1: number };
  bar: number;
  next: number;
  notes: Note[];
  /** the bus gain's current ramp, so a fade can turn round from where it is */
  from: number;
  to: number;
  t0: number;
  t1: number;
  /** when a fading tune is stopped; Infinity while it is wanted */
  dieAt: number;
}

export class MusicPlayer {
  readonly ctx: BaseAudioContext;
  readonly instruments: InstrumentBank;
  readonly out: AudioNode;
  decks: Deck[] = [];
  /** the tune being faded in or playing ('' = silence) */
  target = '';
  /** the full layer's level a tune starts at when it is first asked for: 0 sparse, 1 full */
  fresh = 1;
  private pending: { id: string; fade: number; since: number; dwell: number } | null = null;

  constructor(ctx: BaseAudioContext, out: AudioNode) {
    this.ctx = ctx;
    this.instruments = new InstrumentBank(ctx);
    this.out = out;
  }

  /**
   * Ask for a tune. With a dwell, the change waits until the same tune has been asked for that long; asking for the
   * tune already playing cancels a waiting change (a quick there-and-back changes nothing).
   */
  want(id: string, fade: number, dwell = 0): void {
    if (dwell <= 0) {
      this.pending = null;
      this.commit(id, fade);
      return;
    }
    if (id === this.target) {
      this.pending = null;
      return;
    }
    if (this.pending?.id === id) return;
    this.pending = { id, fade, since: this.ctx.currentTime, dwell };
  }

  /** Call every frame. */
  tick(ahead = AHEAD): void {
    const now = this.ctx.currentTime;
    const p = this.pending;
    if (p && now - p.since >= p.dwell) {
      this.pending = null;
      this.commit(p.id, p.fade);
    }
    for (const d of [...this.decks]) {
      if (now >= d.dieAt) {
        this.kill(d);
        continue;
      }
      // Give the first attack time to load on a cold start, without delaying
      // gameplay or skipping the opening bar. A slow connection gets the fallback.
      if (d.bar === 0 && this.instruments.loading && now - d.t0 < 0.35) {
        d.next = now + 0.05;
        continue;
      }
      const len = barSeconds(d.tune);
      // the page slept (a hidden tab): skip the lost bars instead of playing them all at once
      if (d.next < now - 0.05) {
        const k = Math.ceil((now - d.next) / len);
        d.bar += k;
        d.next += k * len;
      }
      while (d.next < now + ahead && d.next < d.dieAt) {
        this.playBar(d, d.bar, d.next);
        d.bar++;
        d.next += len;
      }
      if (d.notes.length && d.notes[0]!.end < now) d.notes = d.notes.filter((n) => this.free(n, now));
    }
  }

  /** notes and nodes alive now (for tests and the frame budget) */
  live(): number {
    let n = 0;
    for (const d of this.decks) n += d.notes.length;
    return n;
  }

  /** the full layer's level the wanted tune is at or fading to (0 when nothing plays) */
  level(): number {
    return this.decks.find((x) => x.id === this.target && x.dieAt === Number.POSITIVE_INFINITY)?.lay.to ?? 0;
  }

  /** Bring the full layer in (1) or take it out (0) on the playing tune, starting at its next bar line. */
  layer(level: number): void {
    const d = this.decks.find((x) => x.id === this.target && x.dieAt === Number.POSITIVE_INFINITY);
    if (!d) return;
    const now = this.ctx.currentTime;
    // the first bar not yet scheduled: its notes are made with the new layer, and its downbeat starts the fade
    this.fadeLayer(d, level, Math.max(LAYER_MIN, barSeconds(d.tune)), now, Math.max(now, d.next));
  }

  private fadeLayer(d: Deck, to: number, secs: number, now: number, at: number): void {
    const L = d.lay;
    const g = d.layers[1].gain;
    const v = layerAt(L, now);
    if (Math.abs(v - to) < 1e-4 && Math.abs(L.to - to) < 1e-4) return;
    g.cancelScheduledValues(now);
    g.setValueAtTime(v, now);
    if (at > now) g.setValueAtTime(v, at);
    // equal power: the layer's power moves in a straight line, drawn as a few short ramps
    const N = 8;
    for (let k = 1; k <= N; k++)
      g.linearRampToValueAtTime(Math.sqrt(v * v + (to * to - v * v) * (k / N)), at + (secs * k) / N);
    d.lay = { from: v, to, t0: at, t1: at + secs };
  }

  private commit(id: string, fade: number): void {
    if (id === this.target) return;
    this.target = id;
    const now = this.ctx.currentTime;
    let found = false;
    for (const d of this.decks) {
      if (d.id === id) {
        found = true;
        d.dieAt = Number.POSITIVE_INFINITY;
        this.ramp(d, 1, fade, now);
      } else if (d.dieAt === Number.POSITIVE_INFINITY) {
        this.ramp(d, 0, fade, now);
        d.dieAt = now + fade;
      }
    }
    const tune = MUSIC[id];
    if (found || !tune) return;
    this.instruments.retry();
    const bus = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = tune.cutoff;
    lp.Q.value = 0.7;
    bus.gain.value = 0;
    bus.connect(lp).connect(this.out);
    const base = this.ctx.createGain();
    const full = this.ctx.createGain();
    full.gain.value = this.fresh;
    base.connect(bus);
    full.connect(bus);
    const d: Deck = {
      id,
      tune,
      bus,
      lp,
      layers: [base, full],
      sides: new Map(),
      lay: { from: this.fresh, to: this.fresh, t0: now, t1: now },
      bar: 0,
      next: now + 0.05,
      notes: [],
      from: 0,
      to: 0,
      t0: now,
      t1: now,
      dieAt: Number.POSITIVE_INFINITY,
    };
    this.decks.push(d);
    this.ramp(d, 1, fade, now);
  }

  private ramp(d: Deck, to: number, fade: number, now: number): void {
    const v = now >= d.t1 ? d.to : d.from + ((d.to - d.from) * (now - d.t0)) / (d.t1 - d.t0);
    const g = d.bus.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(v, now);
    g.linearRampToValueAtTime(to, now + Math.max(0.01, fade));
    d.from = v;
    d.to = to;
    d.t0 = now;
    d.t1 = now + Math.max(0.01, fade);
  }

  private kill(d: Deck): void {
    const now = this.ctx.currentTime;
    for (const n of d.notes) {
      for (const o of n.sources) {
        try {
          o.stop(now);
        } catch {
          // already stopped
        }
      }
      this.free(n, Number.POSITIVE_INFINITY);
    }
    d.notes = [];
    d.bus.disconnect();
    d.lp.disconnect();
    for (const node of d.sides.values()) node.disconnect();
    for (const l of d.layers) l.disconnect();
    this.decks.splice(this.decks.indexOf(d), 1);
  }

  /** Disconnects a note that has ended; returns whether it is still sounding. */
  private free(n: Note, now: number): boolean {
    if (n.end >= now) return true;
    for (const o of n.sources) o.disconnect();
    for (const g of n.gain) g.disconnect();
    return false;
  }

  // Keep the melody and bass centred. Give the accompanying parts a little
  // separation using two shared nodes per tune, allocated only when heard.
  private position(d: Deck, role: string, out: GainNode): AudioNode {
    if (!this.instruments.ready || !this.ctx.createStereoPanner || (role !== 'harm' && role !== 'counter')) return out;
    const existing = d.sides.get(role);
    if (existing) return existing;
    const node = this.ctx.createStereoPanner();
    node.pan.value = role === 'harm' ? -0.22 : 0.22;
    node.connect(out);
    d.sides.set(role, node);
    return node;
  }

  private playBar(d: Deck, bar: number, at: number): void {
    // the full layer is silent and staying silent: its notes are not made at all
    const fullOn = layerAt(d.lay, at) > 1e-3 || d.lay.to > 1e-3;
    const bellBusy = d.tune.voices.some((v) => v.name === 'bell' && barNotes(d.tune, v, bar).length > 0);
    for (const v of d.tune.voices) {
      const full = FULL_VOICES.has(v.name);
      if (full && !fullOn) continue;
      const events = barNotes(d.tune, v, bar);
      if (!events.length) continue;
      const out = this.position(d, v.name, d.layers[full ? 1 : 0]);
      for (const e of events) {
        const f = hz(e.midi);
        const s = shape(v.env, at + e.at, e.len, v.vol * e.amp, f);
        const note: Note = { sources: [], gain: [], end: s.end };
        const recorded = this.recorded(out, note, instrumentFor(d.id, v, f), f, s.curve);
        if (!recorded) this.voice(out, note, v.wave, f, s.curve, s.end);
        if (!recorded && s.ring) this.voice(out, note, 'sine', f * s.ring.mul, s.ring.curve, s.end);
        d.notes.push(note);
        // the full layer's own bell an octave over the tune, where the tune has no bell of its own
        if (v.name === 'lead' && fullOn && !bellBusy && e.len >= 0.12) {
          const b = shape('bell', at + e.at, e.len, v.vol * e.amp * SPARKLE, f * 2);
          const sn: Note = { sources: [], gain: [], end: b.end };
          if (!this.recorded(d.layers[1], sn, 'celesta', f * 2, b.curve))
            this.voice(d.layers[1], sn, 'sine', f * 2, b.curve, b.end);
          d.notes.push(sn);
        }
      }
    }
    d.notes.sort((a, b) => a.end - b.end);
  }

  private recorded(out: AudioNode, note: Note, instrument: Instrument, f: number, curve: Curve): boolean {
    const take = this.instruments.play(instrument, f, curve, note.end, out);
    if (!take) return false;
    note.sources.push(take.source);
    note.gain.push(take.gain);
    return true;
  }

  private voice(out: AudioNode, note: Note, wave: OscillatorType, f: number, curve: Curve, end: number): void {
    const o = this.ctx.createOscillator();
    o.type = wave;
    o.frequency.value = f;
    const g = this.ctx.createGain();
    for (const [t, v, how] of curve) {
      if (how === 'set') g.gain.setValueAtTime(v, t);
      else if (how === 'lin') g.gain.linearRampToValueAtTime(v, t);
      else g.gain.exponentialRampToValueAtTime(v, t);
    }
    o.connect(g).connect(out);
    o.start(curve[0]![0]);
    o.stop(end);
    note.sources.push(o);
    note.gain.push(g);
  }
}

/** the full layer's gain at a time, from its last fade (power moves in a straight line) */
function layerAt(L: { from: number; to: number; t0: number; t1: number }, t: number): number {
  if (t >= L.t1) return L.to;
  if (t <= L.t0) return L.from;
  const k = (t - L.t0) / (L.t1 - L.t0);
  return Math.sqrt(L.from * L.from + (L.to * L.to - L.from * L.from) * k);
}
