// The base of every screen around a flight: keys and clicks in update(), drawing in render(),
// plus a few helpers the screens share.

import { PAL } from '../render/palette';
import { RANKS, type Pilot } from '../save/roster';
import type { EnemyLine } from '../sim/mission';
import type { Style } from '../sim/scoring';
import { Gfx, W } from '../ui/gfx';
import { Hits } from '../ui/widgets';
import type { App, Screen } from './app';
import { saveSettings } from './settings';

export const DIM = '#7080a0';

export const num = (v: number) => Math.round(v).toLocaleString('en-US');
export const clockTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;
export const LINE_NAMES: Record<EnemyLine, string> = { 1: '1ST LINE', 2: '2ND LINE', 3: '3RD LINE' };
export const STYLES: Style[] = ['regular', 'volunteer', 'hazardous'];

export function cycle<T>(list: readonly T[], v: T, dir: number): T {
  return list[(list.indexOf(v) + dir + list.length) % list.length];
}

/** Text drawn `k` times the big font size. */
export function bigText(g: Gfx, s: string, cx: number, y: number, k: number, color: string) {
  const c = g.ctx;
  c.save();
  c.translate(cx, y);
  c.scale(k, k);
  g.text(s, 0, 0, color, 'big', 'center');
  c.restore();
}

export function pilotLine(p: Pilot) {
  return `${RANKS[p.rank]} ${p.name}`;
}

export abstract class Menu implements Screen {
  clock = 0;
  protected hits = new Hits();
  constructor(protected app: App) {
    // a click made on the previous screen is not meant for this one
    app.ctx.input.takeClicks();
  }

  update(dt: number) {
    this.clock += dt;
    const input = this.app.ctx.input;
    const keys = input.takeKeys();
    for (let i = 0; i < keys.length; i++) {
      const { code: k, char } = keys[i];
      // keys typed after one that changed the screen go to the new screen
      if (this.app.current !== this) {
        input.requeue(keys.slice(i));
        break;
      }
      const ctx = this.app.ctx;
      ctx.sound.start();
      if (this.global(k)) continue;
      const typing = this.typing;
      this.key(k);
      // the key that opens name entry types nothing into it
      if (typing && char) this.typed([char]);
    }
    this.hits.mouse = input.mouse;
    for (const [x, y] of input.takeClicks()) {
      if (this.app.current !== this) break;
      if (this.hits.click(x, y)) this.app.ctx.sound.start();
    }
  }

  render() {
    const d = this.app.ctx.display;
    d.clear3D();
    const g = d.begin2D();
    this.hits.begin();
    this.draw(g);
    this.hits.end();
    d.overlay.style.cursor = this.hits.pointing ? 'pointer' : '';
    // V is easy to hit by accident, so say when the sound is off
    if (!this.app.ctx.settings.sound) g.text('SOUND OFF - V', W - 4, 5, PAL.red, 'small', 'right');
  }

  /** Pixel look and sound work on every menu, except while typing a name. */
  private global(k: string): boolean {
    const { settings, display, sound } = this.app.ctx;
    if (this.typing) return false;
    if (k === 'KeyO') {
      settings.retro = !settings.retro;
      display.setRetro(settings.retro);
    } else if (k === 'KeyV') {
      settings.sound = !settings.sound;
      sound.setEnabled(settings.sound);
    } else return false;
    saveSettings(settings);
    return true;
  }

  protected get typing() {
    return false;
  }

  protected get blink() {
    return Math.floor(this.clock * 2.5) % 2 === 0;
  }

  protected typed(_chars: string[]) {}
  protected abstract key(code: string): void;
  protected abstract draw(g: Gfx): void;
}

