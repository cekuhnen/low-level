// Full-screen displays drawn during flight: the sector map, the pause card
// with controls, and the flight result card.

import { PAL } from '../render/palette';
import type { Heli } from '../sim/flight';
import { CELL, HALF, gridRef, type World } from '../sim/terrain';
import { SYSTEMS } from '../sim/damage';
import { Gfx, W, H } from './gfx';
import { drawAirframeTop } from './art/apache';
import { drawIcon, type Icon } from './art/icons';
import { grooves, inset, METAL, PAPER, PAPER_COLORS, paperPage, plate } from './theme';
import { button, choiceRow, type Hits } from './widgets';
import { drawBaseLabels, drawCross, drawHeliMarker, drawTerrainMap, drawTroops, toScreen, type MapTroop, type MapView } from './mapdraw';

export const SECTOR_VIEW: MapView = { x: 44, y: 4, w: 240, h: 180, cx: 0, cz: 0, scale: (2 * HALF) / 240 };

export interface MapObjective {
  x: number;
  z: number;
  name: string;
  done: boolean;
}

/** Objective markers: a flashing box, green once achieved. */
export function drawObjectives(g: Gfx, v: MapView, objectives: MapObjective[], clock: number) {
  const blink = Math.floor(clock * 2) % 2 === 0;
  for (const o of objectives) {
    const [x, y] = toScreen(v, o.x, o.z);
    const c = o.done ? PAL.white : PAL.violet;
    if (o.done || blink) g.frame(Math.round(x) - 4, Math.round(y) - 3, 9, 7, c);
    g.text(o.name, Math.round(x), Math.round(y) + 5, c, 'small', 'center');
  }
}

export function drawSectorMap(g: Gfx, world: World, h: Heli, insX: number, insZ: number, clock: number, accelerated: boolean, objectives: MapObjective[] = [], troops: MapTroop[] = []) {
  g.rect(0, 0, W, H, PAL.blue);
  const v = SECTOR_VIEW;
  drawTerrainMap(g, world, v, PAL.grass);
  // grid
  for (let i = 0; i <= 12; i++) {
    const [gx] = toScreen(v, -HALF + i * CELL, 0);
    const [, gy] = toScreen(v, 0, -HALF + i * CELL);
    g.rect(Math.round(gx), v.y, 1, v.h, 'rgba(0,0,0,0.35)');
    g.rect(v.x, Math.round(gy), v.w, 1, 'rgba(0,0,0,0.35)');
  }
  for (let i = 0; i < 12; i++) {
    const label = String(i + 1).padStart(2, '0');
    const [cx] = toScreen(v, -HALF + (i + 0.5) * CELL, 0);
    g.text(label, cx, v.y + v.h + 3, PAL.white, 'small', 'center');
    const [, cy] = toScreen(v, 0, HALF - (i + 0.5) * CELL);
    g.text(label, v.x - 4, cy - 2, PAL.white, 'small', 'right');
  }
  g.frame(v.x - 1, v.y - 1, v.w + 2, v.h + 2, PAL.white);
  drawBaseLabels(g, world, v);
  drawTroops(g, v, troops, clock);
  drawObjectives(g, v, objectives, clock);
  const blink = Math.floor(clock * 3) % 2 === 0;
  const [hx, hy] = toScreen(v, h.x, h.z);
  if (blink) drawHeliMarker(g, hx, hy, h.heading, PAL.yellow, 3);
  const [ix, iy] = toScreen(v, insX, insZ);
  drawCross(g, ix, iy, 5, PAL.red);

  // side panel
  g.text('SECTOR', 302, 8, PAL.white, 'small', 'center');
  g.text('MAP', 302, 15, PAL.white, 'small', 'center');
  g.text('YOU', 302, 32, PAL.yellow, 'small', 'center');
  g.text(gridRef(h.x, h.z), 302, 39, PAL.yellow, 'small', 'center');
  g.text('INS', 302, 54, PAL.red, 'small', 'center');
  g.text(gridRef(insX, insZ), 302, 61, PAL.red, 'small', 'center');
  g.text('ARROWS', 302, 80, PAL.white, 'small', 'center');
  g.text('OR CLICK', 302, 87, PAL.white, 'small', 'center');
  g.text('MOVE INS', 302, 94, PAL.white, 'small', 'center');
  g.text('= FAST', 302, 110, accelerated ? PAL.yellow : PAL.white, 'small', 'center');
  g.text('TIME', 302, 117, accelerated ? PAL.yellow : PAL.white, 'small', 'center');
  if (accelerated) g.text('X2', 302, 126, PAL.yellow, 'big', 'center');
  g.text('M BACK', 302, 150, PAL.white, 'small', 'center');
  g.text('STILL', 16, 8, PAL.amber, 'small', 'center');
  g.text('FLYING', 16, 15, PAL.amber, 'small', 'center');
}

