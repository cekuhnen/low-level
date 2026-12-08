// Keyboard input by physical key position (KeyboardEvent.code), so the same
// layout works on US, German and other keyboards.

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Escape', 'Enter', 'Backspace', 'Equal', 'Minus',
]);

export class Input {
  private down = new Set<string>();
  private pressed: { code: string; char: string | null }[] = [];
  private clicks: [number, number][] = [];
  shift = false;

  constructor(target: Window, clickTarget: HTMLElement, toLogical: (x: number, y: number) => [number, number]) {
    target.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return; // leave browser and system shortcuts alone
      this.shift = e.shiftKey;
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.push({ code: e.code, char: e.key.length === 1 ? e.key : null });
      this.down.add(e.code);
    });
    target.addEventListener('keyup', (e) => {
      this.shift = e.shiftKey;
      this.down.delete(e.code);
    });
    target.addEventListener('blur', () => this.down.clear());
    clickTarget.addEventListener('mousedown', (e) => this.clicks.push(toLogical(e.clientX, e.clientY)));
  }

  held(code: string): boolean {
    return this.down.has(code);
  }

  /** Keys pressed since the last call. */
  takePressed(): string[] {
    return this.takeKeys().map((k) => k.code);
  }

  /** Keys pressed since the last call, in order, with the printable character each typed. */
  takeKeys(): { code: string; char: string | null }[] {
    const p = this.pressed;
    this.pressed = [];
    return p;
  }

  /** Put keys back for the next screen to read. */
  requeue(keys: { code: string; char: string | null }[]) {
    this.pressed.unshift(...keys);
  }

  takeClicks(): [number, number][] {
    const c = this.clicks;
    this.clicks = [];
    return c;
  }
}
