import type Phaser from 'phaser';
import { type ConcertClock, entrance, setList, songLength } from '../../core/concert.ts';
import { title, type Txt } from '../ui/kit.ts';

const rim = 0xc9b9ff,
  ink = 0x17132f,
  gold = 0xffdf8c;
const colours = [0xffdf8c, 0x82f5ee, 0xff84b8];
const soundX = 226,
  soundW = 360;
const soundY = (opening: boolean) => (opening ? 87 : 253);
const controls = [
  { key: 'KeyX', x: 1691, y: 87, w: 366 },
  { key: 'ArrowLeft', x: 1400, y: 980, w: 110 },
  { key: 'KeyP', x: 1532, y: 980, w: 110 },
  { key: 'Space', x: 1742, y: 980, w: 264 },
] as const;
export function concertKey(x: number, y: number, opening = false): string | undefined {
  if (Math.abs(x - soundX) <= soundW / 2 + 7 && Math.abs(y - soundY(opening)) <= 61) return 'KeyM';
  return controls.find(
    (b) => !(opening && b.key === 'ArrowLeft') && Math.abs(x - b.x) <= b.w / 2 + 7 && Math.abs(y - b.y) <= 62,
  )?.key;
}

// The lower middle of the screen stays clear for the player's character.
export class ConcertStrip {
  private root: Phaser.GameObjects.Container;
  private pieces: Phaser.GameObjects.Graphics;
  private back: Phaser.GameObjects.Container;
  private label: Phaser.GameObjects.Container;
  private speaker: Phaser.GameObjects.Container;
  private volume: Txt;
  private soundButton: Phaser.GameObjects.Graphics;
  private muted?: boolean;
  private hint: string;
  private left: Txt;
  private song: Txt;
  private next: Txt;
  private bar: Phaser.GameObjects.Rectangle;
  private bubble: Phaser.GameObjects.Container;
  private who: Txt;
  private line: Txt;
  private hero: string;
  private track = -1;
  private speaking = -1;
  private status = '';
  constructor(scene: Phaser.Scene, touch: boolean, hero: string, story: boolean) {
    this.root = scene.add.container(0, 0).setDepth(400);
    this.hero = hero;
    const group = () => {
      const item = scene.add.container(0, 0);
      this.root.add(item);
      return item;
    };
    this.back = group();
    this.label = group();
    this.bubble = group();
    const piece = (
      group: Phaser.GameObjects.Container,
      x: number,
      y: number,
      word: string,
      size: number,
      colour: string,
      anchor = 0.5,
    ) => {
      const item = title(scene, x, y, word, size, colour).setOrigin(anchor, 0.5);
      group.add(item);
      return item;
    };
    const card = scene.add.graphics();
    this.label.add(card);
    card.fillStyle(ink, 0.89).fillRoundedRect(46, 36, 474, 145, 36);
    card.lineStyle(2, rim, 0.75).strokeRoundedRect(46, 36, 474, 145, 36);
    card.fillStyle(0x59516c, 1).fillRoundedRect(89, 154, 386, 6, 3);
    this.bar = scene.add.rectangle(89, 157, 1, 6, gold).setOrigin(0, 0.5);
    this.label.add(this.bar);
    this.pieces = scene.add.graphics();
    this.label.add(this.pieces);
    this.left = piece(this.label, 112, 70, '', 26, '#f9edff', 0);
    this.song = piece(this.label, 85, 113, '', 45, '#fffdf5', 0);
    const talk = scene.add.graphics();
    this.bubble.add(talk);
    talk.fillStyle(ink, 0.94).fillRoundedRect(460, 42, 1000, 159, 39);
    talk.lineStyle(3, gold, 0.88).strokeRoundedRect(460, 42, 1000, 159, 39);
    this.who = piece(this.bubble, 960, 87, '', 35, '#ffdf8c');
    this.line = piece(this.bubble, 960, 142, '', 45, '#fff9fa');
    for (const b of controls) {
      const primary = b.key === 'Space',
        prev = b.key === 'ArrowLeft';
      const group = prev ? this.back : this.root;
      const base = scene.add.graphics();
      group.add(base);
      base.fillStyle(ink, 0.37).fillRoundedRect(b.x - b.w / 2, b.y - 43, b.w, 98, 40);
      base.fillStyle(primary ? gold : ink, primary ? 1 : 0.91).fillRoundedRect(b.x - b.w / 2, b.y - 49, b.w, 98, 40);
      base.lineStyle(2, primary ? 0xfffae1 : rim, 0.89).strokeRoundedRect(b.x - b.w / 2, b.y - 49, b.w, 98, 40);
      if (prev)
        base.fillStyle(0xfff5e6, 1).fillTriangle(1419, 960, 1419, 1000, 1390, 980).fillRoundedRect(1380, 960, 7, 40, 3);
      if (b.key === 'KeyP')
        for (const d of [-1, 1]) base.fillStyle(0xfff5e6).fillRoundedRect(1532 + d * 10 - 5, 960, 10, 40, 4);
    }
    piece(this.root, 1691, 85, (story ? 'Continue story' : 'Back to game') + (touch ? '' : '   X'), 33, '#fff8fa');
    this.next = piece(this.root, 1742, 979, '', 36, '#2a1d3c');
    this.speaker = group();
    this.soundButton = scene.add.graphics();
    this.speaker.add(this.soundButton);
    this.volume = piece(this.speaker, 0, -2, '', 32, '#fff8fa');
    this.hint = touch ? '' : '   M';
    if (!touch) {
      piece(this.back, 1400, 901, 'Left', 25, '#fff8fa').setStroke('#18112d', 6);
      piece(this.root, 1532, 901, 'P', 25, '#fff8fa').setStroke('#18112d', 6);
      piece(this.root, 1742, 901, 'Space', 25, '#fff8fa').setStroke('#18112d', 6);
    }
  }
  update(clock: ConcertClock, muted: boolean): void {
    const i = clock.song,
      song = setList[i]!;
    const welcoming = clock.entrance !== undefined,
      sec = (clock.entrance ?? 0) / 60;
    const speaker =
      sec < entrance.hello
        ? 0
        : sec < entrance.lights
          ? 1
          : sec < entrance.dedication
            ? 2
            : sec < entrance.unpack
              ? 3
              : 0;
    if (speaker !== this.speaking) {
      this.bubble.setVisible(speaker !== 0);
      this.speaking = speaker;
      if (speaker) {
        this.who.setText(['', 'Rumi', 'Mira', 'Zoey'][speaker]!);
        this.line.setText(
          [
            '',
            'You lit the tree, ' + this.hero + '! Thank you!',
            'Look! The whole island is shining!',
            'We brought our gear. This one’s for you!',
          ][speaker]!,
        );
        this.line.setScale(Math.min(1, 937 / this.line.width));
      }
    }
    this.speaker.setPosition(soundX, soundY(welcoming));
    if (this.muted !== muted) {
      this.muted = muted;
      this.soundButton
        .clear()
        .fillStyle(muted ? gold : ink, 0.95)
        .fillRoundedRect(-soundW / 2, -49, soundW, 98, 40)
        .lineStyle(2, muted ? 0xfffbe3 : rim, 0.92)
        .strokeRoundedRect(-soundW / 2, -49, soundW, 98, 40);
      this.volume
        .setText((muted ? 'Play with sound' : 'Mute music') + this.hint)
        .setColor(muted ? '#2a1d3c' : '#fff8fa');
      this.volume.setScale(Math.min(1, (soundW - 40) / this.volume.width));
    }
    this.back.setVisible(!welcoming);
    this.label.setVisible(!welcoming);
    this.next.setText(welcoming ? 'Play now' : 'Next song');
    if (welcoming) return;
    const status = muted ? 'Music off' : clock.failed ? 'Audio unavailable' : 'On repeat';
    if (this.track !== i || this.status !== status) {
      this.track = i;
      this.status = status;
      this.song.setText(song.title);
      this.left.setText(song.artist + '   •   ' + (i + 1) + ' / ' + setList.length + '   •   ' + status);
      this.left.setScale(Math.min(1, 378 / this.left.width));
      this.pieces.clear().fillStyle(colours[i], 1).fillCircle(91, 71, 9);
      this.bar.setFillStyle(colours[i]);
    }
    this.bar.displayWidth = Math.max(1, (386 * clock.ticks) / 60 / songLength(song));
  }
  destroy() {
    this.root.destroy(true);
  }
}
