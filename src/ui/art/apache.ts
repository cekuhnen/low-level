// Our own top-down drawing of the AH-64A for the arming and damage screens, with what hangs
// on each wing station, and small weapon icons. Drawn in "square" units (equal on screen
// across and down) and squashed into logical pixels, which are 1.2x taller than wide.

import { MAX_FUEL, MAX_ROUNDS, type Pod } from '../../sim/loadout';
import { PIXEL_ASPECT, type Gfx } from '../gfx';
import type { Box } from '../widgets';

export type Station = 'outer' | 'inner' | 'tips';

const C = {
  body: '#8c8c96',
  bodyHi: '#b4b4be',
  bodyLo: '#55555f',
  line: '#3a3a42',
  glass: '#283a5c',
  glassHi: '#5878a8',
  blade: 'rgba(196,196,206,0.5)',
  bladeEdge: 'rgba(230,230,240,0.8)',
  hellfire: '#7c8448',
  hellfireHi: '#a8b070',
  pod: '#566650',
  podHi: '#8a9a7a',
  winder: '#dcdcd4',
  pick: '#f8e030',
  belly: '#7a7a84',
  bay: '#24242a',
  tank: '#f08c94',
  tankHi: '#ffc4c8',
  tire: '#1c1c20',
};

/** Station x positions (square units from the centre line) and the wing's centre y. */
const STATION_X: Record<Station, number> = { inner: 20, outer: 34, tips: 49 };
const WING_Y = 90;

export interface AirframeView {
  /** Centre line, logical x. */
  cx: number;
  /** Nose, logical y. */
  top: number;
  /** Logical pixels per square unit across. */
  s: number;
}

function P(v: AirframeView, x: number, y: number): [number, number] {
  return [v.cx + x * v.s, v.top + (y * v.s) / PIXEL_ASPECT];
}

function shape(g: Gfx, v: AirframeView, pts: [number, number][], fill: string, edge?: string) {
  const p = pts.map(([x, y]) => P(v, x, y));
  g.poly(p, fill);
  if (edge) g.polyline([...p, p[0]], edge, 0.6);
}

/** The same shape on both sides of the centre line. */
function pair(g: Gfx, v: AirframeView, pts: [number, number][], fill: string, edge?: string) {
  shape(g, v, pts, fill, edge);
  shape(g, v, pts.map(([x, y]) => [-x, y]), fill, edge);
}

function rect(g: Gfx, v: AirframeView, x: number, y: number, w: number, h: number, fill: string, edge?: string) {
  shape(g, v, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], fill, edge);
}

/** A missile seen from above: body, pointed nose, small tail fins. */
function missile(g: Gfx, v: AirframeView, x: number, y0: number, len: number, w: number, fill: string, hi: string) {
  const h = w / 2;
  shape(g, v, [[x, y0], [x + h, y0 + w * 1.4], [x + h, y0 + len], [x - h, y0 + len], [x - h, y0 + w * 1.4]], fill, C.line);
  shape(g, v, [[x - h, y0 + len - 4], [x - h - 1.6, y0 + len], [x - h, y0 + len]], fill);
  shape(g, v, [[x + h, y0 + len - 4], [x + h + 1.6, y0 + len], [x + h, y0 + len]], fill);
  rect(g, v, x - h * 0.3, y0 + w * 1.6, h * 0.6, len - w * 2.4, hi);
}

