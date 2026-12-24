// The pause menu: carry on, save, options, how to play, back to the title.
import { canReplayConcert, replayConcert } from '../../../core/cutscene.ts';
import { threePart } from '../../worldScene.ts';
import type { CameraRig } from '../../three/camera.ts';
import type Phaser from 'phaser';
import { focusRow, headRule } from '../../three/book.ts';
import { app, adopt, setChristmas, setVolume } from '../../app.ts';
import { Sound } from '../../audio.ts';
import { touchState } from '../../input.ts';
import { threeView, visit, returnToTitle } from '../../viewMode.ts';
import { homeCopyPending, homeNeedsHelp, movedOn, net } from '../../net.ts';
import {
  currentSlot,
  localSaveRetained,
  playerSaveStatus,
  playerSyncNeedsReconcile,
  saveDeclined,
  savedOnlyOnDisk,
  saveNow,
  saveToLeave,
} from '../../save.ts';
import type { UI } from '../../scenes/UI.ts';
import { colour, INK, SOFT, text, title, type Txt, W } from '../kit.ts';
import { Menu } from '../menu.ts';
import { register } from '../registry.ts';
import { SlotsPanel } from '../slots.ts';

type Mode = 'main' | 'options' | 'camera' | 'how' | 'confirm' | 'replay' | 'saves';

const KEYS: [string, string][] = [
  ['Arrow keys or W A S D', 'help_move'],
  ['Space or Enter', 'help_action'],
  ['E', 'help_bag'],
  ['B', 'help_build'],
  ['Q', 'help_quests'],
  ['M', 'help_map'],
  ['K', 'help_journal'],
  ['H', 'help_hint'],
  ['1 to 8', 'help_slot'],
  ['R', 'help_use'],
  ['G', 'help_dance'],
  ['X or Backspace', 'help_back'],
  ['Hold X', 'help_skip'],
  ['P or Esc', 'help_pause'],
  ['F', 'help_screen'],
];

// on an iPad (the touch layer shown) there are no keys: the list says which button or finger does what (issue 19)
const TOUCH: [string, string][] = [
  ['Drag on the left', 'help_move'],
  ['Big button', 'help_action'],
  ['Small button', 'help_touch_small'],
  ['Top buttons', 'help_touch_top'],
  ['Dance button', 'help_touch_dance'],
  ['Pause', 'help_pause'],
  ['Tap the bottom row', 'help_touch_slots'],
  ['Hold Skip', 'help_skip'],
];

const ROW = 70;
const ROW_TOUCH = 84;
const TOP = 250;
const SAVED_GAMES_ROW = 5;

export class PauseMenu extends Menu {
  private mode: Mode = 'main';
  private sel = 0;
  private labels: Txt[] = [];
  private head: Txt;
  private frame?: Phaser.GameObjects.Graphics;
  private frameKey = '';
  private note: Txt;
  private extra: Txt[] = [];
  private leaving = false;
  private saving: 'quiet' | 'requested' | 'story' = 'quiet';
  private saves: SlotsPanel | null = null;

  constructor(ui: UI) {
    super(ui, 'Up and down: choose    Left and right: change    Space: pick    X: back');
    this.menuPage(W / 2 - 520, 130, 1040, 840);
    if (threeView) this.frame = this.add(ui.add.graphics());
    if (this.concert) ui.game.events.emit('three-concert-ticket');
    this.head = this.add(title(ui, W / 2, 160, 'Paused', 60));
    this.head.setOrigin(0.5, 0);
    for (let i = 0; i < 10; i++) this.labels.push(this.add(text(ui, W / 2 - 420, TOP + i * ROW, '', 38)));
    this.note = this.add(text(ui, W / 2, 900, '', 32, '#2e7d32').setOrigin(0.5, 0));
    this.enter('main');
  }

