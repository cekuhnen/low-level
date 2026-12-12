// Keyboard input by physical key position (KeyboardEvent.code), so the same
// layout works on US, German and other keyboards. A gamepad (gamepad.ts) sends the same key
// codes from its buttons, gives analog sticks for the flight, and moves a pointer in menus.

import { flightAxes, NO_AXES, PAD_HELD, PAD_KEYS, pedalTaps, pressedSince, readPad, shapeAxis, type PadAxes, type PadMode } from './gamepad';
import { W, H } from '../ui/gfx';

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Escape', 'Enter', 'Backspace', 'Equal', 'Minus',
]);

export interface KeyPress {
  code: string;
  char: string | null;
  /** Shift was down at the moment of the press. */
  shift: boolean;
}

export class Input {
  private down = new Set<string>();
  private pressed: KeyPress[] = [];
  private clicks: [number, number][] = [];
  shift = false;
  /** Last mouse position in logical pixels, null once it leaves the screen. */
  mouse: [number, number] | null = null;
  /** Flight sticks of the pad, all 0 without one. */
  axes: PadAxes = NO_AXES;
  /** The last thing touched was the pad (prompts then name pad buttons). */
  padActive = false;
  /** A pad was just connected: its name, until the game reads it. */
  padConnected: string | null = null;
  /** The pad moved the pointer lately: it is drawn, and A clicks there. */
  padPointer = false;
  private padIndex: number | null = null;
  private padPrev: boolean[] = [];
  private padHeld = new Set<string>();
  private pedalPrev = 0;
  private pointerIdle = 0;

  constructor(target: Window, clickTarget: HTMLElement, toLogical: (x: number, y: number) => [number, number]) {
    target.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return; // leave browser and system shortcuts alone
      this.shift = e.shiftKey;
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.push({ code: e.code, char: e.key.length === 1 ? e.key : null, shift: e.shiftKey });
      this.down.add(e.code);
      this.padActive = false;
    });
    target.addEventListener('keyup', (e) => {
      this.shift = e.shiftKey;
      this.down.delete(e.code);
    });
    target.addEventListener('blur', () => this.down.clear());
    clickTarget.addEventListener('mousedown', (e) => this.clicks.push(toLogical(e.clientX, e.clientY)));
    clickTarget.addEventListener('mousemove', (e) => {
      this.mouse = toLogical(e.clientX, e.clientY);
      this.padPointer = false;
    });
    clickTarget.addEventListener('mouseleave', () => (this.mouse = null));
  }

  held(code: string): boolean {
    return this.down.has(code) || this.padHeld.has(code);
  }

  /**
   * Read the gamepad, once a frame before the screen's update. Its buttons become key presses
   * for the given mode; in menus the sticks move a pointer.
   */
  poll(mode: PadMode, dt: number, pads: (Gamepad | null)[] = navigator.getGamepads?.() ?? []) {
    let pad = this.padIndex !== null ? pads[this.padIndex] : null;
    if (!pad?.connected) {
      pad = null;
      // the first pad with a button down becomes ours
      for (const p of pads) {
        if (p?.connected && p.mapping === 'standard' && p.buttons.some((b) => b.pressed)) {
          pad = p;
          this.padIndex = p.index;
          this.padPrev = []; // the press that wakes the pad counts too
          this.padConnected = p.id.replace(/\s*\(.*\)\s*$/, '') || 'CONTROLLER';
          this.padActive = true;
          break;
        }
      }
    }
    if (!pad) {
      this.padIndex = null;
      this.axes = NO_AXES;
      this.padHeld.clear();
      this.padPointer = false;
      return;
    }
    const r = readPad(pad);
    const keys = mode === 'none' ? {} : PAD_KEYS[mode];
    const pressed = pressedSince(this.padPrev, r.buttons);
    this.padPrev = r.buttons;
    if (pressed.length) this.padActive = true;
    for (const b of pressed) {
      const code = keys[b];
      if (!code) continue;
      if (code === 'Shift+Tab') this.pressed.push({ code: 'Tab', char: null, shift: true });
      else if (code === 'PadA' && this.padPointer && this.mouse) this.clicks.push([...this.mouse]);
      else this.pressed.push({ code: code === 'PadA' ? 'Enter' : code, char: null, shift: false });
    }
    this.padHeld.clear();
    for (let b = 0; b < r.buttons.length; b++) {
      const code = keys[b];
      if (r.buttons[b] && code && PAD_HELD.has(code)) this.padHeld.add(code);
    }
    if (mode === 'flight') {
      this.axes = flightAxes(r);
      for (const code of pedalTaps(this.pedalPrev, this.axes.pedal)) this.pressed.push({ code, char: null, shift: false });
      this.pedalPrev = this.axes.pedal;
      if (Object.values(this.axes).some((v) => v !== 0)) this.padActive = true;
      this.padPointer = false;
      return;
    }
    this.axes = NO_AXES;
    this.pedalPrev = 0;
    // menus: either stick moves the pointer
    const a = (i: number) => r.axes[i] ?? 0;
    const pick = (u: number, v: number) => (Math.abs(u) > Math.abs(v) ? u : v);
    const dx = shapeAxis(pick(a(0), a(2))), dy = shapeAxis(pick(a(1), a(3)));
    if (mode !== 'none' && (dx !== 0 || dy !== 0)) {
      const [x, y] = this.padPointer && this.mouse ? this.mouse : [W / 2, H / 2];
      const speed = 220 * dt;
      this.mouse = [Math.min(W - 1, Math.max(0, x + dx * speed)), Math.min(H - 1, Math.max(0, y + dy * speed))];
      this.padPointer = true;
      this.padActive = true;
      this.pointerIdle = 0;
    } else if (this.padPointer && (this.pointerIdle += dt) > 6) {
      this.padPointer = false;
      this.mouse = null;
    }
  }

  /** Keys pressed since the last call. */
  takePressed(): string[] {
    return this.takeKeys().map((k) => k.code);
  }

  /** Keys pressed since the last call, in order, with the printable character each typed. */
  takeKeys(): KeyPress[] {
    const p = this.pressed;
    this.pressed = [];
    return p;
  }

  /** Put keys back for the next screen to read. */
  requeue(keys: KeyPress[]) {
    this.pressed.unshift(...keys);
  }

  takeClicks(): [number, number][] {
    const c = this.clicks;
    this.clicks = [];
    return c;
  }
}