function store(g: Gfx, v: AirframeView, x: number, p: Pod | 'winder') {
  if (p === 'empty') {
    rect(g, v, x - 2, WING_Y - 3, 4, 6, C.bodyLo, C.line);
    return;
  }
  if (p === 'winder') {
    missile(g, v, x, WING_Y - 16, 32, 2.6, C.winder, '#ffffff');
    // canards
    shape(g, v, [[x - 1.3, WING_Y - 9], [x - 3.2, WING_Y - 7], [x + 3.2, WING_Y - 7], [x + 1.3, WING_Y - 9]], C.winder);
    return;
  }
  if (p === 'hellfire') {
    rect(g, v, x - 6, WING_Y - 4, 12, 7, C.bodyLo, C.line); // launcher rails
    for (const dx of [-3, 3]) missile(g, v, x + dx, WING_Y - 13, 27, 3.2, C.hellfire, C.hellfireHi);
    return;
  }
  const w = p === 'rockets19' ? 9 : 6;
  const y0 = WING_Y - (p === 'rockets19' ? 12 : 9);
  const len = p === 'rockets19' ? 25 : 19;
  // pod: a cylinder with a rounded front and a flat back
  shape(g, v, [[x - w / 2 + 1.5, y0], [x + w / 2 - 1.5, y0], [x + w / 2, y0 + 2], [x + w / 2, y0 + len], [x - w / 2, y0 + len], [x - w / 2, y0 + 2]], C.pod, C.line);
  rect(g, v, x - w / 2 + 1.2, y0 + 3, 1.4, len - 5, C.podHi);
  rect(g, v, x - w / 2, y0 + len * 0.55, w, 1, C.line);
}

/** Hang the stores on the wings; returns the click box of each station pair (both sides). */
function stores(g: Gfx, v: AirframeView, load: AirframeLoad | null, pick: Station | null, clock: number): Record<Station, Box[]> {
  const boxes: Record<Station, Box[]> = { inner: [], outer: [], tips: [] };
  for (const side of [-1, 1]) {
    for (const st of ['inner', 'outer', 'tips'] as Station[]) {
      const x = side * STATION_X[st];
      if (load) store(g, v, x, st === 'tips' ? (load.sidewinders ? 'winder' : 'empty') : load[st]);
      const half = st === 'tips' ? 3.5 : 6.5;
      const [bx, by] = P(v, x - half, WING_Y - 17);
      const [ex, ey] = P(v, x + half, WING_Y + 17);
      const b = { x: Math.floor(bx), y: Math.floor(by), w: Math.ceil(ex - bx), h: Math.ceil(ey - by) };
      boxes[st].push(b);
      if (pick === st && Math.floor(clock * 3) % 3 !== 0) g.frame(b.x - 1, b.y - 1, b.w + 2, b.h + 2, C.pick);
    }
  }
  return boxes;
}

export interface AirframeLoad {
  inner: Pod;
  outer: Pod;
  sidewinders: boolean;
}

/** Draw the helicopter from above. Returns the click box of each station pair (both sides). */
export function drawAirframeTop(g: Gfx, v: AirframeView, load: AirframeLoad | null, pick: Station | null, clock = 0): Record<Station, Box[]> {
  // tail first, then the body over it
  rect(g, v, -17, 186, 34, 8, C.body, C.line); // stabiliser
  shape(g, v, [[-4, 128], [4, 128], [2.6, 204], [-2.6, 204]], C.body, C.line); // boom
  rect(g, v, -1.2, 176, 2.4, 32, C.bodyLo); // fin seen from above
  rect(g, v, 3, 178, 1.2, 28, C.bodyHi); // tail rotor, edge on
  // engines behind the wings
  pair(g, v, [[10, 70], [19, 73], [21, 112], [17, 124], [11, 122]], C.body, C.line);
  pair(g, v, [[14, 118], [19, 118], [17, 124], [12, 123]], '#2a2a30');
  // stub wings
  pair(g, v, [[10, 84], [46, 86], [46, 95], [10, 98]], C.bodyHi, C.line);
  // fuselage
  shape(g, v, [[-6, 12], [6, 12], [9, 26], [10, 60], [11, 118], [7, 132], [-7, 132], [-11, 118], [-10, 60], [-9, 26]], C.body, C.line);
  rect(g, v, -2, 64, 4, 60, C.bodyHi);
  // tandem canopy: gunner in front, pilot behind and higher
  shape(g, v, [[-5, 22], [5, 22], [6, 40], [-6, 40]], C.glass, C.line);
  shape(g, v, [[-6, 43], [6, 43], [7, 61], [-7, 61]], C.glass, C.line);
  rect(g, v, -3, 25, 2, 10, C.glassHi);
  rect(g, v, -4, 46, 2, 11, C.glassHi);
  // nose sight turret
  const [nx, ny] = P(v, 0, 9);
  g.circle(nx, ny, 5 * v.s, C.bodyLo, C.line, 0.6);
  g.circle(nx - 1.5 * v.s, ny - 1 * v.s, 1.4 * v.s, C.glassHi);

  const boxes = stores(g, v, load, pick, clock);

  // main rotor last, see-through, crossing the whole drawing
  rotor(g, v, true);
  return boxes;
}