  private get camera(): CameraRig | undefined {
    return threeView ? threePart(this.ui.registry, 'bearing') : undefined;
  }
  private get concert(): boolean {
    return threeView && canReplayConcert(this.g);
  }
  private get rowPitch(): number {
    if (!touchState.shown) return ROW;
    // A visit can have both a restart and a concert ticket. Keep the bottom
    // row above the save message even with the iPad toolbar on screen.
    return this.mode === 'main' && this.rows().length > 8 ? 74 : ROW_TOUCH;
  }
  private rows(): string[] {
    const o = this.g.s.opts;
    if (this.mode === 'main')
      return [
        'Carry on',
        'Save now',
        'Options',
        'How to play',
        'Back to title',
        ...(visit ? ['Restart this visit'] : []),
        ...(this.camera ? [this.camera.adventure ? 'Camera   ·   Behind hero' : 'Camera   ·   Overhead'] : []),
        ...(this.concert ? ['HUNTR/X concert'] : []),
        ...(this.ui.photoMode ? [touchState.shown ? 'Photo mode' : 'Photo mode    C'] : []),
      ];
    if (this.mode === 'replay') return ['Keep playing', 'Start this visit again'];
    if (this.mode === 'camera' && this.camera) {
      const { follow: f, adventure } = this.camera;
      return [
        'Behind hero' + (adventure ? '   ·   Current view' : ''),
        'Overhead' + (adventure ? '' : '   ·   Current view'),
        'Distance   ·   ' + ['Near', 'Usual', 'Far'][f.range],
        'Follow turns   ·   ' + (f.autoTurn ? 'On' : 'Off'),
        'Drag speed   ·   ' + ['Slow', 'Usual', 'Fast'][f.dragSpeed],
        'Show FPS   ·   ' + (this.ui.frameRateShown ? 'On' : 'Off'),
        'Back',
      ];
    }
    if (this.mode === 'confirm') return ['Stay and play', 'Save and go to the title'];
    if (this.mode === 'options') {
      // on an iPad the two ends of a number row say what a tap there does (left is down, right is up), as on the title
      const vol = (name: string, v: number) =>
        touchState.shown ? `${name}:  -   ${Math.round(v * 10)} of 10   +` : `${name}:  ${Math.round(v * 10)} of 10`;
      return [
        `Gentle mode:  ${o.gentle ? 'On' : 'Off'}`,
        `Helper arrow:  ${o.helper ? 'On' : 'Off'}`,
        vol('Music', o.music),
        vol('Sound', o.sound),
        `Christmas:  ${app.christmas === 'auto' ? 'Auto' : app.christmas === 'on' ? 'On' : 'Off'}`,
        // players mode (D67): one game per player, kept on the server, so there is no saved-games page
        ...(net.on || visit ? [] : ['Saved games']),
        'Back',
      ];
    }
    return [];
  }