function cardBox(g: Gfx, x: number, y: number, w: number, h: number) {
  g.ctx.globalAlpha = 0.85;
  g.rect(0, 0, W, H, PAL.black);
  g.ctx.globalAlpha = 1;
  g.bevel(x, y, w, h, '#f0f0f0', PAL.white, PAL.grey);
}

const KEYS: [string, string][] = [
  ['ARROWS', 'CYCLIC: PITCH AND ROLL'],
  ['W / S', 'COLLECTIVE UP / DOWN'],
  ['SHIFT', 'WITH W OR S: FAST'],
  ['A D X', 'TAIL ROTOR LEFT / RIGHT / STOP'],
  ['Z   L', 'HOVER HOLD / HEIGHT HOLD'],
  ['1  2', 'PORT / STARBOARD ENGINE'],
  ['3', 'ROTOR ENGAGE / DISENGAGE'],
  ['SPACE', 'LOCK TARGET / FIRE'],
  ['TAB', 'NEXT TARGET, SHIFT+TAB BACK'],
  ['4 5 6 7', 'AIM-9 / FFR / HELLFIRE / GUN'],
  ['F C  SHIFT', 'FLARE / CHAFF, SHIFT: JAMMER'],
  ['Q R E', 'LOOK LEFT / AHEAD / RIGHT'],
  ['N   M', 'COMMS / CAMERA / SECTOR MAP'],
  ['H   U', 'FULL HUD VIEW / WINDOW HUD'],
  ['V   O', 'SOUND / RETRO PIXELS'],
  ['P  ESC', 'PAUSE'],
];

export interface PauseInfo {
  realisticFlight: boolean;
  realisticLanding: boolean;
  pedalMode: 'tap' | 'hold';
  classicSight: boolean;
  autoFire: boolean;
  retro: boolean;
  sound: boolean;
}

export function card(g: Gfx, x: number, y: number, w: number, h: number) {
  cardBox(g, x, y, w, h);
}

export function drawPause(g: Gfx, p: PauseInfo) {
  cardBox(g, 20, 8, 280, 184);
  g.text('LOW LEVEL - PAUSED', 160, 13, PAL.blue, 'big', 'center');
  g.rect(28, 22, 264, 1, PAL.grey);
  KEYS.forEach(([k, d], i) => {
    g.text(k, 30, 26 + i * 8, PAL.darkRed);
    g.text(d, 110, 26 + i * 8, PAL.black);
  });
  const y = Math.round(26 + KEYS.length * 8 + 3);
  g.rect(28, y - 2, 264, 1, PAL.grey);
  g.text(`F  FLIGHT: ${p.realisticFlight ? 'REALISTIC' : 'EASY'}`, 30, y + 1, PAL.blue);
  g.text(`G  LANDING: ${p.realisticLanding ? 'REALISTIC' : 'EASY'}`, 30, y + 9, PAL.blue);
  g.text(`T  TAIL ROTOR: ${p.pedalMode === 'hold' ? 'HOLD KEY' : 'TAP KEY'}`, 30, y + 17, PAL.blue);
  g.text(`K  SIGHT: ${p.classicSight ? 'CLASSIC 1989' : 'MODERN'}`, 30, y + 25, PAL.blue);
  g.text('N  ABORT MISSION', 200, y + 1, PAL.blue);
  g.text('P  CONTINUE', 200, y + 9, PAL.blue);
  g.text(`B  GUN: ${p.autoFire ? 'AUTO' : 'BURST'}`, 200, y + 25, PAL.blue);
}

