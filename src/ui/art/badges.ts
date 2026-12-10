// Duty assignment patches, drawn by us from the real US Army shoulder sleeve insignia,
// simplified to a few shapes. Each fills the box it is given (about 26 x 28 logical pixels).

import type { Gfx } from '../gfx';
import type { Box } from '../widgets';

export type Duty = 'training' | 'seasia' | 'camerica' | 'mideast' | 'europe';

const K = '#000000', WH = '#ffffff', Y = '#f8d020', R = '#d82020', B = '#2038b0', GOLD = '#e8a020';

/** Map 0..1 box coordinates to logical pixels. */
function at(b: Box) {
  return (u: number, v: number): [number, number] => [b.x + u * b.w, b.y + v * b.h];
}

function outline(g: Gfx, pts: [number, number][], fill: string, edge = K) {
  g.poly(pts, fill);
  g.polyline([...pts, pts[0]], edge, 0.8);
}

/** Army aviation training: blue shield with gold border and a winged rotor. */
function training(g: Gfx, b: Box) {
  const p = at(b);
  const shield: [number, number][] = [p(0.1, 0.1), p(0.9, 0.1), p(0.9, 0.55), p(0.5, 0.95), p(0.1, 0.55)];
  outline(g, shield, GOLD);
  outline(g, [p(0.2, 0.18), p(0.8, 0.18), p(0.8, 0.53), p(0.5, 0.83), p(0.2, 0.53)], B, GOLD);
  // wings
  g.poly([p(0.5, 0.42), p(0.24, 0.32), p(0.3, 0.42), p(0.24, 0.45), p(0.5, 0.52)], GOLD);
  g.poly([p(0.5, 0.42), p(0.76, 0.32), p(0.7, 0.42), p(0.76, 0.45), p(0.5, 0.52)], GOLD);
  // rotor
  g.rect(p(0.3, 0)[0], p(0, 0.27)[1], b.w * 0.4, 1, GOLD);
  g.rect(p(0.49, 0)[0], p(0, 0.27)[1], 1.2, b.h * 0.3, GOLD);
}

/** 1st Cavalry Division: yellow shield, black diagonal, black horse's head. */
function firstCav(g: Gfx, b: Box) {
  const p = at(b);
  const shield: [number, number][] = [p(0.04, 0.12), p(0.5, 0.04), p(0.96, 0.12), p(0.92, 0.58), p(0.5, 0.96), p(0.08, 0.58)];
  outline(g, shield, Y);
  g.clip(b.x, b.y, b.w, b.h, () => {
    g.ctx.save();
    g.ctx.beginPath();
    shield.forEach(([x, y], i) => (i ? g.ctx.lineTo(x, y) : g.ctx.moveTo(x, y)));
    g.ctx.closePath();
    g.ctx.clip();
    g.poly([p(0, 0.18), p(0.2, 0.05), p(1, 0.8), p(0.82, 1)], K);
    g.ctx.restore();
  });
  // horse's head, facing left, upper right
  g.poly([p(0.62, 0.14), p(0.74, 0.1), p(0.86, 0.2), p(0.88, 0.42), p(0.78, 0.4), p(0.74, 0.3), p(0.62, 0.36), p(0.56, 0.28)], K);
  g.polyline([p(0.04, 0.12), p(0.5, 0.04), p(0.96, 0.12), p(0.92, 0.58), p(0.5, 0.96), p(0.08, 0.58), p(0.04, 0.12)], K, 0.8);
}

/** 82nd Airborne: AIRBORNE tab over a red square with a blue disc and white AA. */
function airborne82(g: Gfx, b: Box) {
  const p = at(b);
  outline(g, [p(0.08, 0.02), p(0.92, 0.02), p(0.92, 0.18), p(0.08, 0.18)], B);
  g.rect(p(0.2, 0)[0], p(0, 0.09)[1], b.w * 0.6, 1, WH);
  outline(g, [p(0.08, 0.24), p(0.92, 0.24), p(0.92, 0.98), p(0.08, 0.98)], R);
  const [cx, cy] = p(0.5, 0.61);
  g.circle(cx, cy, b.w * 0.34, WH);
  g.circle(cx, cy, b.w * 0.29, B);
  g.text('AA', cx, cy - 3, WH, 'big', 'center');
}

/** 101st Airborne: AIRBORNE tab over a black shield with a white eagle's head. */
function airborne101(g: Gfx, b: Box) {
  const p = at(b);
  outline(g, [p(0.08, 0.02), p(0.92, 0.02), p(0.92, 0.16), p(0.08, 0.16)], K, '#606060');
  g.rect(p(0.2, 0)[0], p(0, 0.08)[1], b.w * 0.6, 1, Y);
  const shield: [number, number][] = [p(0.08, 0.3), p(0.3, 0.2), p(0.7, 0.2), p(0.92, 0.3), p(0.9, 0.7), p(0.5, 0.98), p(0.1, 0.7)];
  outline(g, shield, K, '#606060');
  // eagle's head looking left: white head, yellow beak, red tongue
  g.poly([p(0.34, 0.42), p(0.5, 0.3), p(0.7, 0.34), p(0.76, 0.6), p(0.66, 0.84), p(0.5, 0.74), p(0.52, 0.56), p(0.4, 0.54)], WH);
  g.poly([p(0.34, 0.42), p(0.2, 0.5), p(0.3, 0.56), p(0.4, 0.54)], Y);
  g.poly([p(0.26, 0.52), p(0.34, 0.54), p(0.3, 0.56)], R);
  g.rect(p(0.5, 0)[0], p(0, 0.4)[1], 1.2, 1.2, K);
}

/** 3rd Armored Division: yellow, blue and red triangle with a black 3, track, gun and bolt. */
function armored3(g: Gfx, b: Box) {
  const p = at(b);
  const top = p(0.5, 0.04), bl = p(0.03, 0.96), br = p(0.97, 0.96);
  const ml = p(0.27, 0.5), mr = p(0.73, 0.5), mb = p(0.5, 0.96);
  g.poly([top, mr, ml], Y);
  g.poly([ml, p(0.5, 0.5), mb, bl], B);
  g.poly([p(0.5, 0.5), mr, br, mb], R);
  g.polyline([top, br, bl, top], K, 0.8);
  g.text('3', top[0], top[1] + b.h * 0.18, K, 'small', 'center');
  // track, gun and lightning bolt
  g.rect(p(0.24, 0)[0], p(0, 0.6)[1], b.w * 0.52, b.h * 0.1, K);
  g.line(p(0.3, 0.56)[0], p(0, 0.56)[1], p(0.7, 0.5)[0], p(0, 0.5)[1], K, 1);
  g.polyline([p(0.62, 0.68), p(0.46, 0.8), p(0.56, 0.8), p(0.4, 0.92)], K, 1);
}

export function drawDutyPatch(g: Gfx, b: Box, d: Duty) {
  ({ training, seasia: firstCav, camerica: airborne82, mideast: airborne101, europe: armored3 })[d](g, b);
}