  private enter(mode: Mode): void {
    this.mode = mode;
    this.saving = 'quiet';
    this.sel = 0;
    this.note.setText('');
    // only the keys that do something on this page
    this.helpT?.setText(
      mode === 'options' || mode === 'camera'
        ? 'Up and down: choose    Left and right: change    Space: pick    X: back'
        : mode === 'how'
          ? 'X: back'
          : 'Up and down: choose    Space: pick    X: back',
    );
    for (const e of this.extra) e.destroy();
    this.extra = [];
    this.head.setText(
      mode === 'camera'
        ? 'Camera'
        : mode === 'options'
          ? 'Options'
          : mode === 'how'
            ? 'How to play'
            : mode === 'replay'
              ? 'Start again?'
              : mode === 'confirm'
                ? 'Leave the game?'
                : 'Paused',
    );
    if (mode === 'how') {
      const touch = touchState.shown;
      // the touch names are short, so their words start further left and the longest line still fits
      const dx = touch ? W / 2 - 140 : W / 2 - 40;
      const lines = (touch ? TOUCH : KEYS).map(([k, d]) => [k, this.g.c.strings[d] ?? '']);
      if (threeView) {
        if (touch)
          lines.push(
            ['Drag on the right', 'Look around behind your hero'],
            ['Pause, then Camera', 'Pick a view or change how it turns'],
            ['Compass arrows', 'Turn the view'],
            ['Compass centre', 'Look ahead again'],
            ['Pause, then Photo mode', 'Take a picture'],
          );
        else
          lines.unshift(
            ['V', 'Swap camera views'],
            ['Drag the view', 'Look around behind your hero'],
            ['Click the ground', 'Walk there'],
            ['Click someone', 'Go to them and talk or fight'],
            ['Right-click', 'Shoot or go back'],
            ['Compass arrows or [ ]', 'Turn the view'],
            ['Scroll or + and −', 'Zoom in or out, 0 to reset'],
            ['C', 'Take a picture'],
          );
      }
      const pitch = Math.min(48, Math.floor(710 / lines.length));
      const size = pitch < 45 ? 27 : 30;
      lines.forEach(([key, description], i) => {
        this.extra.push(this.add(text(this.ui, W / 2 - 460, 246 + i * pitch, key, size, '#b3541e')));
        this.extra.push(this.add(text(this.ui, dx, 246 + i * pitch, description, size, INK)));
      });
    }
    if (mode === 'replay')
      this.extra.push(
        this.add(text(this.ui, W / 2, 250, 'This replaces the save for this visit only.', 34, SOFT).setOrigin(0.5, 0)),
      );
    if (mode === 'confirm')
      this.extra.push(this.add(text(this.ui, W / 2, 250, 'Your game is saved first.', 34, SOFT).setOrigin(0.5, 0)));
    this.draw();
  }

  private saveNote(): string {
    if (this.saving === 'story') return 'It will save after the story.';
    if (saveDeclined(this.g)) return 'Could not save. Try again.';
    const local = localSaveRetained();
    if (!net.on) {
      if (!local) return savedOnlyOnDisk() ? 'Saved on disk only. Try Save now.' : 'Could not save. Try again.';
      if (homeNeedsHelp(currentSlot())) return 'Saved here. In Saved games, choose Keep a copy.';
      if (this.saving === 'quiet') return '';
      return homeCopyPending(currentSlot()) ? 'Saved here. Waiting for disk backup.' : 'Saved in this browser.';
    }
    if (movedOn()) return local ? 'Saved here only. Close Pause to switch.' : 'Game moved on. Close Pause to switch.';
    const status = playerSaveStatus();
    if (!local) return status === 'synced' ? 'Saved online only.' : 'No local copy yet. Try Save now.';
    if (playerSyncNeedsReconcile()) return 'Saved here. Return to the title to sync.';
    if (status === 'synced') return 'Saved here and synced.';
    if (status === 'pending') return net.token ? 'Saved here · waiting to sync.' : 'Saved here. Sign in again to sync.';
    return '';
  }

  private draw(): void {
    if (this.mode === 'options') {
      this.note.setText(
        [
          'Fights are easier.',
          'The arrow shows the way.',
          'Change the music volume.',
          'Change the sound volume.',
          'Auto follows the Christmas dates.',
        ][this.sel] ?? '',
      );
    }
    if (this.mode === 'main') this.note.setText(this.saveNote());
    if (this.mode === 'camera')
      this.note.setText(
        [
          'Play just behind your hero.',
          'Look down on the whole scene.',
          'Choose how close to follow your hero.',
          'Let the view turn as you walk.',
          'Choose how fast the view turns when you drag.',
          'See how many frames the game draws each second.',
          'Go back to the pause menu.',
        ][this.sel] ?? '',
      );
    const rows = this.rows();
    const y0 = this.mode === 'confirm' || this.mode === 'replay' ? 340 : TOP;
    // on an iPad every row is a finger high (issue 41: 84 is 44 CSS pixels on the smallest iPad)
    const pitch = this.rowPitch;
    if (this.frame) {
      const key = this.mode + '/' + this.sel + '/' + pitch;
      if (key !== this.frameKey) {
        this.frameKey = key;
        const f = this.frame.clear();
        headRule(f, W / 2, 196, this.head.width / 2 + 42, 426);
        if (rows.length) {
          focusRow(f, W / 2 - 394, y0 + this.sel * pitch - 5, 788, 60);
          for (let i = 1; i < rows.length; i++) {
            if (i === this.sel || i === this.sel + 1) continue;
            const y = y0 + (i - 0.5) * pitch + 24;
            f.lineStyle(1.25, 0xb9864a, 0.45).lineBetween(W / 2 - 324, y, W / 2 + 324, y);
          }
        }
      }
    }
    this.labels.forEach((l, i) => {
      const s = rows[i];
      l.setVisible(s !== undefined);
      if (s === undefined) return;
      if (threeView) {
        l.setText(s)
          .setPosition(W / 2, y0 + i * pitch)
          .setOrigin(0.5, 0);
        l.setName(i === this.sel ? 'book-selection' : '');
        colour(l, i === this.sel ? '#fff2d0' : INK);
        return;
      }
      l.setPosition(W / 2 - 420, y0 + i * pitch);
      l.setText(`${i === this.sel ? '>  ' : '    '}${s}`);
      colour(l, i === this.sel ? '#b3541e' : INK);
    });
  }