export interface ResultInfo {
  elapsed: number;
  crashed: boolean;
  /** Rich text lines: "You landed {ink:perfectly}." */
  lines: string[];
}

/** Full paper page after the flight ends. */
export function drawResult(g: Gfx, r: ResultInfo, hits: Hits, done: () => void) {
  paperPage(g);
  const t = Math.floor(r.elapsed);
  g.text('MISSION RESULT SUMMARY:', W / 2, 30, PAPER.ink, 'bold', 'center');
  g.text(`------ ELAPSED TIME ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} ------`, W / 2, 40, '#801818', 'bold', 'center');
  let y = 58;
  for (const l of r.lines) {
    g.text('*', 26, y, PAPER.ink, 'bold');
    y += g.rich(l, 38, y, W - 56, PAPER.text, { ...PAPER_COLORS, ink: PAPER.ink }) + 2;
  }
  button(g, hits, { x: 70, y: 176, w: 180, h: 14 }, 'PRESS SPACE TO CONTINUE', done, { style: 'grey' });
}

export interface ChallengeInfo {
  base: string;
  password: string;
  reply: string;
  clock: number;
}

/** A base on the radio asks for the countersign; the flight waits for the answer. */
export function drawChallenge(g: Gfx, c: ChallengeInfo) {
  const x = 50, y = 46, w = 220, h = 76;
  g.ctx.globalAlpha = 0.9;
  g.rect(x, y, w, h, '#031008');
  g.ctx.globalAlpha = 1;
  g.frame(x, y, w, h, PAL.crtLine);
  g.text(`${c.base} CALLING`, 160, y + 6, PAL.crtLine, 'small', 'center');
  g.text(`HALT! PASSWORD: ${c.password}`, 160, y + 18, PAL.yellow, 'big', 'center');
  g.text('COUNTERSIGN:', x + 14, y + 36, PAL.crtLine);
  g.text(c.reply, x + 92, y + 36, PAL.white);
  if (Math.floor(c.clock * 2.5) % 2 === 0) g.rect(x + 92 + c.reply.length * 6, y + 43, 5, 1, PAL.white);
  g.text('TYPE IT AND PRESS ENTER. A WRONG ANSWER', 160, y + 54, PAL.grey, 'small', 'center');
  g.text('OR ESC AND THE BASE GUNS FIRE ON YOU', 160, y + 61, PAL.grey, 'small', 'center');
}

export interface LandedInfo {
  place: string;
  /** Friendly and willing: rearm, refuel and repair offered. */
  serviceable: boolean;
  /** A base of ours that refuses service after a wrong countersign. */
  refused: boolean;
  damaged: boolean;
  inspect: boolean;
  systems: number[];
  note: string;
  fuel: number;
  stores: { sidewinder: number; rockets: number; hellfire: number; cannon: number; chaff: number; flares: number };
  elapsed: number;
}

/** After shutting down: inspect, take off, rearm and refuel, repair, or leave the aircraft.
 * `act` takes the key the choice stands for (Digit1 to Digit5). */
