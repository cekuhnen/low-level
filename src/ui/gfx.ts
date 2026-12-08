// Drawing helpers on the 320 x 200 logical screen.
import { drawText, textWidth, type FontName } from './font';

export const W = 320;
export const H = 200;
/** A logical pixel is this much taller than wide on screen (320 x 200 shown at 4:3). */
export const PIXEL_ASPECT = 1.2;

export class Gfx {
  constructor(readonly ctx: CanvasRenderingContext2D) {}

  rect(x: number, y: number, w: number, h: number, color: string) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x, y, w, h);
  }

  frame(x: number, y: number, w: number, h: number, color: string, t = 1) {
    this.rect(x, y, w, t, color);
    this.rect(x, y + h - t, w, t, color);
    this.rect(x, y, t, h, color);
    this.rect(x + w - t, y, t, h, color);
  }

  /** Raised or sunken box with light and dark edges. */
  bevel(x: number, y: number, w: number, h: number, fill: string, hi: string, lo: string, sunken = false) {
    this.rect(x, y, w, h, fill);
    this.rect(x, y, w, 1, sunken ? lo : hi);
    this.rect(x, y, 1, h, sunken ? lo : hi);
    this.rect(x, y + h - 1, w, 1, sunken ? hi : lo);
    this.rect(x + w - 1, y, 1, h, sunken ? hi : lo);
  }

  line(x1: number, y1: number, x2: number, y2: number, color: string, width = 1) {
    const c = this.ctx;
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
  }

  polyline(pts: [number, number][], color: string, width = 1) {
    if (pts.length < 2) return;
    const c = this.ctx;
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.stroke();
  }

  poly(pts: [number, number][], fill: string) {
    const c = this.ctx;
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
    c.fill();
  }

  /** A circle that looks round on screen: `r` is the horizontal radius in logical pixels. */
  circle(x: number, y: number, r: number, fill?: string, stroke?: string, width = 1) {
    const c = this.ctx;
    c.beginPath();
    c.ellipse(x, y, r, r / PIXEL_ASPECT, 0, 0, Math.PI * 2);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    }
  }

  /** Point at on-screen distance `r` from (x, y) at clock angle `deg` (0 = up, clockwise). */
  polar(x: number, y: number, r: number, deg: number): [number, number] {
    const a = (deg * Math.PI) / 180;
    return [x + Math.sin(a) * r, y - (Math.cos(a) * r) / PIXEL_ASPECT];
  }

  needle(x: number, y: number, r: number, deg: number, color: string, width = 1) {
    const [px, py] = this.polar(x, y, r, deg);
    this.line(x, y, px, py, color, width);
  }

  text(s: string, x: number, y: number, color: string, font: FontName = 'big', align: 'left' | 'center' | 'right' = 'left') {
    const w = textWidth(s, font);
    const ox = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    drawText(this.ctx, s, ox, y, color, font);
  }

  clip(x: number, y: number, w: number, h: number, fn: () => void) {
    const c = this.ctx;
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    fn();
    c.restore();
  }

  clipCircle(x: number, y: number, r: number, fn: () => void) {
    const c = this.ctx;
    c.save();
    c.beginPath();
    c.ellipse(x, y, r, r / PIXEL_ASPECT, 0, 0, Math.PI * 2);
    c.clip();
    fn();
    c.restore();
  }
}