  private step(by: number): void {
    const o = this.g.s.opts;
    const vol = (v: number) => Math.max(0, Math.min(1, Math.round((v + by * 0.1) * 10) / 10));
    switch (this.sel) {
      case 0:
        this.keys.send({ c: 'opt', key: 'gentle', value: !o.gentle });
        break;
      case 1:
        this.keys.send({ c: 'opt', key: 'helper', value: !o.helper });
        break;
      case 2:
        // the volume is kept for every game on this computer, and in this save
        setVolume('music', vol(o.music));
        this.keys.send({ c: 'opt', key: 'music', value: app.music });
        break;
      case 3:
        setVolume('sound', vol(o.sound));
        this.keys.send({ c: 'opt', key: 'sound', value: app.sound });
        break;
      case 4: {
        const order = ['auto', 'on', 'off'] as const;
        const at = order.indexOf(app.christmas);
        setChristmas(order[(at + by + 3) % 3]!, this.g);
        break;
      }
      default:
        return;
    }
    Sound.sfx('pick');
  }

  private pickMain(): void {
    if (this.camera && this.sel === (visit ? 6 : 5)) {
      this.enter('camera');
      return;
    }
    if (this.concert && this.sel === this.rows().length - (this.ui.photoMode ? 2 : 1)) {
      this.done = true;
      replayConcert(this.g);
      return;
    }
    if (this.ui.photoMode && this.sel === this.rows().length - 1) {
      this.ui.photoMode.request();
      this.done = true;
      return;
    }
    switch (this.sel) {
      case 0:
        this.done = true;
        break;
      case 1:
        this.saving = this.g.rt.cut ? 'story' : 'requested';
        if (this.saving === 'requested') saveNow(this.g, true);
        break;
      case 2:
        this.enter('options');
        break;
      case 3:
        this.enter('how');
        break;
      case 5:
        if (visit) this.enter('replay');
        break;
      default:
        this.enter('confirm');
    }
  }

  private pickCamera(by: number, choose: boolean): void {
    const rig = this.camera;
    if (!rig) return;
    if (this.sel <= 1) {
      if (!choose) return;
      if (rig.adventure !== (this.sel === 0)) rig.toggle();
      this.done = true;
    } else if (this.sel === 2) rig.adjust('range', by);
    else if (this.sel === 3) rig.adjust('autoTurn', by);
    else if (this.sel === 4) rig.adjust('dragSpeed', by);
    else if (this.sel === 5) this.ui.toggleFrameRate();
    else if (choose) this.enter('main');
    Sound.sfx('pick');
  }