/** The four blades, see-through; with a hub only when it faces us (seen from above). */
function rotor(g: Gfx, v: AirframeView, hub: boolean) {
  const [hx, hy] = P(v, 0, 76);
  for (const deg of [45, 135, 225, 315]) {
    const a = (deg * Math.PI) / 180;
    const dx = Math.sin(a), dy = -Math.cos(a);
    const px = -dy, py = dx; // across the blade
    const len = 100, w = 3.6;
    const q = (t: number, k: number): [number, number] => [hx + (dx * t + px * k) * v.s, hy + ((dy * t + py * k) * v.s) / PIXEL_ASPECT];
    const pts = [q(5, -w), q(len, -w), q(len + 2, 0), q(len, w), q(5, w)];
    g.poly(pts, C.blade);
    g.polyline([...pts, pts[0]], C.bladeEdge, 0.5);
  }
  if (!hub) return;
  g.circle(hx, hy, 4.5 * v.s, C.bodyLo, C.line, 0.6);
  g.circle(hx, hy, 1.8 * v.s, C.bodyHi);
}

/** A bay in the belly showing how full it is: pink from the aft end up, 0..1. */
function tank(g: Gfx, v: AirframeView, x: number, y: number, w: number, h: number, full: number) {
  rect(g, v, x, y, w, h, C.bay, C.line);
  const k = Math.max(0, Math.min(1, full));
  if (k <= 0) return;
  const fh = (h - 1) * k;
  rect(g, v, x + 0.5, y + h - 0.5 - fh, w - 1, fh, C.tank);
  rect(g, v, x + 0.5, y + h - 0.5 - fh, w - 1, Math.min(1, fh), C.tankHi);
}

export interface ArmingLoad extends AirframeLoad {
  rounds: number;
  fuel: number;
}

/**
 * Draw the helicopter from below, as the armourer sees it: the gun under the nose, the wheels,
 * and the ammo bay and two fuel cells cut away to show how full they are. The view is mirrored
 * against the top one, so the tail rotor sits on the left. Returns station click boxes.
 */
