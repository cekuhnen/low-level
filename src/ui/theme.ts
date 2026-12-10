// The three looks of the screens around a flight:
//   paper - white orders and records, black headings, blue values, grey text, red warnings
//   metal - grey bevelled consoles with inset black readouts (arming, damage)
//   map   - blue frame around the sector map

import { Gfx, W, H } from './gfx';

export const PAPER = {
  bg: '#ffffff',
  ink: '#000000',
  text: '#808080',
  blue: '#1830a8',
  red: '#e01818',
  green: '#10a020',
  cyan: '#30d8c8',
  bar: '#888890',
  rule: '#888890',
} as const;

/** Colour names usable in rich text on paper: "{red:SA-7}". */
export const PAPER_COLORS: Record<string, string> = {
  ink: PAPER.ink, blue: PAPER.blue, red: PAPER.red, green: PAPER.green, grey: PAPER.text,
};

export const METAL = {
  face: '#6c6c76',
  faceB: '#62626c',
  hi: '#b0b0ba',
  lo: '#2c2c34',
  dark: '#44444c',
  inset: '#000000',
  readout: '#38e0f0',
  label: '#ffffff',
  sky: '#2030c0',
  skyHi: '#5870f0',
  title: '#f8e030',
  green: '#20b030',
  greenHi: '#80f088',
  red: '#c01818',
  redHi: '#ff6050',
} as const;

export function paperPage(g: Gfx) {
  g.rect(0, 0, W, H, PAPER.bg);
}

/** Grey strip across the top of a paper page, for the button bar. */
export function paperBar(g: Gfx, h = 15) {
  g.rect(0, 0, W, h, PAPER.bar);
  g.rect(0, h, W, 1, PAPER.ink);
}

export function rule(g: Gfx, x: number, y: number, w: number) {
  g.rect(x, y, w, 1, PAPER.rule);
}

/** Raised metal plate: dithered face, light top-left edge, dark bottom-right edge, rivets. */
export function plate(g: Gfx, x: number, y: number, w: number, h: number, rivets = true) {
  g.dither(x, y, w, h, METAL.face, METAL.faceB);
  g.rect(x, y, w, 1, METAL.hi);
  g.rect(x, y, 1, h, METAL.hi);
  g.rect(x, y + h - 1, w, 1, METAL.lo);
  g.rect(x + w - 1, y, 1, h, METAL.lo);
  if (rivets) for (const [rx, ry] of [[x + 3, y + 3], [x + w - 4, y + 3], [x + 3, y + h - 4], [x + w - 4, y + h - 4]]) rivet(g, rx, ry);
}

export function rivet(g: Gfx, x: number, y: number) {
  g.rect(x, y, 1, 1, METAL.hi);
  g.rect(x + 1, y + 1, 1, 1, METAL.lo);
}

/** Sunken black window for readouts and drawings. */
export function inset(g: Gfx, x: number, y: number, w: number, h: number, fill: string = METAL.inset) {
  g.rect(x - 1, y - 1, w + 2, h + 2, METAL.lo);
  g.rect(x, y, w, h, fill);
  g.rect(x - 1, y + h, w + 2, 1, METAL.hi);
  g.rect(x + w, y - 1, 1, h + 2, METAL.hi);
}

/** Horizontal grooves, like the ribbed strip under the original's consoles. */
export function grooves(g: Gfx, x: number, y: number, w: number, h: number) {
  g.rect(x, y, w, h, METAL.dark);
  for (let yy = y + 1; yy < y + h - 1; yy += 3) {
    g.rect(x, yy, w, 1, METAL.lo);
    g.rect(x, yy + 1, w, 1, METAL.face);
  }
}