  // Pick the printed row directly. Simulating six Down presses can miss
  // the final one while a tablet animates the panel or changes lens.
  tap(x: number, y: number): boolean {
    if (!threeView || this.saves || Math.abs(x - W / 2) > 520 || y < 130 || y > 970) return false;
    if (this.leaving || this.done || this.tapPick) return true;
    const top = this.mode === 'confirm' || this.mode === 'replay' ? 340 : TOP;
    const pitch = this.rowPitch;
    const i = Math.round((y - top - 24) / pitch);
    if (i < 0 || i >= this.rows().length) return true;
    this.sel = i;
    if (this.mode === 'options' && (i === 2 || i === 3)) this.step(x < W / 2 ? -1 : 1);
    else this.tapPick = true;
    return true;
  }

  private pickOptions(): void {
    if (this.sel < SAVED_GAMES_ROW) {
      const v = this.sel === 2 ? this.g.s.opts.music : this.sel === 3 ? this.g.s.opts.sound : 0;
      this.step(v === 1 ? -10 : 1);
    } else if (this.sel === SAVED_GAMES_ROW && !net.on && !visit) {
      // the three saved games: look, keep a copy, put a copy back, delete
      this.mode = 'saves';
      this.helpT?.setVisible(false);
      this.saves = new SlotsPanel(this.ui, 80, this.g, (ng) => {
        this.ui.world.setGame(ng);
        this.done = true;
      });
    } else this.enter('main');
  }

  private async replay(): Promise<void> {
    if (import.meta.env.MODE !== 'three' || !visit || currentSlot() !== 1) return;
    this.leaving = true;
    try {
      const { visitState } = await import('../../three/visit.ts');
      const g = visitState(visit);
      adopt(g);
      if (!saveNow(g, true)) {
        this.note.setText('Could not save. Try again.');
        return;
      }
      this.ui.world.setGame(g);
      this.done = true;
    } catch {
      this.note.setText('Could not restart this visit. Try again.');
    } finally {
      this.leaving = false;
    }
  }

  update(dt: number): void {
    this.t += dt;
    if (this.leaving) return;
    if (this.saves) {
      const p = this.saves;
      const n = this.nav(dt);
      p.update({ x: n.x, y: n.y, act: this.act(), back: this.back() });
      this.keys.takeAny('KeyP', 'Escape');
      if (p.done) {
        p.destroy();
        this.saves = null;
        this.helpT?.setVisible(true);
        if (!this.done) {
          this.enter('options');
          this.sel = SAVED_GAMES_ROW;
          this.draw();
        }
      }
      return;
    }
    const n = this.nav(dt);
    const rows = this.rows();
    if (rows.length && n.y) this.sel = (this.sel + n.y + rows.length) % rows.length;
    if (n.x && this.mode === 'options') this.step(n.x);
    if (n.x && this.mode === 'camera') this.pickCamera(n.x, false);
    if (this.act()) {
      if (this.mode === 'main') this.pickMain();
      else if (this.mode === 'camera') this.pickCamera(1, true);
      else if (this.mode === 'options') this.pickOptions();
      else if (this.mode === 'how') this.enter('main');
      else if (this.sel === 0) this.enter('main');
      else if (this.mode === 'replay') {
        void this.replay();
        return;
      } else {
        // the game is left only once it is saved: in a story scene, or when the browser will not keep it, she stays
        const saved = saveToLeave(this.g);
        if (saved === 'story') this.note.setText('Finish the story first.');
        else if (saved === 'failed') this.note.setText('Could not save. Try again.');
        else {
          this.leaving = true;
          // A fresh page, so the title comes up clean. (Starting the World scene a second time froze the game: its
          // pooled pictures from the first run were still in its lists.)
          if (visit) returnToTitle();
          else window.location.reload();
          return;
        }
      }
    }
    const out = this.back() || this.keys.takeAny('KeyP', 'Escape');
    if (out) {
      if (this.mode === 'main') this.done = true;
      else this.enter('main');
    }
    this.draw();
  }

  close(): void {
    this.saves?.destroy();
    this.saves = null;
    super.close();
  }
}

register('pause', (ui) => new PauseMenu(ui));
