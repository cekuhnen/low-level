// Full-screen displays drawn during flight: the sector map, the pause card
// with controls, and the flight result card.

import { PAL } from '../render/palette';
import type { Heli } from '../sim/flight';
import { CELL, HALF, gridRef, type World } from '../sim/terrain';
import { SYSTEMS } from '../sim/damage';
import { Gfx, W, H } from './gfx';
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
  lines: string[];
}

export function drawResult(g: Gfx, r: ResultInfo) {
  cardBox(g, 40, 40, 240, 120);
  const t = Math.floor(r.elapsed);
  g.text('FLIGHT RESULT', 160, 48, PAL.blue, 'big', 'center');
  g.text(`ELAPSED TIME ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, 160, 58, PAL.black, 'big', 'center');
  g.rect(50, 68, 220, 1, PAL.grey);
  r.lines.forEach((l, i) => g.text(l, 54, 76 + i * 11, r.crashed ? PAL.red : PAL.black));
  g.text('PRESS SPACE FOR DEBRIEF', 160, 146, PAL.blue, 'big', 'center');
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

const SYSTEM_STATE = [['OK', PAL.green], ['DAMAGED', PAL.amber], ['DESTROYED', PAL.red]] as const;

/** After shutting down: inspect, rearm and refuel, repair, take off or leave the aircraft. */
export function drawLanded(g: Gfx, l: LandedInfo) {
  cardBox(g, 30, 14, 260, 172);
  g.text('ON THE GROUND', 160, 20, PAL.blue, 'big', 'center');
  g.text(l.place, 160, 30, PAL.black, 'big', 'center');
  const t = Math.floor(l.elapsed);
  g.text(`MISSION TIME ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}   FUEL ${l.fuel} GAL`, 160, 40, PAL.darkGrey, 'small', 'center');
  g.rect(38, 48, 244, 1, PAL.grey);
  if (l.inspect) {
    SYSTEMS.forEach((name, i) => {
      const col = i < 7 ? 0 : 1;
      const y = 54 + (i % 7) * 9;
      const [word, color] = SYSTEM_STATE[l.systems[i]];
      g.text(name, 42 + col * 124, y, PAL.black, 'small');
      g.text(word, 160 + col * 124, y, color, 'small', 'right');
    });
    const s = l.stores;
    g.text(`AIM-9 ${s.sidewinder}  FFR ${s.rockets}  HEL ${s.hellfire}  GUN ${s.cannon}  CHAFF ${s.chaff}  FLARE ${s.flares}`, 160, 120, PAL.darkGrey, 'small', 'center');
  } else {
    const opt = (key: string, text: string, on: boolean, y: number) => {
      g.text(key, 60, y, on ? PAL.darkRed : PAL.grey);
      g.text(text, 76, y, on ? PAL.black : PAL.grey);
    };
    opt('1', 'INSPECT THE AIRCRAFT', true, 56);
    opt('2', 'REARM AND REFUEL', l.serviceable, 68);
    opt('3', l.damaged ? 'REPAIR' : 'REPAIR - NOTHING TO FIX', l.serviceable && l.damaged, 80);
    opt('4', 'TAKE OFF', true, 92);
    opt('5', 'LEAVE THE AIRCRAFT', true, 104);
    if (l.refused) g.text('THE GROUND CREW WILL NOT SERVE YOU', 160, 120, PAL.red, 'small', 'center');
    else if (!l.serviceable) g.text('NO GROUND CREW OUT HERE', 160, 120, PAL.darkGrey, 'small', 'center');
    else g.text('REPAIRS GIVE THE ENEMY TIME TO REINFORCE', 160, 120, PAL.darkGrey, 'small', 'center');
  }
  if (l.note) g.text(l.note, 160, 134, PAL.blue, 'big', 'center');
  g.rect(38, 150, 244, 1, PAL.grey);
  g.text(l.inspect ? '1 BACK TO THE MENU' : 'LEAVING ENDS THE MISSION', 160, 156, PAL.darkGrey, 'small', 'center');
  if (!l.serviceable && !l.inspect) g.text('AWAY FROM A FRIENDLY BASE YOU RISK CAPTURE', 160, 164, PAL.red, 'small', 'center');
}