export function drawLanded(g: Gfx, l: LandedInfo, hits: Hits, act: (code: string) => void) {
  if (l.inspect) return drawDamage(g, l, hits, () => act('Digit1'));
  paperPage(g);
  g.text(`ON THE GROUND - ${l.place}`, 12, 6, PAPER.ink, 'bold');
  const t = Math.floor(l.elapsed);
  g.text(`MISSION TIME ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}   FUEL ${l.fuel} GAL`, W - 12, 19, PAPER.text, 'small', 'right');
  g.text('WHAT NEXT, PILOT?', 12, 18, PAPER.ink, 'bold');
  const rows: [Icon, string, string, string, boolean][] = [
    ['inspect', 'Digit1', '1  Inspect the aircraft', 'Walk round your machine and look for damage.', true],
    ['takeoff', 'Digit4', '2  Take off again', 'Back into the air, as you are.', true],
    ['rearm', 'Digit2', '3  Rearm and refuel', 'Six minutes. Damage stays as it is.', l.serviceable],
    ['repair', 'Digit3', '4  Rearm, refuel and repair', 'Twenty minutes. {red:The enemy has time to reinforce.}', l.serviceable && l.damaged],
    ['walk', 'Digit5', '5  Leave the aircraft', l.serviceable ? 'Call it a day and end the mission here.' : 'End the mission. {red:Away from a friendly base you risk capture.}', true],
  ];
  rows.forEach(([icon, code, title, text, on], i) => {
    choiceRow(g, hits, { x: 4, y: 28 + i * 31, w: W - 8, h: 30 }, (b) => drawIcon(g, b, icon), title, text, () => act(code), { disabled: !on, picW: 32 });
  });
  const msg = l.note || (l.refused ? 'THE GROUND CREW WILL NOT SERVE YOU' : !l.serviceable ? 'NO GROUND CREW OUT HERE' : '');
  if (msg) g.text(msg, W / 2, 186, l.refused ? PAPER.red : PAPER.blue, 'bold', 'center');
}

/** Where each system sits on the top-down drawing, in its square units. */
const SYSTEM_SPOT: [number, number][] = [
  [0, 76], [0, 9], [0, 30], [0, 18], [0, 55], [-30, 90], [30, 90],
  [-15, 102], [15, 102], [0, 112], [0, 124], [-6, 140], [6, 140], [4, 192],
];

/** Lamp rows grouped as on the airframe: rotor; nose; wings and engines; aft; tail rotor. */
const DAMAGE_GROUPS = [[0], [1, 2, 3, 4], [6, 5, 8, 7], [9, 10, 11, 12], [13]];

const LAMP = [[PAL.green, '#a0ffa0'], [PAL.amber, '#ffd080'], [PAL.red, '#ff8080']] as const;

/** Systems damage on the metal console: the airframe with hit areas lit, three lamps a system. */
export function drawDamage(g: Gfx, l: LandedInfo, hits: Hits, done: () => void) {
  g.rect(0, 0, W, H, METAL.lo);
  plate(g, 0, 0, W, 182, false);
  grooves(g, 0, 182, W, 18);
  inset(g, 5, 5, 104, 150);
  const v = { cx: 57, top: 8, s: 0.72 };
  g.clip(5, 5, 104, 150, () => {
    drawAirframeTop(g, v, null, null);
    const blink = Math.floor(performance.now() / 300) % 2 === 0;
    l.systems.forEach((st, i) => {
      if (!st || (st === 1 && !blink)) return;
      const [x, y] = SYSTEM_SPOT[i];
      g.circle(v.cx + x * v.s, v.top + (y * v.s) / 1.2, 5, st === 2 ? 'rgba(255,40,40,0.75)' : 'rgba(255,170,40,0.7)');
    });
  });
  inset(g, 5, 160, 104, 20);
  const s = l.stores;
  g.text(`FUEL ${l.fuel}  GUN ${s.cannon}`, 57, 163, METAL.readout, 'small', 'center');
  g.text(`HEL ${s.hellfire} FFR ${s.rockets} AIM ${s.sidewinder}`, 57, 172, METAL.readout, 'small', 'center');

  inset(g, 116, 5, 198, 13);
  g.text('SYSTEMS DAMAGE', 215, 8, PAL.green, 'bold', 'center');
  let y = 24;
  for (const group of DAMAGE_GROUPS) {
    inset(g, 168, y - 1, 146, group.length * 9 + 1);
    for (const i of group) {
      for (let k = 0; k < 3; k++) {
        const x = 120 + k * 15;
        g.rect(x, y, 12, 7, PAL.white);
        g.rect(x + 1, y + 1, 10, 5, l.systems[i] === k ? LAMP[k][0] : PAL.black);
      }
      g.text(SYSTEMS[i], 172, y, PAL.green, 'bold');
      y += 9;
    }
    y += 3;
  }
  g.text('OK  HIT  GONE', 142, 172, METAL.hi, 'small', 'center');
  button(g, hits, { x: 214, y: 185, w: 100, h: 12 }, 'CONTINUE', done, { style: 'blue' });
}
