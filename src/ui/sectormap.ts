// The full sector map page, shared by the briefing and the flight: 12 x 12 grid cells at true
// shape, framed by blue edge bars with boxed grid numbers, big outlined symbols over quiet
// relief, and a side panel with grid references, a legend and the keys.

import { PAL } from '../render/palette';
import { CELL, HALF, SECTOR, gridRef, type World } from '../sim/terrain';
import { Gfx, H, W } from './gfx';
import { drawBaseLabels, drawCross, drawHeliSprite, drawTerrainMap, drawTroops, drawTroopSymbol, toScreen, TROOP_GOLD, type MapTroop, type MapView, type TroopSymbol } from './mapdraw';

/** One cell is 18 by 15 logical pixels, which is square on the 4:3 screen. */
const CELL_W = 18;
const CELL_H = 15;
const BAR = 14;
const TOP = 3;
const BAR_BLUE = '#1838a8';
const PANEL_X = BAR * 2 + CELL_W * 12 + 2;

/** Where the map sits on screen. Worked out on use, because the sector can be resized. */
export function sectorView(): MapView {
  return { x: BAR, y: TOP, w: CELL_W * 12, h: CELL_H * 12, cx: 0, cz: 0, scale: SECTOR / (CELL_W * 12) };
}

export interface MapObjective {
  x: number;
  z: number;
  name: string;
  done: boolean;
}

export interface PanelLine {
  label: string;
  value: string;
  color: string;
}

export interface SectorPage {
  world: World;
  clock: number;
  objectives: MapObjective[];
  troops: MapTroop[];
  /** The helicopter, blinking, in flight. */
  heli?: { x: number; z: number; heading: number };
  /** The INS waypoint cross. */
  ins?: { x: number; z: number };
  /** A blinking cross on the home base, in the briefing. */
  markHome?: boolean;
  /** Grid references at the top of the side panel. */
  lines: PanelLine[];
  /** Short key hints at the foot of the side panel, two to a line at most. */
  keys: [string, string][];
  /** A warning at the top of the panel, such as STILL FLYING. */
  note?: string;
}

/** Objective markers: a flashing box with its name, white once achieved. */
export function drawObjectives(g: Gfx, v: MapView, objectives: MapObjective[], clock: number) {
  const blink = Math.floor(clock * 2) % 2 === 0;
  for (const o of objectives) {
    const [x, y] = toScreen(v, o.x, o.z);
    const c = o.done ? PAL.white : PAL.violet;
    const bx = Math.round(x) - 5, by = Math.round(y) - 4;
    if (o.done || blink) {
      g.frame(bx - 1, by - 1, 12, 10, PAL.black);
      g.frame(bx, by, 10, 8, c);
    }
    g.rect(Math.round(x) - 7, Math.round(y) + 5, 14, 7, 'rgba(0,0,0,0.6)');
    g.text(o.name, Math.round(x), Math.round(y) + 6, c, 'small', 'center');
  }
}

/** Grid numbers in boxes on the blue bars: rows on both sides, columns along the bottom. */
function drawGridBars(g: Gfx, v: MapView) {
  g.rect(0, v.y, BAR, v.h, BAR_BLUE);
  g.rect(v.x + v.w, v.y, BAR, v.h, BAR_BLUE);
  g.rect(0, v.y + v.h, v.w + 2 * BAR, 12, BAR_BLUE);
  for (let i = 0; i < 12; i++) {
    const n = String(i + 1).padStart(2, '0');
    // rows count up from the south, as grid references do
    const y = v.y + v.h - (i + 1) * CELL_H;
    for (const x of [1, v.x + v.w + 1]) {
      g.rect(x, y + 3, BAR - 2, 9, PAL.black);
      g.frame(x, y + 3, BAR - 2, 9, PAL.white);
      g.text(n, x + (BAR - 2) / 2, y + 5, PAL.white, 'small', 'center');
    }
    const x = v.x + i * CELL_W;
    g.rect(x + 2, v.y + v.h + 2, CELL_W - 4, 9, PAL.black);
    g.frame(x + 2, v.y + v.h + 2, CELL_W - 4, 9, PAL.white);
    g.text(n, x + CELL_W / 2, v.y + v.h + 4, PAL.white, 'small', 'center');
  }
}