export function drawAirframeUnder(g: Gfx, v: AirframeView, load: ArmingLoad, pick: Station | null, clock = 0): Record<Station, Box[]> {
  // the rotor is above the aircraft, so behind everything from here
  rotor(g, v, false);
  // tail
  rect(g, v, -17, 186, 34, 8, C.belly, C.line); // stabiliser
  shape(g, v, [[-4, 128], [4, 128], [2.6, 204], [-2.6, 204]], C.belly, C.line); // boom
  rect(g, v, -1.2, 176, 2.4, 32, C.bodyLo); // fin, edge on
  rect(g, v, -4.2, 178, 1.2, 28, C.bodyHi); // tail rotor, edge on, on this side from below
  // tail wheel
  rect(g, v, -0.6, 168, 1.2, 6, C.line);
  rect(g, v, -1.4, 172, 2.8, 5, C.tire, C.line);
  // engines
  pair(g, v, [[10, 70], [19, 73], [21, 112], [17, 124], [11, 122]], C.belly, C.line);
  pair(g, v, [[14, 118], [19, 118], [17, 124], [12, 123]], '#2a2a30');
  // stub wings
  pair(g, v, [[10, 84], [46, 86], [46, 95], [10, 98]], C.body, C.line);
  // main gear: struts out from the sponsons, wheels
  pair(g, v, [[9, 74], [15, 75], [15, 77], [9, 77]], C.bodyLo, C.line);
  pair(g, v, [[13, 68], [17, 68], [17, 82], [13, 82]], C.tire, C.line);
  // fuselage belly with the side sponsons
  shape(g, v, [[-6, 12], [6, 12], [9, 26], [12, 44], [12, 110], [11, 118], [7, 132], [-7, 132], [-11, 118], [-12, 110], [-12, 44], [-9, 26]], C.belly, C.line);
  pair(g, v, [[9, 46], [11, 46], [11, 108], [9, 108]], C.bodyLo);
  // ammo magazine and the two fuel cells
  tank(g, v, -5, 32, 10, 15, load.rounds / MAX_ROUNDS);
  const fuel = load.fuel / MAX_FUEL;
  tank(g, v, -6, 52, 12, 26, fuel);
  tank(g, v, -6, 100, 12, 24, fuel);
  // the ammo chute from magazine to gun
  rect(g, v, -1, 26, 2, 6, C.bodyLo, C.line);
  // nose sight turret, then the chin gun under it, nearer to us
  const [nx, ny] = P(v, 0, 9);
  g.circle(nx, ny, 5 * v.s, C.bodyLo, C.line, 0.6);
  g.circle(nx + 1.5 * v.s, ny - 1 * v.s, 1.4 * v.s, C.glassHi);
  rect(g, v, -0.9, 6, 1.8, 20, C.line);
  rect(g, v, -0.4, 6.5, 0.8, 18, C.bodyHi);
  rect(g, v, -1.4, 4, 2.8, 3, C.bodyLo, C.line); // muzzle
  const [gx, gy] = P(v, 0, 25);
  g.circle(gx, gy, 3.6 * v.s, C.body, C.line, 0.6);

  return stores(g, v, load, pick, clock);
}

export type WeaponIcon = 'hellfire' | 'rockets7' | 'rockets19' | 'sidewinder';

/** A weapon as a small upright picture, filling the box (logical pixels). */
export function drawWeaponIcon(g: Gfx, b: Box, w: WeaponIcon, dim = false) {
  const col = dim ? '#606878' : '#e0e0e8';
  const hi = dim ? '#808898' : '#ffffff';
  const lo = dim ? '#404858' : '#9090a0';
  const cx = b.x + b.w / 2;
  const top = b.y + 2, bot = b.y + b.h - 2;
  const upright = (x: number, hw: number, t: number, bt: number, fins: boolean) => {
    g.poly([[x, t], [x + hw, t + hw * 2], [x + hw, bt], [x - hw, bt], [x - hw, t + hw * 2]], col);
    g.rect(x - hw, t + hw * 2, Math.max(0.6, hw * 0.6), bt - t - hw * 2, hi);
    if (fins) {
      g.poly([[x - hw, bt - 3], [x - hw - 2, bt], [x - hw, bt]], col);
      g.poly([[x + hw, bt - 3], [x + hw + 2, bt], [x + hw, bt]], col);
    }
  };
  if (w === 'hellfire') {
    upright(cx - 3, 1.6, top, bot, true);
    upright(cx + 3, 1.6, top, bot, true);
    g.rect(cx - 6, bot - 6, 12, 1, lo);
  } else if (w === 'sidewinder') {
    upright(cx, 1.4, top, bot, true);
    g.poly([[cx - 1.4, top + 5], [cx - 3.4, top + 7], [cx + 3.4, top + 7], [cx + 1.4, top + 5]], col);
  } else {
    const n = w === 'rockets19' ? 4 : 3;
    const pw = w === 'rockets19' ? 13 : 10;
    // rocket noses poking out of the pod
    for (let i = 0; i < n; i++) {
      const x = cx - pw / 2 + 2 + (i * (pw - 4)) / (n - 1);
      g.poly([[x, top], [x + 1.2, top + 3], [x - 1.2, top + 3]], hi);
    }
    g.rect(cx - pw / 2, top + 3, pw, bot - top - 3, col);
    g.rect(cx - pw / 2, top + 3, pw, 1, lo);
    g.rect(cx - pw / 2 + 1, top + 5, 1.5, bot - top - 7, hi);
    g.rect(cx - pw / 2, (top + bot) / 2 + 2, pw, 1, lo);
  }
}