const LEGEND: [TroopSymbol, string][] = [
  ['armor', 'ARMOR'], ['infantry', 'INFANTRY'], ['aa', 'AA GUNS'], ['sam', 'MISSILES'], ['bunker', 'BUNKER'], ['supply', 'SUPPLY'],
];

export function drawSectorPage(g: Gfx, p: SectorPage) {
  const v = sectorView();
  g.rect(0, 0, W, H, PAL.black);
  drawTerrainMap(g, p.world, v, PAL.grass, true);
  // thin cell lines
  for (let i = 1; i < 12; i++) {
    const [gx] = toScreen(v, -HALF + i * CELL, 0);
    const [, gy] = toScreen(v, 0, -HALF + i * CELL);
    g.rect(Math.round(gx), v.y, 1, v.h, 'rgba(0,0,40,0.28)');
    g.rect(v.x, Math.round(gy), v.w, 1, 'rgba(0,0,40,0.28)');
  }
  drawGridBars(g, v);
  drawBaseLabels(g, p.world, v);
  drawTroops(g, v, p.troops, p.clock, 0.75);
  drawObjectives(g, v, p.objectives, p.clock);
  const blink = Math.floor(p.clock * 3) % 2 === 0;
  if (p.markHome && blink) {
    const [hx, hy] = toScreen(v, p.world.home.x, p.world.home.z);
    drawCross(g, hx + 0.5, hy + 0.5, 5, PAL.black);
    drawCross(g, hx, hy, 5, PAL.yellow);
  }
  if (p.ins) {
    const [ix, iy] = toScreen(v, p.ins.x, p.ins.z);
    drawCross(g, ix + 0.5, iy + 0.5, 4, PAL.black);
    drawCross(g, ix, iy, 4, PAL.red);
  }
  // the turning rotor is enough to find the helicopter, so it stays on screen
  if (p.heli) {
    const [hx, hy] = toScreen(v, p.heli.x, p.heli.z);
    drawHeliSprite(g, hx + 0.6, hy + 0.6, p.heli.heading, PAL.black, 7, p.clock);
    drawHeliSprite(g, hx, hy, p.heli.heading, PAL.yellow, 7, p.clock);
  }
  drawPanel(g, p);
}

function drawPanel(g: Gfx, p: SectorPage) {
  const x = PANEL_X, w = W - PANEL_X - 2, cx = x + w / 2;
  g.rect(x, TOP, w, H - TOP - 3, BAR_BLUE);
  g.frame(x, TOP, w, H - TOP - 3, '#5878e0');
  g.text('SECTOR', cx, TOP + 4, PAL.white, 'bold', 'center');
  g.text('MAP', cx, TOP + 13, PAL.white, 'bold', 'center');
  let y = TOP + 26;
  if (p.note) {
    g.text(p.note, cx, y, PAL.amber, 'small', 'center');
    y += 10;
  }
  for (const l of p.lines) {
    g.text(l.label, x + 4, y, l.color, 'small');
    g.text(l.value, x + w - 4, y, l.color, 'small', 'right');
    y += 9;
  }
  y += 4;
  g.rect(x + 3, y - 3, w - 6, 1, '#5878e0');
  for (const [sym, name] of LEGEND) {
    drawTroopSymbol(g, sym, x + 8, y + 2, TROOP_GOLD);
    g.text(name, x + 15, y, PAL.white, 'small');
    y += 8;
  }
  const [bx] = [x + 6];
  g.rect(bx - 2, y, 5, 4, PAL.white);
  g.rect(bx + 1, y, 2, 2, PAL.black);
  g.text('OUR BASE', x + 15, y, PAL.white, 'small');
  y += 11;
  g.rect(x + 3, y - 3, w - 6, 1, '#5878e0');
  for (const [k, what] of p.keys) {
    g.text(k, x + 4, y, PAL.yellow, 'small');
    g.text(what, x + w - 4, y, PAL.white, 'small', 'right');
    y += 8;
  }
}

/** The usual top lines for an objective pair. */
export function objectiveLines(primary: { x: number; z: number }, secondary: { x: number; z: number }): PanelLine[] {
  return [
    { label: 'PRI', value: gridRef(primary.x, primary.z), color: PAL.violet },
    { label: 'SEC', value: gridRef(secondary.x, secondary.z), color: PAL.violet },
  ];
}
